import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { saveRoute, setLeave } from '../lib/api'
import type { DocType, RouteStep } from '../lib/doctrack'
import { useApp } from '../state'
import { Page } from '../components/ui'

function MyLeave() {
  const { state, me, refresh } = useApp()
  const [on, setOn] = useState(me?.on_leave ?? false)
  const [backup, setBackup] = useState(me?.backup_id ?? '')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    setOn(me?.on_leave ?? false)
    setBackup(me?.backup_id ?? '')
  }, [me?.id, me?.on_leave, me?.backup_id])
  if (!me || !state) return null
  const options = state.people.filter((p) => p.id !== me.id && p.role !== 'auditor')

  async function save() {
    if (!me) return
    setBusy(true)
    const r = await setLeave(me.id, on, backup || null)
    setBusy(false)
    if (!r.ok) return void toast.error(r.error)
    await refresh()
    toast.success(on ? 'You are on leave. Papers for you go to your backup.' : 'Saved.')
  }

  return (
    <section>
      <h2 className="text-lg font-semibold">My leave and backup</h2>
      <p className="mb-3 text-sm text-neutral-600">While you are on leave, papers sent to you go to your backup person.</p>
      <div className="card grid gap-4 p-4">
        <label className="flex min-h-12 items-center gap-3 font-medium">
          <input type="checkbox" className="h-6 w-6" checked={on} onChange={(e) => setOn(e.target.checked)} />
          I am on leave
        </label>
        <div>
          <label className="label" htmlFor="backup">Backup person</label>
          <select id="backup" className="field" value={backup} onChange={(e) => setBackup(e.target.value)}>
            <option value="">No backup</option>
            {options.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.job_title}</option>)}
          </select>
        </div>
        <button className="btn btn-primary" disabled={busy} onClick={save}>Save</button>
      </div>
    </section>
  )
}

function RouteEditor({ t }: { t: DocType }) {
  const { state, me, refresh } = useApp()
  const [steps, setSteps] = useState<RouteStep[]>(t.route)
  const [busy, setBusy] = useState(false)
  useEffect(() => setSteps(t.route), [t])
  const people = (state?.people ?? []).filter((p) => p.role !== 'auditor')
  const edit = (i: number, patch: Partial<RouteStep>) => setSteps((s) => s.map((x, j) => (j === i ? { ...x, ...patch } : x)))
  const move = (i: number, d: number) =>
    setSteps((s) => {
      const j = i + d
      if (j < 0 || j >= s.length) return s
      const c = [...s]
      ;[c[i], c[j]] = [c[j], c[i]]
      return c
    })

  async function save() {
    if (!me) return
    setBusy(true)
    const r = await saveRoute(me.id, t.id, steps)
    setBusy(false)
    if (!r.ok) return void toast.error(r.error)
    await refresh()
    toast.success(`${t.name} route saved.`)
  }

  return (
    <div className="card p-4">
      <h3 className="mb-3 text-base font-semibold">{t.name}</h3>
      <ol className="grid gap-3">
        {steps.map((s, i) => (
          <li key={i} className="grid grid-cols-[1fr_auto] gap-2 rounded-[12px] border border-line p-3">
            <div className="grid gap-2 sm:grid-cols-3">
              <input className="field" aria-label={`Step ${i + 1} name`} value={s.label} onChange={(e) => edit(i, { label: e.target.value })} />
              {i === 0 ? (
                <div className="field grid items-center bg-soft text-sm text-neutral-600">Whoever registers it</div>
              ) : (
                <select className="field" aria-label={`Step ${i + 1} person`} value={s.person_id ?? ''} onChange={(e) => edit(i, { person_id: e.target.value || null })}>
                  <option value="">Choose a person</option>
                  {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              )}
              <div className="flex items-center gap-2">
                <input className="field" type="number" min={1} step={1} aria-label={`Step ${i + 1} hours`} value={s.hours} onChange={(e) => edit(i, { hours: Number(e.target.value) })} />
                <span className="text-sm">h</span>
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <button aria-label="Move up" className="rounded p-1 hover:bg-soft disabled:opacity-30" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={16} /></button>
              <button aria-label="Move down" className="rounded p-1 hover:bg-soft disabled:opacity-30" disabled={i === steps.length - 1} onClick={() => move(i, 1)}><ArrowDown size={16} /></button>
              <button aria-label="Remove step" className="rounded p-1 text-red-700 hover:bg-red-50 disabled:opacity-30" disabled={steps.length <= 2} onClick={() => setSteps((x) => x.filter((_, j) => j !== i))}><Trash2 size={16} /></button>
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <button className="btn" disabled={steps.length >= 15} onClick={() => setSteps((s) => [...s, { label: 'New step', person_id: null, hours: 24 }])}>
          <Plus size={18} /> Add step
        </button>
        <button className="btn btn-primary" disabled={busy} onClick={save}>Save route</button>
      </div>
      <p className="mt-2 text-xs text-neutral-500">A route has 2 to 15 steps. Papers already in progress keep their current step number.</p>
    </div>
  )
}

export function SettingsPage() {
  const { state, me } = useApp()
  return (
    <Page title="Settings">
      <div className="mt-4 grid gap-8">
        <MyLeave />
        {me?.role === 'admin' ? (
          <section>
            <h2 className="text-lg font-semibold">Routes and time limits</h2>
            <p className="mb-3 text-sm text-neutral-600">Only Procurement can change these.</p>
            <div className="grid gap-4">{state?.doc_types.map((t) => <RouteEditor key={t.id} t={t} />)}</div>
          </section>
        ) : (
          <p className="card bg-soft p-3 text-sm text-neutral-600">Only Procurement (admin) can change routes and time limits.</p>
        )}
      </div>
    </Page>
  )
}
