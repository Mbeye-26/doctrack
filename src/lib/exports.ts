import type { Report } from './report'
import { fmtDate, fmtDur } from './doctrack'

export const REPORT_TITLE = 'DocTrack report · MCC Premium Label Solutions'

const pct = (n: number) => `${(n * 100).toFixed(0)}%`
const hrs = (ms: number | null) => (ms === null ? '-' : fmtDur(ms))
const fileStamp = () => new Date().toISOString().slice(0, 10)

export async function exportExcel(r: Report, nowMs: number) {
  // Loaded only when the button is pressed.
  const { default: writeXlsxFile } = await import('write-excel-file/browser')
  const bold = (value: string) => ({ value, fontWeight: 'bold' as const })
  const head = (...cols: string[]) => cols.map(bold)
  const dueRows = (rows: Report['overdue']) => [
    head('Tracking ID', 'Part', 'Holder / addressed to', 'Time in this state', 'Status'),
    ...rows.map((x) => [x.d.tracking_id, x.d.part_description, r.name(x.d.to_id ?? x.d.holder_id), fmtDur(x.h.ms), x.h.label]),
  ]

  await writeXlsxFile([
    {
      sheet: 'Summary',
      columns: [{ width: 34 }, { width: 16 }],
      data: [
        [bold(REPORT_TITLE)],
        [`Made ${fmtDate(nowMs)}`],
        [],
        head('Measure', 'Count'),
        ['Overdue papers', r.overdue.length],
        ['Sent but not received', r.unreceived.length],
        ['Missing papers', r.missing.length],
        ['All papers', r.docs.length],
      ],
    },
    { sheet: 'Stuck and overdue', columns: [{ width: 14 }, { width: 40 }, { width: 24 }, { width: 20 }, { width: 24 }], data: dueRows(r.overdue) },
    { sheet: 'Sent not received', columns: [{ width: 14 }, { width: 40 }, { width: 24 }, { width: 20 }, { width: 24 }], data: dueRows(r.unreceived) },
    {
      sheet: 'Bottleneck ranking',
      columns: [{ width: 24 }, { width: 10 }, { width: 18 }, { width: 18 }, { width: 18 }, { width: 10 }, { width: 10 }],
      data: [
        head('Person', 'Received', 'Average hold', 'Average transit', 'Average action time', 'Rejected', 'Returned'),
        ...r.bottleneck.map((s) => [r.name(s.id), s.received, hrs(s.avgHold), hrs(s.avgTransit), hrs(s.avgAction), s.rejected, s.returned]),
      ],
    },
    {
      sheet: 'By department',
      columns: [{ width: 20 }, { width: 10 }, { width: 12 }, { width: 10 }, { width: 10 }, { width: 18 }],
      data: [
        head('Department', 'People', 'Held now', 'Late', 'Received', 'Average hold'),
        ...r.byDept.map((d) => [d.department, d.people, d.heldNow, d.late, d.received, hrs(d.avgHold)]),
      ],
    },
    {
      sheet: 'Decisions',
      columns: [{ width: 28 }, { width: 14 }],
      data: [
        head('Measure', 'Value'),
        ['Papers registered', r.decisions.total],
        ['Rejected', r.decisions.rejected],
        ['Rejection rate', pct(r.decisions.rejectionRate)],
        ['Returned', r.decisions.returned],
        ['Return rate', pct(r.decisions.returnRate)],
      ],
    },
    {
      sheet: 'Route changes',
      columns: [{ width: 18 }, { width: 14 }, { width: 22 }, { width: 22 }, { width: 18 }],
      data: [
        head('When', 'Tracking ID', 'From', 'To', 'Reason'),
        ...r.routeChanges.map((c) => [fmtDate(c.at), c.tracking, c.from, c.to, c.reason]),
      ],
    },
  ]).toFile(`DocTrack-report-${fileStamp()}.xlsx`)
}

export async function exportPdf(r: Report, nowMs: number) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  let y = 48
  doc.setFontSize(16)
  doc.text(REPORT_TITLE, 40, y)
  doc.setFontSize(10)
  y += 18
  doc.text(`Made ${fmtDate(nowMs)} (Dar es Salaam time)`, 40, y)
  y += 14

  const section = (title: string, head: string[], body: (string | number)[][]) => {
    y += 22
    doc.setFontSize(12)
    doc.text(title, 40, y)
    autoTable(doc, {
      startY: y + 6,
      head: [head],
      body: body.length ? body : [['None', ...head.slice(1).map(() => '')]],
      styles: { fontSize: 9 },
      headStyles: { fillColor: [0, 122, 85] },
      margin: { left: 40, right: 40 },
    })
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY
    if (y > 740) {
      doc.addPage()
      y = 40
    }
  }
  const due = (rows: Report['overdue']) =>
    rows.map((x) => [x.d.tracking_id, x.d.part_description, r.name(x.d.to_id ?? x.d.holder_id), fmtDur(x.h.ms), x.h.label])

  section('Summary', ['Measure', 'Count'], [
    ['Overdue papers', r.overdue.length],
    ['Sent but not received', r.unreceived.length],
    ['Missing papers', r.missing.length],
    ['All papers', r.docs.length],
  ])
  section('Stuck and overdue', ['Tracking ID', 'Part', 'Holder', 'Time in state', 'Status'], due(r.overdue))
  section('Sent but not received', ['Tracking ID', 'Part', 'Addressed to', 'Time in state', 'Status'], due(r.unreceived))
  section('Bottleneck ranking', ['Person', 'Received', 'Avg hold', 'Avg transit', 'Avg action', 'Rejected', 'Returned'],
    r.bottleneck.map((s) => [r.name(s.id), s.received, hrs(s.avgHold), hrs(s.avgTransit), hrs(s.avgAction), s.rejected, s.returned]))
  section('By department', ['Department', 'People', 'Held now', 'Late', 'Received', 'Avg hold'],
    r.byDept.map((d) => [d.department, d.people, d.heldNow, d.late, d.received, hrs(d.avgHold)]))
  section('Decisions', ['Measure', 'Value'], [
    ['Papers registered', r.decisions.total],
    ['Rejected', `${r.decisions.rejected} (${pct(r.decisions.rejectionRate)})`],
    ['Returned', `${r.decisions.returned} (${pct(r.decisions.returnRate)})`],
  ])
  section('Route changes', ['When', 'Tracking ID', 'From', 'To', 'Reason'],
    r.routeChanges.map((c) => [fmtDate(c.at), c.tracking, c.from, c.to, c.reason]))

  doc.save(`DocTrack-report-${fileStamp()}.pdf`)
}

