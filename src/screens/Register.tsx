import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { registerDoc } from '../lib/api'
import { useApp } from '../state'
import { Page } from '../components/ui'

export function Register() {
  const { state, me, refresh } = useApp()
  const nav = useNavigate()
  const types = state?.doc_types ?? []
  const [type, setType] = useState('')
  const [po, setPo] = useState('')
  const [part, setPart] = useState('')
  const [priority, setPriority] = useState('normal')
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)

  if (me?.role === 'auditor')
    return (
      <Page title="Register a document">
        <p className="card p-4">Auditors have read-only access.</p>
      </Page>
    )

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!me) return
    setBusy(true)
    const r = await registerDoc({ actor: me.id, type: type || types[0]?.id, po, part, priority, notes })
    setBusy(false)
    if (!r.ok) return void toast.error(r.error)
    await refresh()
    toast.success(`Registered ${r.tracking_id}. Print the cover sheet and staple it to the paper.`)
    nav(`/d/${r.tracking_id}`)
  }

  return (
    <Page title="Register a document">
      <form onSubmit={submit} className="mt-4 grid gap-4">
        <div>
          <label className="label" htmlFor="type">Document type</label>
          <select id="type" className="field" value={type || types[0]?.id || ''} onChange={(e) => setType(e.target.value)}>
            {types.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="po">PO number</label>
          <input id="po" className="field" value={po} onChange={(e) => setPo(e.target.value)} placeholder="PO-2026-0110" />
        </div>
        <div>
          <label className="label" htmlFor="part">Part description (required)</label>
          <input id="part" className="field" required value={part} onChange={(e) => setPart(e.target.value)} placeholder="Suction head for feeder" />
        </div>
        <div>
          <label className="label" htmlFor="priority">Priority</label>
          <select id="priority" className="field" value={priority} onChange={(e) => setPriority(e.target.value)}>
            <option value="low">Low</option>
            <option value="normal">Normal</option>
            <option value="high">High</option>
            <option value="urgent">Urgent</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="notes">Notes</label>
          <textarea id="notes" className="field" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
        <button className="btn btn-primary" disabled={busy}>
          {busy ? 'Registering...' : 'Register and get cover sheet'}
        </button>
      </form>
    </Page>
  )
}
