import { useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { FileSpreadsheet, FileText } from 'lucide-react'
import { buildReport } from '../lib/report'
import { exportExcel, exportPdf } from '../lib/exports'
import { fmtDate, fmtDur } from '../lib/doctrack'
import { useApp } from '../state'
import { Chip, Page } from '../components/ui'

const pct = (n: number) => `${(n * 100).toFixed(0)}%`

function Table({ head, rows, empty }: { head: string[]; rows: ReactNode[][]; empty: string }) {
  if (!rows.length) return <p className="card p-4 text-sm text-neutral-600">{empty}</p>
  return (
    <div className="card overflow-x-auto">
      <table className="w-full min-w-[520px] text-left text-sm">
        <thead>
          <tr className="border-b border-line bg-soft">
            {head.map((h) => (
              <th key={h} className="px-3 py-2 font-semibold">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-line last:border-0">
              {r.map((c, j) => (
                <td key={j} className="px-3 py-2">{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Tile({ label, value, tone }: { label: string; value: number; tone: 'red' | 'grey' }) {
  return (
    <div className={`card p-4 ${value > 0 && tone === 'red' ? 'border-red-300 bg-red-50' : ''}`}>
      <div className="font-heading text-3xl font-bold">{value}</div>
      <div className="text-sm text-neutral-700">{label}</div>
    </div>
  )
}

const H = ({ children }: { children: ReactNode }) => <h2 className="mb-2 mt-8 text-lg font-semibold">{children}</h2>

export function Dashboard() {
  const { state, me, nowMs } = useApp()
  const [busy, setBusy] = useState<'xlsx' | 'pdf' | null>(null)
  const r = useMemo(() => (state ? buildReport(state, nowMs) : null), [state, nowMs])

  if (me?.role === 'employee')
    return (
      <Page title="Dashboard">
        <p className="card mt-3 p-4">The dashboard is for managers, Procurement and auditors.</p>
      </Page>
    )
  if (!r || !state) return <Page title="Dashboard"><p>Loading...</p></Page>

  async function run(kind: 'xlsx' | 'pdf') {
    if (!r) return
    setBusy(kind)
    try {
      await (kind === 'xlsx' ? exportExcel(r, nowMs) : exportPdf(r, nowMs))
      toast.success(kind === 'xlsx' ? 'Excel report downloaded.' : 'PDF report downloaded.')
    } catch {
      toast.error('The report could not be made. Try again.')
    }
    setBusy(null)
  }

  const link = (id: string, t: string) => <Link className="font-semibold text-brand-teal underline" to={`/d/${t}`} key={id}>{t}</Link>

  return (
    <Page title="Dashboard" wide>
      <div className="mt-2 flex flex-wrap gap-3">
        <button className="btn" disabled={!!busy} onClick={() => run('xlsx')}>
          <FileSpreadsheet size={20} /> {busy === 'xlsx' ? 'Making Excel...' : 'Export to Excel'}
        </button>
        <button className="btn" disabled={!!busy} onClick={() => run('pdf')}>
          <FileText size={20} /> {busy === 'pdf' ? 'Making PDF...' : 'Export to PDF'}
        </button>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-3">
        <Tile label="Overdue" value={r.overdue.length} tone="red" />
        <Tile label="Not received" value={r.unreceived.length} tone="red" />
        <Tile label="Missing" value={r.missing.length} tone="red" />
      </div>

      <H>Stuck and overdue</H>
      <Table
        head={['Paper', 'Part', 'Holder', 'Time in state', 'Status']}
        empty="No paper is past its time limit."
        rows={r.overdue.map((x) => [link(x.d.id, x.d.tracking_id), x.d.part_description, r.name(x.d.holder_id), fmtDur(x.h.ms), <Chip key="c" h={x.h} />])}
      />

      <H>Sent but not received</H>
      <Table
        head={['Paper', 'Part', 'Addressed to', 'Waiting', 'Status']}
        empty="Every paper that was sent has been received."
        rows={r.unreceived.map((x) => [link(x.d.id, x.d.tracking_id), x.d.part_description, r.name(x.d.to_id), fmtDur(x.h.ms), <Chip key="c" h={x.h} />])}
      />

      {r.missing.length > 0 && (
        <>
          <H>Missing</H>
          <Table
            head={['Paper', 'Part', 'Last holder', 'Missing for']}
            empty=""
            rows={r.missing.map((x) => [link(x.d.id, x.d.tracking_id), x.d.part_description, r.name(x.d.holder_id), fmtDur(x.h.ms)])}
          />
        </>
      )}

      <H>Bottleneck ranking</H>
      <p className="mb-2 text-sm text-neutral-600">
        People ordered by average hold time (from confirming receipt to handing on, including papers they still hold). Action time counts only papers already passed on.
      </p>
      <Table
        head={['Person', 'Received', 'Avg hold', 'Avg transit', 'Avg action', 'Rejected', 'Returned']}
        empty="Nobody has held a paper yet."
        rows={r.bottleneck.map((s) => [
          <span key="n" className="font-medium">{r.name(s.id)}</span>,
          s.received,
          s.avgHold === null ? '-' : fmtDur(s.avgHold),
          s.avgTransit === null ? '-' : fmtDur(s.avgTransit),
          s.avgAction === null ? '-' : fmtDur(s.avgAction),
          s.rejected,
          s.returned,
        ])}
      />

      <H>By department</H>
      <Table
        head={['Department', 'People', 'Held now', 'Late', 'Received', 'Avg hold']}
        empty="No departments."
        rows={r.byDept.map((d) => [d.department, d.people, d.heldNow, d.late, d.received, d.avgHold === null ? '-' : fmtDur(d.avgHold)])}
      />

      <H>Decisions</H>
      <div className="grid grid-cols-2 gap-3">
        <div className="card p-4">
          <div className="font-heading text-3xl font-bold">{pct(r.decisions.rejectionRate)}</div>
          <div className="text-sm text-neutral-700">Rejection rate · {r.decisions.rejected} of {r.decisions.total} papers</div>
        </div>
        <div className="card p-4">
          <div className="font-heading text-3xl font-bold">{pct(r.decisions.returnRate)}</div>
          <div className="text-sm text-neutral-700">Return rate · {r.decisions.returned} of {r.decisions.total} papers</div>
        </div>
      </div>

      <H>Route changes</H>
      <Table
        head={['When', 'Paper', 'From', 'To', 'Reason']}
        empty="Nobody has skipped or added a step yet."
        rows={r.routeChanges.map((c) => [fmtDate(c.at), c.tracking, c.from, c.to, c.reason])}
      />
    </Page>
  )
}
