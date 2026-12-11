import { useEffect, useMemo, useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import { fmtDate, handoffsOf, type Person } from '../lib/doctrack'
import { useApp } from '../state'
import { DocCard, Page, toneColor, useHealth } from '../components/ui'

const W = 800
const CX = 400
const CY = 400
const R = 285
const NODE = 36

interface Pt { x: number; y: number }
const initials = (n: string) => n.split(' ').map((s) => s[0]).join('').slice(0, 2)

function geometry(a: Pt, b: Pt) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len = Math.hypot(dx, dy) || 1
  const ux = dx / len
  const uy = dy / len
  // Curve to one side so a hand-off and its reply do not sit on top of each other.
  const nx = -uy
  const ny = ux
  const p0 = { x: a.x + ux * (NODE + 2), y: a.y + uy * (NODE + 2) }
  const p1 = { x: b.x - ux * (NODE + 8), y: b.y - uy * (NODE + 8) }
  const c = { x: (a.x + b.x) / 2 + nx * 55, y: (a.y + b.y) / 2 + ny * 55 }
  const d = `M ${p0.x} ${p0.y} Q ${c.x} ${c.y} ${p1.x} ${p1.y}`
  const at = (t: number): Pt => ({
    x: (1 - t) ** 2 * p0.x + 2 * (1 - t) * t * c.x + t * t * p1.x,
    y: (1 - t) ** 2 * p0.y + 2 * (1 - t) * t * c.y + t * t * p1.y,
  })
  return { d, at }
}

