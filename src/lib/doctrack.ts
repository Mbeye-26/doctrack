// DocTrack rule helpers. Pure functions, no network.
//
// The hand-off rules are enforced in the database (supabase/migrations, functions
// dt_act, dt_register ...). The functions here work out what the screens show:
// time limits, which buttons to offer, hand-off arrows and bottleneck numbers.
// They follow the same rules so the screens and the database never disagree.

export const TZ = 'Africa/Dar_es_Salaam'
export const HOUR = 3_600_000

export type Role = 'employee' | 'manager' | 'admin' | 'auditor'
export type DocState = 'registered' | 'with' | 'in_transit' | 'returned' | 'rejected' | 'closed' | 'missing'
export type EventKind = 'registered' | 'sent' | 'received' | 'approved' | 'rejected' | 'returned' | 'closed' | 'missing'
export type Priority = 'low' | 'normal' | 'high' | 'urgent'

export interface Person {
  id: string
  name: string
  email: string
  department: string
  job_title: string
  role: Role
  manager_id: string | null
  backup_id: string | null
  on_leave: boolean
}
export interface RouteStep {
  label: string
  person_id: string | null
  hours: number
}
export interface DocType {
  id: string
  name: string
  route: RouteStep[]
}
export interface Doc {
  id: string
  tracking_id: string
  doc_type_id: string
  po_number: string | null
  part_description: string
  priority: Priority
  notes: string | null
  state: DocState
  holder_id: string | null
  to_id: string | null
  step: number
  created_by: string
  created_at: string
  file_location: string | null
  version: number
}
export interface Ev {
  id: number
  doc_id: string
  kind: EventKind
  actor_id: string
  from_id: string | null
  to_id: string | null
  at: string
  comment: string | null
  reason: string | null
  device: 'Phone' | 'Desktop'
}
export interface AppState {
  now: string
  people: Person[]
  doc_types: DocType[]
  documents: Doc[]
  events: Ev[]
}

export const REASONS = ['Urgent', 'On leave', 'Wrong routing', 'Other'] as const
export const UNRECEIVED_HOURS = 2
export const UNRECEIVED_ESCALATE_HOURS = 4
export const DEFAULT_LIMIT_HOURS = 24
export const NEAR_RATIO = 0.75
export const ESCALATE_RATIO = 1.5

// ---------- Formatting ----------

/** "10 Dec, 14:05" in Dar es Salaam time. */
export function fmtDate(iso: string | number | Date): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: TZ,
  }).format(new Date(iso))
}

/** "45 min", "2 h 5 min", "3 d 4 h". */
export function fmtDur(ms: number): string {
  const m = Math.max(0, Math.round(ms / 60_000))
  if (m < 1) return 'under 1 min'
  if (m < 60) return `${m} min`
  const h = Math.floor(m / 60)
  if (h < 24) return m % 60 ? `${h} h ${m % 60} min` : `${h} h`
  const d = Math.floor(h / 24)
  return h % 24 ? `${d} d ${h % 24} h` : `${d} d`
}

// ---------- Route ----------

export function stepLimitHours(type: DocType | undefined, step: number): number {
  const h = type?.route[step - 1]?.hours
  return h && h > 0 ? h : DEFAULT_LIMIT_HOURS
}

/** Next person in the route after `step`, skipping steps that belong to the holder. */
export function nextPerson(route: RouteStep[], step: number, holderId: string): string | null {
  for (let i = step; i < route.length; i++) {
    const p = route[i].person_id
    if (p && p !== holderId) return p
  }
  return null
}

/** The person who last handed this paper to `actorId`. */
export function lastSender(events: Ev[], docId: string, actorId: string): string | null {
  let found: string | null = null
  for (const e of events) {
    if (e.doc_id === docId && e.kind === 'sent' && e.to_id === actorId) found = e.from_id
  }
  return found
}

export function eventsOf(events: Ev[], docId: string): Ev[] {
  return events.filter((e) => e.doc_id === docId).sort((a, b) => a.id - b.id)
}

