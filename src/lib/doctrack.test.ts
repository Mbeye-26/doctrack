import { describe, expect, it } from 'vitest'
import {
  docHealth, HOUR, nextPerson, planAction, lastSender, parseTrackingId, fmtDur,
  type Doc, type DocType, type Ev, type Person,
} from './doctrack'

const person = (id: string, role: Person['role'] = 'employee'): Person => ({
  id, name: id, email: `${id}@example.com`, department: 'X', job_title: 'Y', role,
  manager_id: null, backup_id: null, on_leave: false,
})
const type: DocType = {
  id: 't',
  name: 'Spare-part request',
  route: [
    { label: 'Request', person_id: null, hours: 4 },
    { label: 'Supervisor', person_id: 'asha', hours: 8 },
    { label: 'Procurement', person_id: 'peter', hours: 24 },
    { label: 'Manager', person_id: 'neema', hours: 24 },
  ],
}
const NOW = Date.parse('2026-12-11T12:00:00Z')
const iso = (hoursAgo: number) => new Date(NOW - hoursAgo * HOUR).toISOString()
const doc = (over: Partial<Doc>): Doc => ({
  id: 'd1', tracking_id: 'MCC-000101', doc_type_id: 't', po_number: null, part_description: 'p',
  priority: 'normal', notes: null, state: 'with', holder_id: 'asha', to_id: null, step: 2,
  created_by: 'juma', created_at: iso(50), file_location: null, version: 1, ...over,
})
let n = 0
const ev = (over: Partial<Ev>): Ev => ({
  id: ++n, doc_id: 'd1', kind: 'received', actor_id: 'asha', from_id: null, to_id: null,
  at: iso(1), comment: null, reason: null, device: 'Desktop', ...over,
})

describe('next person', () => {
  it('goes to the next step in the route', () => {
    expect(nextPerson(type.route, 1, 'juma')).toBe('asha')
    expect(nextPerson(type.route, 2, 'asha')).toBe('peter')
  })
  it('skips steps that belong to the holder', () => {
    expect(nextPerson(type.route, 2, 'peter')).toBe('neema')
  })
  it('is empty at the final step', () => {
    expect(nextPerson(type.route, 4, 'neema')).toBeNull()
  })
})

describe('time limits', () => {
  it('is on time before 75% of the limit', () => {
    const h = docHealth(doc({}), [ev({ at: iso(5) })], type, NOW) // limit 8h
    expect(h.level).toBe('ok')
  })
  it('is near the limit from 75%', () => {
    const h = docHealth(doc({}), [ev({ at: iso(6.5) })], type, NOW)
    expect(h.level).toBe('near')
    expect(h.tone).toBe('yellow')
  })
  it('is overdue past the limit', () => {
    const h = docHealth(doc({}), [ev({ at: iso(9) })], type, NOW)
    expect(h.level).toBe('overdue')
    expect(h.tone).toBe('red')
  })
  it('is escalated at 1.5 times the limit', () => {
    const h = docHealth(doc({}), [ev({ at: iso(12.5) })], type, NOW)
    expect(h.level).toBe('escalated')
  })
  it('uses 24 hours when a step has no limit', () => {
    const t2: DocType = { ...type, route: [{ label: 'a', person_id: null, hours: 0 }, { label: 'b', person_id: 'asha', hours: 0 }] }
    expect(docHealth(doc({}), [ev({ at: iso(20) })], t2, NOW).level).toBe('near')
    expect(docHealth(doc({}), [ev({ at: iso(25) })], t2, NOW).level).toBe('overdue')
  })
  it('flags a paper not received after 2 hours and escalates after 4', () => {
    const d = doc({ state: 'in_transit', to_id: 'peter' })
    expect(docHealth(d, [ev({ kind: 'sent', at: iso(1) })], type, NOW).level).toBe('transit')
    expect(docHealth(d, [ev({ kind: 'sent', at: iso(2.5) })], type, NOW).level).toBe('unreceived')
    expect(docHealth(d, [ev({ kind: 'sent', at: iso(4.5) })], type, NOW).level).toBe('unreceived_escalated')
  })
})

describe('what a person can do', () => {
  const asha = person('asha', 'manager')
  it('auditors can only read', () => {
    const p = planAction(doc({}), type, [], person('fatuma', 'auditor'))
    expect(p.readOnly).toBe(true)
    expect(p.canSend || p.canConfirm || p.canMissing).toBe(false)
  })
  it('only the addressed person can confirm receipt', () => {
    const d = doc({ state: 'in_transit', holder_id: 'juma', to_id: 'asha' })
    expect(planAction(d, type, [], asha).canConfirm).toBe(true)
    expect(planAction(d, type, [], person('peter')).canConfirm).toBe(false)
  })
  it('only the holder can send', () => {
    expect(planAction(doc({}), type, [], asha).canSend).toBe(true)
    expect(planAction(doc({}), type, [], person('juma')).canSend).toBe(false)
  })
  it('can close only at the final step', () => {
    expect(planAction(doc({ step: 2 }), type, [], asha).canClose).toBe(false)
    const last = doc({ step: 4, holder_id: 'neema' })
    const p = planAction(last, type, [], person('neema', 'manager'))
    expect(p.canClose).toBe(true)
    expect(p.canApprove).toBe(false)
  })
  it('can return only when someone handed the paper over', () => {
    expect(planAction(doc({}), type, [], asha).canReturn).toBe(false)
    const events = [ev({ kind: 'sent', actor_id: 'juma', from_id: 'juma', to_id: 'asha' })]
    expect(planAction(doc({}), type, events, asha).canReturn).toBe(true)
    expect(lastSender(events, 'd1', 'asha')).toBe('juma')
  })
  it('cannot report a closed paper missing', () => {
    expect(planAction(doc({ state: 'closed' }), type, [], asha).canMissing).toBe(false)
  })
})

describe('helpers', () => {
  it('reads tracking IDs from typed text or an address', () => {
    expect(parseTrackingId('mcc-000123')).toBe('MCC-000123')
    expect(parseTrackingId('https://x.github.io/doctrack/#/d/MCC-000109')).toBe('MCC-000109')
    expect(parseTrackingId('hello')).toBeNull()
  })
  it('formats durations', () => {
    expect(fmtDur(45 * 60_000)).toBe('45 min')
    expect(fmtDur(125 * 60_000)).toBe('2 h 5 min')
    expect(fmtDur(100 * HOUR)).toBe('4 d 4 h')
  })
})