export function Web() {
  const { state, person } = useApp()
  const health = useHealth()
  const svg = useRef<SVGSVGElement>(null)
  const [docF, setDocF] = useState('')
  const [personF, setPersonF] = useState('')
  const [deptF, setDeptF] = useState('')
  const [typeF, setTypeF] = useState('')
  const [picked, setPicked] = useState<string | null>(null)
  const [dotsPaused, setDotsPaused] = useState(false)
  const [pos, setPos] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)

  const people = state?.people ?? []
  const docs = state?.documents ?? []
  const docById = useMemo(() => new Map(docs.map((d) => [d.id, d])), [docs])

  const ordered = useMemo(() => [...people].sort((a, b) => a.department.localeCompare(b.department) || a.name.localeCompare(b.name)), [people])
  const points = useMemo(() => {
    const m = new Map<string, Pt>()
    ordered.forEach((p, i) => {
      const ang = -Math.PI / 2 + (i * 2 * Math.PI) / Math.max(1, ordered.length)
      m.set(p.id, { x: CX + R * Math.cos(ang), y: CY + R * Math.sin(ang) })
    })
    return m
  }, [ordered])

  const edges = useMemo(() => {
    const dept = (id: string) => person(id)?.department
    return handoffsOf(state?.events ?? [])
      .filter((h) => {
        const d = docById.get(h.docId)
        if (!d) return false
        if (docF && d.id !== docF) return false
        if (typeF && d.doc_type_id !== typeF) return false
        if (personF && h.from !== personF && h.to !== personF) return false
        if (deptF && dept(h.from) !== deptF && dept(h.to) !== deptF) return false
        return true
      })
      .sort((a, b) => a.at - b.at)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, docF, typeF, personF, deptF, docById])

  const replay = !!docF
  const K = edges.length

  // Replay clock: each hand-off takes 2 seconds at normal speed.
  useEffect(() => {
    if (!replay || !playing) return
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = now - last
      last = now
      setPos((p) => {
        const n = p + (dt / 2000) * speed
        if (n >= K) {
          setPlaying(false)
          return K
        }
        return n
      })
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [replay, playing, speed, K])

  useEffect(() => {
    setPos(0)
    setPlaying(false)
  }, [docF])

  useEffect(() => {
    const s = svg.current
    if (!s) return
    if (dotsPaused || replay) s.pauseAnimations()
    else s.unpauseAnimations()
  }, [dotsPaused, replay, edges])

  const involved = useMemo(() => {
    const s = new Set<string>()
    edges.forEach((e) => { s.add(e.from); s.add(e.to) })
    return s
  }, [edges])
  const filtered = !!(docF || personF || deptF || typeF)
  const depts = [...new Set(people.map((p) => p.department))].sort()
  const heldBy = picked
    ? docs.filter((d) => (d.holder_id === picked && (d.state === 'registered' || d.state === 'with')) || (d.to_id === picked && (d.state === 'in_transit' || d.state === 'returned')))
    : []
  const step = replay ? Math.min(Math.floor(pos), Math.max(0, K - 1)) : 0
  const cur = replay && K ? edges[Math.min(step, K - 1)] : null

  return (
    <Page title="Web" wide>
      <p className="mb-3 text-sm text-neutral-600">Every hand-off between people. Arrow colour shows the paper's status. Tap a person to see what they hold.</p>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <select className="field" aria-label="Document" value={docF} onChange={(e) => setDocF(e.target.value)}>
          <option value="">All documents</option>
          {docs.map((d) => <option key={d.id} value={d.id}>{d.tracking_id}</option>)}
        </select>
        <select className="field" aria-label="Person" value={personF} onChange={(e) => setPersonF(e.target.value)}>
          <option value="">All people</option>
          {ordered.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select className="field" aria-label="Department" value={deptF} onChange={(e) => setDeptF(e.target.value)}>
          <option value="">All departments</option>
          {depts.map((d) => <option key={d}>{d}</option>)}
        </select>
        <select className="field" aria-label="Type" value={typeF} onChange={(e) => setTypeF(e.target.value)}>
          <option value="">All types</option>
          {(state?.doc_types ?? []).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      </div>

      <div className="mt-3 grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="card p-2">
          <svg ref={svg} viewBox={`0 0 ${W} ${W}`} className="w-full" role="img" aria-label="Hand-off web">
            <defs>
              {(Object.keys(toneColor) as (keyof typeof toneColor)[]).map((t) => (
                <marker key={t} id={`arrow-${t}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                  <path d="M0,0 L10,5 L0,10 z" fill={toneColor[t]} />
                </marker>
              ))}
            </defs>

            {edges.map((e, i) => {
              const a = points.get(e.from)
              const b = points.get(e.to)
              const d = docById.get(e.docId)
              if (!a || !b || !d) return null
              const tone = health(d).tone
              const g = geometry(a, b)
              const shown = !replay || i < Math.floor(pos)
              const active = replay && i === step && pos < K
              const opacity = !replay ? 0.85 : shown ? 0.95 : active ? 0.4 : 0.12
              return (
                <g key={i}>
                  <path d={g.d} fill="none" stroke={toneColor[tone]} strokeWidth={replay ? 4 : 3} opacity={opacity} markerEnd={`url(#arrow-${tone})`}>
                    <title>{`${d.tracking_id}: ${person(e.from)?.name} to ${person(e.to)?.name}, ${fmtDate(e.at)}${e.reason ? ` (${e.reason})` : ''}`}</title>
                  </path>
                  {!replay && d.state !== 'closed' && d.state !== 'rejected' && (
                    <circle r="5" fill={toneColor[tone]}>
                      <animateMotion dur={`${3 + (i % 4) * 0.5}s`} repeatCount="indefinite" path={g.d} />
                    </circle>
                  )}
                  {active && (() => {
                    const p = g.at(pos - Math.floor(pos))
                    return <circle cx={p.x} cy={p.y} r="9" fill={toneColor[tone]} stroke="#fff" strokeWidth="3" />
                  })()}
                </g>
              )
            })}

            {ordered.map((p: Person) => {
              const pt = points.get(p.id)!
              const dim = filtered && !involved.has(p.id) && p.id !== personF
              const sel = picked === p.id
              return (
                <g key={p.id} transform={`translate(${pt.x} ${pt.y})`} opacity={dim ? 0.3 : 1} className="cursor-pointer" onClick={() => setPicked(sel ? null : p.id)} role="button" aria-label={p.name}>
                  <circle r={NODE} fill={sel ? '#007A55' : '#fff'} stroke={p.on_leave ? '#E8C23A' : '#1A1A1A'} strokeWidth={sel ? 5 : 3} strokeDasharray={p.on_leave ? '6 4' : undefined} />
                  <text textAnchor="middle" dy="7" fontSize="22" fontWeight="600" fill={sel ? '#fff' : '#1A1A1A'}>{initials(p.name)}</text>
                  <text textAnchor="middle" y={NODE + 24} fontSize="21" fill="#1A1A1A">{p.name.split(' ')[0]}</text>
                </g>
              )
            })}
          </svg>
        </div>

        <div>
          {replay ? (
            <div className="card p-4">
              <h2 className="mb-2 text-lg font-semibold">Replay {docById.get(docF)?.tracking_id}</h2>
              {K === 0 ? (
                <p className="text-sm text-neutral-600">This paper has not been handed over yet.</p>
              ) : (
                <>
                  <div className="flex items-center gap-2">
                    <button className="btn btn-primary min-h-12 px-4" onClick={() => { if (pos >= K) setPos(0); setPlaying((p) => !p) }}>
                      {playing ? <Pause size={18} /> : <Play size={18} />} {playing ? 'Pause' : 'Play'}
                    </button>
                    <select className="field min-h-12" aria-label="Speed" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
                      <option value={0.5}>Slow</option>
                      <option value={1}>Normal</option>
                      <option value={2}>Fast</option>
                      <option value={4}>Very fast</option>
                    </select>
                  </div>
                  <input
                    type="range" min={0} max={K} step={0.01} value={pos} aria-label="Timeline"
                    onChange={(e) => { setPlaying(false); setPos(Number(e.target.value)) }}
                    className="mt-4 w-full"
                  />
                  {cur && (
                    <p className="mt-2 text-sm">
                      <b>Step {Math.min(step + 1, K)} of {K}:</b> {person(cur.from)?.name} to {person(cur.to)?.name}
                      <br />
                      <span className="text-neutral-600">{fmtDate(cur.at)}{cur.reason ? ` · ${cur.reason}` : ''}{cur.kind === 'returned' ? ' · returned' : ''}</span>
                    </p>
                  )}
                </>
              )}
            </div>
          ) : (
            <label className="card flex min-h-14 items-center gap-3 p-3 text-sm font-medium">
              <input type="checkbox" checked={dotsPaused} onChange={(e) => setDotsPaused(e.target.checked)} className="h-5 w-5" />
              Pause the moving dots
            </label>
          )}

          <div className="mt-4">
            <h2 className="mb-2 text-lg font-semibold">{picked ? `${person(picked)?.name} holds` : 'Tap a person'}</h2>
            {picked && heldBy.length === 0 && <p className="text-sm text-neutral-600">Nothing right now.</p>}
            <div className="grid gap-3">{heldBy.map((d) => <DocCard key={d.id} doc={d} />)}</div>
          </div>
        </div>
      </div>
    </Page>
  )
}
