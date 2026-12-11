import { useEffect, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { X } from 'lucide-react'
import { docHealth, fmtDur, type Doc, type Health, type Tone } from '../lib/doctrack'
import { useApp } from '../state'

export const toneClass: Record<Tone, string> = {
  green: 'bg-brand-green/10 text-brand-green border-brand-green/40',
  yellow: 'bg-brand-yellow/20 text-[#7a5f00] border-brand-yellow',
  red: 'bg-red-50 text-red-700 border-red-300',
  grey: 'bg-soft text-neutral-600 border-line',
  blue: 'bg-brand-blue/15 text-[#1d5f8f] border-brand-blue/50',
}
export const toneColor: Record<Tone, string> = {
  green: '#2A9D5C',
  yellow: '#E8C23A',
  red: '#C0392B',
  grey: '#8A9099',
  blue: '#62A0D0',
}

export function Chip({ h }: { h: Health }) {
  return (
    <span className={`inline-flex items-center rounded-full border px-3 py-1 text-sm font-semibold ${toneClass[h.tone]}`}>
      {h.label}
    </span>
  )
}

export function useHealth() {
  const { state, nowMs, type } = useApp()
  return (d: Doc) => docHealth(d, state?.events ?? [], type(d.doc_type_id), nowMs)
}

const priorityLabel: Record<string, string> = { low: 'Low', normal: 'Normal', high: 'High', urgent: 'Urgent' }

export function DocCard({ doc }: { doc: Doc }) {
  const { person, type } = useApp()
  const health = useHealth()(doc)
  const t = type(doc.doc_type_id)
  const where =
    doc.state === 'in_transit' || doc.state === 'returned'
      ? `On its way to ${person(doc.to_id)?.name ?? '?'}`
      : doc.state === 'closed'
        ? `Filed: ${doc.file_location ?? '-'}`
        : `With ${person(doc.holder_id)?.name ?? '?'}`
  return (
    <Link to={`/d/${doc.tracking_id}`} className="card block p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="font-heading text-base font-semibold">{doc.tracking_id}</div>
          <div className="truncate text-sm text-neutral-700">{doc.part_description}</div>
        </div>
        <Chip h={health} />
      </div>
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm text-neutral-600">
        <span>{where}</span>
        <span>· {fmtDur(health.ms)} in this state</span>
        {doc.priority !== 'normal' && (
          <span className={doc.priority === 'urgent' ? 'font-semibold text-red-700' : ''}>· {priorityLabel[doc.priority]}</span>
        )}
        {t && <span>· {t.name}</span>}
      </div>
    </Link>
  )
}

export function Section({ title, count, children, empty }: { title: string; count?: number; children: ReactNode; empty?: string }) {
  return (
    <section className="mt-6">
      <h2 className="mb-2 flex items-baseline gap-2 text-lg font-semibold">
        {title}
        {count !== undefined && <span className="text-sm font-normal text-neutral-500">{count}</span>}
      </h2>
      {count === 0 && empty ? <p className="text-sm text-neutral-500">{empty}</p> : <div className="grid gap-3">{children}</div>}
    </section>
  )
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-label={title}
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-[14px] bg-white p-5 sm:rounded-[14px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button aria-label="Close" onClick={onClose} className="rounded-full p-2 hover:bg-soft">
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function Page({ title, children, wide }: { title?: string; children: ReactNode; wide?: boolean }) {
  return (
    <main className={`mx-auto w-full px-4 pb-24 pt-4 ${wide ? 'max-w-6xl' : 'max-w-2xl'}`}>
      {title && <h1 className="mb-1 text-2xl font-bold">{title}</h1>}
      {children}
    </main>
  )
}