/** When the paper entered its current state. */
export function stateSince(doc: Doc, events: Ev[]): number {
  const list = eventsOf(events, doc.id)
  const last = list[list.length - 1]
  return new Date(last ? last.at : doc.created_at).getTime()
}

// ---------- Health ----------

export type Tone = 'green' | 'yellow' | 'red' | 'grey' | 'blue'
export interface Health {
  level:
    | 'ok'
    | 'near'
    | 'overdue'
    | 'escalated'
    | 'transit'
    | 'unreceived'
    | 'unreceived_escalated'
    | 'closed'
    | 'rejected'
    | 'missing'
  label: string
  tone: Tone
  ms: number
  limitHours: number | null
  attention: boolean
}

export function docHealth(doc: Doc, events: Ev[], type: DocType | undefined, nowMs: number): Health {
  const ms = Math.max(0, nowMs - stateSince(doc, events))
  switch (doc.state) {
    case 'closed':
      return { level: 'closed', label: 'Closed', tone: 'blue', ms, limitHours: null, attention: false }
    case 'rejected':
      return { level: 'rejected', label: 'Rejected', tone: 'red', ms, limitHours: null, attention: false }
    case 'missing':
      return { level: 'missing', label: 'Missing', tone: 'red', ms, limitHours: null, attention: true }
    case 'in_transit':
    case 'returned': {
      const word = doc.state === 'returned' ? 'Returned' : 'In transit'
      if (ms >= UNRECEIVED_ESCALATE_HOURS * HOUR)
        return { level: 'unreceived_escalated', label: 'Not received · escalated', tone: 'red', ms, limitHours: null, attention: true }
      if (ms >= UNRECEIVED_HOURS * HOUR)
        return { level: 'unreceived', label: 'Not received', tone: 'red', ms, limitHours: null, attention: true }
      return { level: 'transit', label: word, tone: 'grey', ms, limitHours: null, attention: false }
    }
    default: {
      const limit = stepLimitHours(type, doc.step)
      const ratio = ms / (limit * HOUR)
      if (ratio >= ESCALATE_RATIO)
        return { level: 'escalated', label: 'Overdue · escalated', tone: 'red', ms, limitHours: limit, attention: true }
      if (ratio >= 1) return { level: 'overdue', label: 'Overdue', tone: 'red', ms, limitHours: limit, attention: true }
      if (ratio >= NEAR_RATIO) return { level: 'near', label: 'Near limit', tone: 'yellow', ms, limitHours: limit, attention: true }
      return { level: 'ok', label: 'On time', tone: 'green', ms, limitHours: limit, attention: false }
    }
  }
}

// ---------- What the current person can do ----------

export interface Plan {
  readOnly: boolean
  canConfirm: boolean
  canSend: boolean
  canApprove: boolean
  canForward: boolean
  canReturn: boolean
  canReject: boolean
  canClose: boolean
  canMissing: boolean
  next: string | null
}

export function planAction(doc: Doc, type: DocType | undefined, events: Ev[], actor: Person | undefined): Plan {
  const none: Plan = {
    readOnly: false, canConfirm: false, canSend: false, canApprove: false, canForward: false,
    canReturn: false, canReject: false, canClose: false, canMissing: false, next: null,
  }
  if (!actor) return none
  if (actor.role === 'auditor') return { ...none, readOnly: true }
  const route = type?.route ?? []
  const next = nextPerson(route, doc.step, actor.id)
  const finished = doc.state === 'closed' || doc.state === 'rejected' || doc.state === 'missing'
  const canMissing = doc.state !== 'closed' && doc.state !== 'missing'
  if (finished) return { ...none, next, canMissing }
  if ((doc.state === 'in_transit' || doc.state === 'returned') && doc.to_id === actor.id)
    return { ...none, canConfirm: true, next, canMissing }
  const holds = (doc.state === 'registered' || doc.state === 'with') && doc.holder_id === actor.id
  if (!holds) return { ...none, next, canMissing }
  return {
    readOnly: false,
    canConfirm: false,
    canSend: true,
    canApprove: next !== null,
    canForward: true,
    canReturn: lastSender(events, doc.id, actor.id) !== null,
    canReject: true,
    canClose: next === null,
    canMissing,
    next,
  }
}

