import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus, ScanLine, Search } from 'lucide-react'
import { useApp } from '../state'
import { DocCard, Page, Section, useHealth } from '../components/ui'

export function Home() {
  const { state, me, person } = useApp()
  const health = useHealth()
  const [q, setQ] = useState('')

  const docs = state?.documents ?? []
  const lists = useMemo(() => {
    if (!me) return null
    const mine = (d: (typeof docs)[number]) => d.holder_id === me.id || d.to_id === me.id || d.created_by === me.id
    const watchesAll = me.role !== 'employee'
    const attention = docs.filter((d) => health(d).attention && (watchesAll || mine(d)))
    const ids = new Set(attention.map((d) => d.id))
    const waiting = docs.filter((d) => d.to_id === me.id && (d.state === 'in_transit' || d.state === 'returned') && !ids.has(d.id))
    const withMe = docs.filter((d) => d.holder_id === me.id && (d.state === 'registered' || d.state === 'with') && !ids.has(d.id))
    return { attention, waiting, withMe }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docs, me, state])

  const results = useMemo(() => {
    const needle = q.trim().toLowerCase()
    if (!needle) return null
    return docs.filter((d) =>
      [d.tracking_id, d.po_number, d.part_description, person(d.holder_id)?.name, person(d.to_id)?.name, person(d.created_by)?.name]
        .filter(Boolean)
        .some((s) => String(s).toLowerCase().includes(needle)),
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, docs, state])

  return (
    <Page>
      <h1 className="text-2xl font-bold">Hello, {me?.name.split(' ')[0]}</h1>
      <p className="mb-4 text-sm text-neutral-600">See where every paper is and what needs you.</p>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" size={20} />
        <input
          className="field pl-10"
          placeholder="Search tracking ID, PO number or person"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Search papers"
        />
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <Link to="/scan" className="btn btn-primary">
          <ScanLine size={22} /> Scan
        </Link>
        {me?.role !== 'auditor' ? (
          <Link to="/register" className="btn">
            <Plus size={22} /> Register
          </Link>
        ) : (
          <div className="grid place-items-center rounded-[14px] bg-soft px-3 text-center text-sm text-neutral-600">Auditors have read-only access.</div>
        )}
      </div>

      {results ? (
        <Section title="Search results" count={results.length} empty="No paper matches that search.">
          {results.map((d) => (
            <DocCard key={d.id} doc={d} />
          ))}
        </Section>
      ) : (
        lists && (
          <>
            <Section title="Needs attention" count={lists.attention.length} empty="Nothing is late or missing. Well done.">
              {lists.attention.map((d) => (
                <DocCard key={d.id} doc={d} />
              ))}
            </Section>
            <Section title="Waiting for you to confirm" count={lists.waiting.length} empty="No paper is waiting for you to confirm receipt.">
              {lists.waiting.map((d) => (
                <DocCard key={d.id} doc={d} />
              ))}
            </Section>
            <Section title="With you" count={lists.withMe.length} empty="You are not holding any paper right now.">
              {lists.withMe.map((d) => (
                <DocCard key={d.id} doc={d} />
              ))}
            </Section>
          </>
        )
      )}
    </Page>
  )
}
