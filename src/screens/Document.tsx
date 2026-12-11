import { useEffect, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import QRCode from 'qrcode'
import { Check, CornerUpLeft, Forward, Printer, Send, ThumbsUp, TriangleAlert, X, Archive, Smartphone, Monitor } from 'lucide-react'
import { act, type ActArgs } from '../lib/api'
import { APP_URL } from '../lib/supabase'
import { eventsOf, fmtDate, fmtDur, planAction, REASONS, type Doc, type Ev } from '../lib/doctrack'
import { useApp } from '../state'
import { Chip, Modal, Page, useHealth } from '../components/ui'

type Dialog = 'send' | 'forward' | 'return' | 'reject' | 'close' | 'missing' | null

export function DocumentPage() {
  const { tid } = useParams()
  const { state, me, person, type, refresh } = useApp()
  const health = useHealth()
  const [dialog, setDialog] = useState<Dialog>(null)
  const [busy, setBusy] = useState(false)
  const doc = state?.documents.find((d) => d.tracking_id === tid?.toUpperCase())
  const [qr, setQr] = useState('')

  useEffect(() => {
    if (!doc) return
    QRCode.toDataURL(`${APP_URL}#/d/${doc.tracking_id}`, { width: 280, margin: 1 }).then(setQr, () => setQr(''))
  }, [doc?.tracking_id]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!state) return <Page><p>Loading...</p></Page>
  if (!doc)
    return (
      <Page title="Not found">
        <p className="mt-2">{tid} was not found. Check the number on the cover sheet.</p>
        <Link className="btn mt-4" to="/scan">Scan again</Link>
      </Page>
    )

  const t = type(doc.doc_type_id)
  const h = health(doc)
  const events = eventsOf(state.events, doc.id)
  const plan = planAction(doc, t, state.events, me)
  const inTransit = doc.state === 'in_transit' || doc.state === 'returned'
  const step = t?.route[doc.step - 1]

  async function run(a: Omit<ActArgs, 'actor' | 'doc' | 'version'>, done: (d: Doc | undefined) => string) {
    if (!me || !doc) return
    setBusy(true)
    const r = await act({ ...a, actor: me.id, doc: doc.id, version: doc.version })
    if (!r.ok) {
      setBusy(false)
      toast.error(r.error)
      if (r.error.startsWith('Someone else')) void refresh()
      return false
    }
    const fresh = await refresh()
    setBusy(false)
    setDialog(null)
    toast.success(done(fresh?.documents.find((d) => d.id === doc.id)))
    return true
  }

  const wasSentTo = (d: Doc | undefined) => person(d?.to_id)?.name ?? 'the next person'

  return (
    <Page>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{doc.tracking_id}</h1>
          <p className="text-neutral-700">{doc.part_description}</p>
        </div>
        <Chip h={h} />
      </div>

      {plan.readOnly && <p className="card mt-3 bg-soft p-3 text-sm">Auditors have read-only access.</p>}
      {inTransit && plan.canConfirm && (
        <p className="card mt-3 border-brand-teal bg-brand-teal/5 p-3 text-sm font-medium">
          This paper was sent to you. Confirm receipt when you have it in your hands.
        </p>
      )}
      {inTransit && !plan.canConfirm && (
        <p className="card mt-3 bg-soft p-3 text-sm">
          On its way to <b>{person(doc.to_id)?.name}</b>. They must confirm receipt.
        </p>
      )}

      <dl className="card mt-4 grid grid-cols-2 gap-x-4 gap-y-3 p-4 text-sm">
        <Info label="Type" value={t?.name} />
        <Info label="PO number" value={doc.po_number || '-'} />
        <Info label="Priority" value={<span className="capitalize">{doc.priority}</span>} />
        <Info label={inTransit ? 'Last confirmed holder' : 'Holder'} value={person(doc.holder_id)?.name} />
        <Info label="Time in this state" value={fmtDur(h.ms)} />
        <Info label="Current step" value={step ? `${doc.step}. ${step.label}` : '-'} />
        <Info label="Registered" value={fmtDate(doc.created_at)} />
        <Info label="Requested by" value={person(doc.created_by)?.name} />
        <Info label="Filed in" value={doc.file_location || '-'} />
        <Info label="Time limit" value={h.limitHours ? `${h.limitHours} h at this step` : '-'} />
        {doc.notes && (
          <div className="col-span-2">
            <dt className="text-neutral-500">Notes</dt>
            <dd className="font-medium">{doc.notes}</dd>
          </div>
        )}
      </dl>

      {t && (
        <ol className="mt-3 flex flex-wrap gap-2 text-xs">
          {t.route.map((s, i) => (
            <li
              key={i}
              className={`rounded-full border px-3 py-1 ${i + 1 === doc.step ? 'border-brand-teal bg-brand-teal text-white' : i + 1 < doc.step ? 'border-line bg-soft text-neutral-500' : 'border-line'}`}
            >
              {i + 1}. {s.label}
              {s.person_id ? ` · ${person(s.person_id)?.name.split(' ')[0]}` : ''}
            </li>
          ))}
        </ol>
      )}

      <div className="mt-4 grid gap-3">
        {plan.canConfirm && (
          <button className="btn btn-primary" disabled={busy} onClick={() => run({ action: 'confirm' }, () => 'Receipt confirmed. You are now the holder.')}>
            <Check size={20} /> Confirm receipt
          </button>
        )}
        {plan.canApprove && (
          <button
            className="btn btn-primary"
            disabled={busy}
            onClick={() => run({ action: 'approve' }, (d) => `Approved and sent to ${wasSentTo(d)}.`)}
          >
            <ThumbsUp size={20} /> Approve and send
          </button>
        )}
        {plan.canSend && (
          <button className="btn" disabled={busy} onClick={() => setDialog('send')}>
            <Send size={20} /> Send{plan.next ? ` to ${person(plan.next)?.name.split(' ')[0]}` : ''}
          </button>
        )}
        <div className="grid grid-cols-2 gap-3">
          {plan.canForward && (
            <button className="btn" disabled={busy} onClick={() => setDialog('forward')}>
              <Forward size={20} /> Forward
            </button>
          )}
          {plan.canReturn && (
            <button className="btn" disabled={busy} onClick={() => setDialog('return')}>
              <CornerUpLeft size={20} /> Return
            </button>
          )}
          {plan.canReject && (
            <button className="btn btn-danger" disabled={busy} onClick={() => setDialog('reject')}>
              <X size={20} /> Reject
            </button>
          )}
          {plan.canClose && (
            <button className="btn btn-primary" disabled={busy} onClick={() => setDialog('close')}>
              <Archive size={20} /> Close
            </button>
          )}
          {plan.canMissing && (
            <button className="btn btn-danger" disabled={busy} onClick={() => setDialog('missing')}>
              <TriangleAlert size={20} /> Report missing
            </button>
          )}
        </div>
      </div>

      <h2 className="mt-8 text-lg font-semibold">Timeline</h2>
      <ol className="mt-2 border-l-2 border-line pl-4">
        {events.map((e) => (
          <li key={e.id} className="relative pb-4">
            <span className="absolute -left-[23px] top-1 h-3 w-3 rounded-full border-2 border-white bg-brand-teal" />
            <div className="text-sm font-medium">{describe(e, person)}</div>
            {e.reason && <div className="text-sm text-neutral-600">Reason: {e.reason}</div>}
            {e.comment && <div className="text-sm text-neutral-600">{e.comment}</div>}
            <div className="flex items-center gap-1 text-xs text-neutral-500">
              {e.device === 'Phone' ? <Smartphone size={12} /> : <Monitor size={12} />} {fmtDate(e.at)}
            </div>
          </li>
        ))}
      </ol>

      <h2 className="mt-6 text-lg font-semibold">Cover sheet</h2>
      <p className="mb-2 text-sm text-neutral-600">Print this sheet and staple it to the paper.</p>
      <CoverSheet doc={doc} qr={qr} />
      <button className="btn mt-3 w-full" onClick={() => window.print()}>
        <Printer size={20} /> Print cover sheet
      </button>
      <div className="cover-only">
        <CoverSheet doc={doc} qr={qr} big />
      </div>

      {(dialog === 'send' || dialog === 'forward') && (
        <SendDialog
          forward={dialog === 'forward'}
          next={plan.next}
          busy={busy}
          doc={doc}
          onClose={() => setDialog(null)}
          onSubmit={(to, reason, comment) =>
            run({ action: dialog, to, reason, comment }, (d) => `Sent to ${wasSentTo(d)}.`)
          }
        />
      )}
      {dialog === 'return' && (
        <CommentDialog
          title="Return this paper"
          hint="Write what needs to be fixed. It goes back to the person who handed it to you."
          button="Return paper"
          busy={busy}
          onClose={() => setDialog(null)}
          onSubmit={(comment) => run({ action: 'return', comment }, (d) => `Returned to ${wasSentTo(d)}.`)}
        />
      )}
      {dialog === 'reject' && (
        <CommentDialog
          title="Reject this paper"
          hint="Write why it is rejected. The paper stops here."
          button="Reject paper"
          danger
          busy={busy}
          onClose={() => setDialog(null)}
          onSubmit={(comment) => run({ action: 'reject', comment }, () => 'Paper rejected.')}
        />
      )}
      {dialog === 'missing' && (
        <CommentDialog
          title="Report this paper missing"
          hint="Say where you last saw it."
          button="Report missing"
          danger
          optional
          busy={busy}
          onClose={() => setDialog(null)}
          onSubmit={(comment) => run({ action: 'missing', comment }, () => 'Reported missing.')}
        />
      )}
      {dialog === 'close' && (
        <CommentDialog
          title="Close this paper"
          hint="Record where the paper is filed, for example Cabinet B, Procurement."
          button="Close paper"
          field="Filed in"
          busy={busy}
          onClose={() => setDialog(null)}
          onSubmit={(file) => run({ action: 'close', file }, () => 'Paper closed and filed.')}
        />
      )}
    </Page>
  )
}

function Info({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <dt className="text-neutral-500">{label}</dt>
      <dd className="font-medium">{value ?? '-'}</dd>
    </div>
  )
}

function describe(e: Ev, person: (id: string | null | undefined) => { name: string } | undefined) {
  const a = person(e.actor_id)?.name ?? 'Someone'
  const to = person(e.to_id)?.name
  switch (e.kind) {
    case 'registered': return `${a} registered the paper`
    case 'sent': return `${a} sent it to ${to}`
    case 'received': return `${a} confirmed receipt`
    case 'approved': return `${a} approved it`
    case 'rejected': return `${a} rejected it`
    case 'returned': return `${a} returned it to ${to}`
    case 'closed': return `${a} closed it`
    case 'missing': return `${a} reported it missing`
  }
}

function CoverSheet({ doc, qr, big }: { doc: Doc; qr: string; big?: boolean }) {
  const { type } = useApp()
  return (
    <div className={`rounded-[14px] border-2 border-ink p-5 text-center ${big ? 'mx-auto max-w-md' : ''}`}>
      <div className="flex items-center justify-center gap-2">
        <span className="grid h-10 w-10 place-items-center rounded-[10px] bg-brand-teal font-heading text-sm font-bold text-white">MCC</span>
        <span className="font-heading text-sm font-semibold">MCC Premium Label Solutions</span>
      </div>
      <div className="mt-3 font-heading text-4xl font-bold tracking-wide">{doc.tracking_id}</div>
      <div className="mt-1 text-sm">{type(doc.doc_type_id)?.name}{doc.po_number ? ` · ${doc.po_number}` : ''}</div>
      {qr && <img src={qr} alt={`QR code for ${doc.tracking_id}`} className="mx-auto my-3 h-56 w-56" />}
      <p className="text-sm font-semibold">Scan this code every time you send or receive this paper. Keep this sheet stapled to the document.</p>
    </div>
  )
}

function SendDialog(props: {
  forward: boolean
  next: string | null
  doc: Doc
  busy: boolean
  onClose: () => void
  onSubmit: (to: string, reason: string | null, comment: string) => void
}) {
  const { state, me, person } = useApp()
  const [to, setTo] = useState(props.forward ? '' : (props.next ?? ''))
  const [reason, setReason] = useState('')
  const [comment, setComment] = useState('')
  const options = (state?.people ?? []).filter((p) => p.id !== me?.id && p.role !== 'auditor')
  const target = person(to)
  const changed = props.forward || (to !== '' && to !== props.next)
  const onLeave = target?.on_leave
  const backup = person(target?.backup_id)
  const problem = !to
    ? 'Choose who gets the paper.'
    : onLeave && !backup
      ? `${target?.name} is on leave and has no backup. Choose someone else.`
      : changed && !onLeave && !reason
        ? 'Choose a reason for changing the route.'
        : null

  return (
    <Modal title={props.forward ? 'Forward this paper' : 'Send this paper'} onClose={props.onClose}>
      <div className="grid gap-4">
        <div>
          <label className="label" htmlFor="to">Send to</label>
          <select id="to" className="field" value={to} onChange={(e) => setTo(e.target.value)}>
            <option value="">Choose a person</option>
            {options.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} · {p.job_title}{p.id === props.next ? ' (next in route)' : ''}{p.on_leave ? ' (on leave)' : ''}
              </option>
            ))}
          </select>
        </div>
        {onLeave && backup && (
          <p className="card border-brand-yellow bg-brand-yellow/10 p-3 text-sm">
            {target?.name} is on leave. The paper will go to their backup, <b>{backup.name}</b>.
          </p>
        )}
        {changed && !onLeave && (
          <div>
            <label className="label" htmlFor="reason">Reason for changing the route</label>
            <select id="reason" className="field" value={reason} onChange={(e) => setReason(e.target.value)}>
              <option value="">Choose a reason</option>
              {REASONS.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </div>
        )}
        <div>
          <label className="label" htmlFor="c">Note (optional)</label>
          <textarea id="c" className="field" value={comment} onChange={(e) => setComment(e.target.value)} />
        </div>
        {problem && to && <p className="text-sm text-red-700">{problem}</p>}
        <button className="btn btn-primary" disabled={props.busy || !!problem} onClick={() => props.onSubmit(to, changed && !onLeave ? reason : null, comment)}>
          <Send size={20} /> {props.forward ? 'Forward paper' : 'Send paper'}
        </button>
      </div>
    </Modal>
  )
}

function CommentDialog(props: {
  title: string
  hint: string
  button: string
  field?: string
  danger?: boolean
  optional?: boolean
  busy: boolean
  onClose: () => void
  onSubmit: (text: string) => void
}) {
  const [text, setText] = useState('')
  const missing = !props.optional && !text.trim()
  return (
    <Modal title={props.title} onClose={props.onClose}>
      <div className="grid gap-4">
        <div>
          <label className="label" htmlFor="txt">{props.field ?? 'Comment'}</label>
          <textarea id="txt" className="field" value={text} onChange={(e) => setText(e.target.value)} placeholder={props.hint} />
          <p className="mt-1 text-sm text-neutral-600">{props.hint}</p>
        </div>
        <button className={`btn ${props.danger ? 'btn-danger' : 'btn-primary'}`} disabled={props.busy || missing} onClick={() => props.onSubmit(text)}>
          {props.button}
        </button>
      </div>
    </Modal>
  )
}
