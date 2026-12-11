import { docHealth, personStats, type AppState, type Doc, type Health, type PersonStat } from './doctrack'

export interface DocRow {
  d: Doc
  h: Health
}
export interface DeptRow {
  department: string
  people: number
  heldNow: number
  late: number
  received: number
  avgHold: number | null
}
export interface RouteChange {
  at: string
  tracking: string
  from: string
  to: string
  reason: string
}

export function buildReport(state: AppState, nowMs: number) {
  const types = new Map(state.doc_types.map((t) => [t.id, t]))
  const people = new Map(state.people.map((p) => [p.id, p]))
  const name = (id: string | null | undefined) => (id ? people.get(id)?.name ?? '?' : '-')
  const docs: DocRow[] = state.documents.map((d) => ({ d, h: docHealth(d, state.events, types.get(d.doc_type_id), nowMs) }))

  const overdue = docs.filter((x) => x.h.level === 'overdue' || x.h.level === 'escalated')
  const unreceived = docs.filter((x) => x.h.level === 'unreceived' || x.h.level === 'unreceived_escalated')
  const missing = docs.filter((x) => x.d.state === 'missing')

  const stats = personStats(state.events, state.documents, state.people, nowMs)
  const statOf = new Map<string, PersonStat>(stats.map((s) => [s.id, s]))
  const bottleneck = stats
    .filter((s) => s.avgHold !== null)
    .sort((a, b) => (b.avgHold ?? 0) - (a.avgHold ?? 0))

  const byDept: DeptRow[] = [...new Set(state.people.map((p) => p.department))].sort().map((department) => {
    const members = state.people.filter((p) => p.department === department)
    const holds = members.map((m) => statOf.get(m.id)?.avgHold).filter((v): v is number => v != null && v !== undefined)
    const ids = new Set(members.map((m) => m.id))
    const heldDocs = docs.filter((x) => x.d.holder_id && ids.has(x.d.holder_id) && (x.d.state === 'registered' || x.d.state === 'with'))
    return {
      department,
      people: members.length,
      heldNow: heldDocs.length,
      late: heldDocs.filter((x) => x.h.level === 'overdue' || x.h.level === 'escalated').length,
      received: members.reduce((n, m) => n + (statOf.get(m.id)?.received ?? 0), 0),
      avgHold: holds.length ? holds.reduce((a, b) => a + b, 0) / holds.length : null,
    }
  })

  const total = state.documents.length
  const rejected = state.events.filter((e) => e.kind === 'rejected').length
  const returned = state.events.filter((e) => e.kind === 'returned').length
  const decisions = {
    total,
    rejected,
    returned,
    rejectionRate: total ? rejected / total : 0,
    returnRate: total ? returned / total : 0,
  }

  const trackingOf = new Map(state.documents.map((d) => [d.id, d.tracking_id]))
  const routeChanges: RouteChange[] = state.events
    .filter((e) => e.kind === 'sent' && e.reason)
    .map((e) => ({
      at: e.at,
      tracking: trackingOf.get(e.doc_id) ?? '?',
      from: name(e.from_id),
      to: name(e.to_id),
      reason: e.reason as string,
    }))

  return { docs, overdue, unreceived, missing, stats, bottleneck, byDept, decisions, routeChanges, name }
}

export type Report = ReturnType<typeof buildReport>
