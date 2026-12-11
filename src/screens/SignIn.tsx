import { useApp } from '../state'
import { Page } from '../components/ui'
import { TriangleAlert } from 'lucide-react'

export function SignIn() {
  const { state, signIn, loading, error } = useApp()
  return (
    <Page>
      <div className="mb-6 mt-4 flex items-center gap-3">
        <span className="grid h-12 w-12 place-items-center rounded-[12px] bg-brand-teal font-heading font-bold text-white">MCC</span>
        <div>
          <h1 className="text-2xl font-bold">DocTrack</h1>
          <p className="text-sm text-neutral-600">MCC Premium Label Solutions</p>
        </div>
      </div>
      <div className="card mb-4 flex gap-3 border-brand-yellow bg-brand-yellow/10 p-4 text-sm">
        <TriangleAlert className="mt-0.5 shrink-0 text-[#7a5f00]" size={20} />
        <p>
          <b>Sample sign-in.</b> Choose a sample person to act as them. Anyone with the link can act as any sample person.
          The people and papers here are made up. Work sign-in will replace this screen.
        </p>
      </div>
      <h2 className="mb-2 text-lg font-semibold">Who are you?</h2>
      {loading && <p className="text-neutral-600">Loading people...</p>}
      {error && <p className="text-red-700">{error}</p>}
      <div className="grid gap-3">
        {state?.people.map((p) => (
          <button key={p.id} onClick={() => signIn(p.id)} className="card flex min-h-16 items-center justify-between p-4 text-left">
            <span>
              <span className="block font-semibold">{p.name}</span>
              <span className="text-sm text-neutral-600">
                {p.job_title} · {p.department}
              </span>
            </span>
            <span className="rounded-full bg-soft px-3 py-1 text-xs font-semibold capitalize">{p.role === 'admin' ? 'Procurement admin' : p.role}</span>
          </button>
        ))}
      </div>
    </Page>
  )
}
