import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { loadState } from './lib/api'
import type { AppState, Doc, DocType, Person } from './lib/doctrack'

interface Ctx {
  state: AppState | null
  loading: boolean
  error: string | null
  nowMs: number
  me: Person | undefined
  signIn: (id: string) => void
  signOut: () => void
  refresh: () => Promise<AppState | null>
  person: (id: string | null | undefined) => Person | undefined
  type: (id: string) => DocType | undefined
  docByTracking: (tid: string) => Doc | undefined
}

const C = createContext<Ctx | null>(null)
const KEY = 'doctrack.person'

export function AppProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  // The acting person is remembered on this device. It is NOT verified until real
  // work sign-in (Microsoft) replaces the sample sign-in screen.
  const [meId, setMeId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(KEY)
    } catch {
      return null
    }
  })
  const q = useQuery({ queryKey: ['state'], queryFn: loadState, refetchInterval: 20_000, staleTime: 5_000 })
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 30_000)
    return () => clearInterval(t)
  }, [])

  const state = q.data ?? null
  // Server time, kept moving between refreshes.
  const nowMs = useMemo(() => {
    void tick
    if (!state) return Date.now()
    return new Date(state.now).getTime() + (Date.now() - q.dataUpdatedAt)
  }, [state, q.dataUpdatedAt, tick])

  const people = useMemo(() => new Map((state?.people ?? []).map((p) => [p.id, p])), [state])
  const types = useMemo(() => new Map((state?.doc_types ?? []).map((t) => [t.id, t])), [state])

  const signIn = useCallback((id: string) => {
    try {
      localStorage.setItem(KEY, id)
    } catch {
      /* private window: still works for this visit */
    }
    setMeId(id)
  }, [])
  const signOut = useCallback(() => {
    try {
      localStorage.removeItem(KEY)
    } catch {
      /* ignore */
    }
    setMeId(null)
  }, [])
  const refresh = useCallback(async () => {
    await qc.invalidateQueries({ queryKey: ['state'] })
    return (qc.getQueryData(['state']) as AppState | undefined) ?? null
  }, [qc])

  const value: Ctx = {
    state,
    loading: q.isLoading,
    error: q.error ? 'Could not load DocTrack. Check the connection and try again.' : null,
    nowMs,
    me: meId ? people.get(meId) : undefined,
    signIn,
    signOut,
    refresh,
    person: (id) => (id ? people.get(id) : undefined),
    type: (id) => types.get(id),
    docByTracking: (tid) => state?.documents.find((d) => d.tracking_id === tid.toUpperCase()),
  }
  return <C.Provider value={value}>{children}</C.Provider>
}

export function useApp() {
  const v = useContext(C)
  if (!v) throw new Error('useApp must be used inside AppProvider')
  return v
}
