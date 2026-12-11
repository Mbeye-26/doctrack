import { supabase } from './supabase'
import type { AppState } from './doctrack'

export type Result = { ok: true; doc_id?: string; tracking_id?: string } | { ok: false; error: string }

export const deviceNow = (): 'Phone' | 'Desktop' => (window.innerWidth < 768 ? 'Phone' : 'Desktop')

async function call(fn: string, args: Record<string, unknown>): Promise<Result> {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) return { ok: false, error: 'Could not reach DocTrack. Check the connection and try again.' }
  return data as Result
}

export async function loadState(): Promise<AppState> {
  const { data, error } = await supabase.rpc('dt_state')
  if (error) throw new Error(error.message)
  return data as AppState
}

export interface ActArgs {
  actor: string
  doc: string
  action: 'confirm' | 'send' | 'forward' | 'approve' | 'return' | 'reject' | 'close' | 'missing'
  to?: string | null
  reason?: string | null
  comment?: string | null
  file?: string | null
  version?: number | null
}

export const act = (a: ActArgs) =>
  call('dt_act', {
    p_actor: a.actor,
    p_doc: a.doc,
    p_action: a.action,
    p_to: a.to ?? null,
    p_reason: a.reason ?? null,
    p_comment: a.comment ?? null,
    p_file: a.file ?? null,
    p_device: deviceNow(),
    p_version: a.version ?? null,
  })

export const registerDoc = (a: {
  actor: string
  type: string
  po: string
  part: string
  priority: string
  notes: string
}) =>
  call('dt_register', {
    p_actor: a.actor,
    p_type: a.type,
    p_po: a.po,
    p_part: a.part,
    p_priority: a.priority,
    p_notes: a.notes,
    p_device: deviceNow(),
  })

export const setLeave = (actor: string, onLeave: boolean, backup: string | null) =>
  call('dt_set_leave', { p_actor: actor, p_on_leave: onLeave, p_backup: backup })

export const saveRoute = (actor: string, type: string, route: unknown) =>
  call('dt_save_route', { p_actor: actor, p_type: type, p_route: route })