// ---------- Hand-offs and statistics ----------

export interface Handoff {
  docId: string
  from: string
  to: string
  at: number
  kind: 'sent' | 'returned'
  reason: string | null
  comment: string | null
}

/** Every time a paper moved from one person towards another. */
export function handoffsOf(events: Ev[]): Handoff[] {
  const out: Handoff[] = []
  for (const e of [...events].sort((a, b) => a.id - b.id)) {
    if ((e.kind === 'sent' || e.kind === 'returned') && e.from_id && e.to_id) {
      out.push({
        docId: e.doc_id, from: e.from_id, to: e.to_id, at: new Date(e.at).getTime(),
        kind: e.kind, reason: e.reason, comment: e.comment,
      })
    }
  }
  return out
}

export interface PersonStat {
  id: string
  received: number
  avgHold: number | null // received -> handed on, includes papers still held
  avgTransit: number | null // sent -> received, for papers sent to this person
  avgAction: number | null // received -> first decision, finished holds only
  rejected: number
  returned: number
  holdingNow: number
}

const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null)

export function personStats(events: Ev[], docs: Doc[], people: Person[], nowMs: number): PersonStat[] {
  const holds = new Map<string, number[]>()
  const actions = new Map<string, number[]>()
  const transits = new Map<string, number[]>()
  const received = new Map<string, number>()
  const rejected = new Map<string, number>()
  const returned = new Map<string, number>()
  const holding = new Map<string, number>()
  const push = (m: Map<string, number[]>, k: string, v: number) => m.set(k, [...(m.get(k) ?? []), v])
  const inc = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1)

  const byDoc = new Map<string, Ev[]>()
  for (const e of events) byDoc.set(e.doc_id, [...(byDoc.get(e.doc_id) ?? []), e])

  for (const doc of docs) {
    const list = (byDoc.get(doc.id) ?? []).sort((a, b) => a.id - b.id)
    let open: { person: string; start: number; action: number | null } | null = null
    list.forEach((e, idx) => {
      const t = new Date(e.at).getTime()
      if (e.kind === 'received' || e.kind === 'registered') {
        if (e.kind === 'received') {
          inc(received, e.actor_id)
          for (let j = idx - 1; j >= 0; j--) {
            const p = list[j]
            if ((p.kind === 'sent' || p.kind === 'returned') && p.to_id === e.actor_id) {
              push(transits, e.actor_id, t - new Date(p.at).getTime())
              break
            }
          }
        }
        open = { person: e.actor_id, start: t, action: null }
        return
      }
      if (e.kind === 'rejected') inc(rejected, e.actor_id)
      if (e.kind === 'returned') inc(returned, e.actor_id)
      if (open && e.actor_id === open.person && ['approved', 'sent', 'returned', 'rejected', 'closed'].includes(e.kind)) {
        if (open.action === null) open.action = t - open.start
        if (e.kind !== 'approved') {
          push(holds, open.person, t - open.start)
          push(actions, open.person, open.action)
          open = null
        }
      }
    })
    if (open && (doc.state === 'registered' || doc.state === 'with')) {
      const o: { person: string; start: number; action: number | null } = open
      push(holds, o.person, Math.max(0, nowMs - o.start))
      inc(holding, o.person)
    }
  }

  return people.map((p) => ({
    id: p.id,
    received: received.get(p.id) ?? 0,
    avgHold: avg(holds.get(p.id) ?? []),
    avgTransit: avg(transits.get(p.id) ?? []),
    avgAction: avg(actions.get(p.id) ?? []),
    rejected: rejected.get(p.id) ?? 0,
    returned: returned.get(p.id) ?? 0,
    holdingNow: holding.get(p.id) ?? 0,
  }))
}

/** Extract MCC-000123 from typed text or from a scanned address. */
export function parseTrackingId(text: string): string | null {
  const m = text.trim().toUpperCase().match(/MCC-\d{6}/)
  return m ? m[0] : null
}
export const BAD_ID_MESSAGE = 'That is not a DocTrack ID. It looks like MCC-000123.'
