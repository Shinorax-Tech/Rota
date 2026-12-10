import { supabase } from './supabase'
import { PERIOD_DAYS, type KpiMetric, type KpiPeriod } from '@/components/ui/kpi-stat-card'

/**
 * Admin portal data. Every call goes to an admin_* database function (supabase/admin.sql)
 * that runs on the server and first checks that the signed-in account is a platform admin.
 */

export type AdminUser = {
  id: string
  username: string
  display_name: string
  avatar_url: string | null
  color: string
  created_at: string
  failed: number
  locked_until: string | null
  has_pin: boolean
  sessions: number
  last_login: string | null
  push: number
  is_admin: boolean
}
export type AdminFlat = { id: string; name: string; admin_id: string; created_at: string; items: number; chores: number; last_activity: string | null }
export type AdminMember = { apartment_id: string; user_id: string; role: 'admin' | 'member'; away: boolean; joined_at: string }
export type AdminRequest = { id: string; apartment_id: string; user_id: string; status: string; created_at: string }
export type AdminPush = { endpoint: string; user_id: string; created_at: string }
export type AdminActivity = { flat: string; col: string; id: string; updated_at: string; title: string | null; by: string | null }
export type AdminDay = { day: string; signups: number; flats: number; changes: number }
export type AdminError = { id: number; at: string; user_id: string | null; message: string; source: string | null; url: string | null; ua: string | null }

export type ErrorEvent = {
  id: number
  at: string
  user_id: string | null
  flat: string | null
  page: string | null
  device: string | null
  release: string | null
  source: string | null
}
/** Errors with the same message, grouped (supabase/error-tracking.sql) */
export type ErrorGroup = {
  fingerprint: string
  kind: 'crash' | 'promise' | 'render' | 'network'
  message: string
  count: number
  count_24h: number
  users: number
  user_ids: string[]
  flats: string[]
  first_seen: string
  last_seen: string
  resolved_at: string | null
  resolved_by: string | null
  open: boolean
  came_back: boolean
  events: ErrorEvent[]
}

export type AdminData = {
  users: AdminUser[]
  flats: AdminFlat[]
  members: AdminMember[]
  requests: AdminRequest[]
  push: AdminPush[]
  activity: AdminActivity[]
  daily: AdminDay[]
  errors: AdminError[]
  /** null until error-tracking.sql has been run */
  errorGroups: ErrorGroup[] | null
  /** Why people deleted their account; null until membership.sql has been run */
  feedback: AccountFeedback[] | null
}

/** One answer from the delete-account form (anonymous: no name or username) */
export type AccountFeedback = { id: number; at: string; reason: string | null; note: string | null; days: number | null }

export type LoadResult = { ok: true; data: AdminData } | { ok: false; reason: 'forbidden' | 'not-installed' | 'error'; message: string }

export async function loadAdmin(): Promise<LoadResult> {
  const [{ data, error }, groups, feedback] = await Promise.all([
    supabase.rpc('admin_overview'),
    supabase.rpc('admin_errors'),
    supabase.rpc('admin_account_feedback'),
  ])
  if (!error)
    return {
      ok: true,
      data: {
        ...(data as AdminData),
        errorGroups: groups.error ? null : ((groups.data as ErrorGroup[]) ?? []),
        feedback: feedback.error ? null : ((feedback.data as AccountFeedback[]) ?? []),
      },
    }
  if (error.code === '42501') return { ok: false, reason: 'forbidden', message: error.message }
  if (error.code === 'PGRST202' || /could not find the function/i.test(error.message))
    return { ok: false, reason: 'not-installed', message: error.message }
  return { ok: false, reason: 'error', message: error.message }
}

/** Whether the signed-in account may open the portal (false when admin.sql isn't installed) */
export async function amPlatformAdmin() {
  const { data, error } = await supabase.rpc('is_platform_admin')
  return !error && data === true
}

/** Runs one admin change; returns an error message or null */
async function run(fn: string, args: Record<string, unknown>) {
  const { error } = await supabase.rpc(fn, args)
  return error ? error.message : null
}

export const adminActions = {
  moveUser: (user: string, flat: string, role: 'admin' | 'member', leaveOthers: boolean) =>
    run('admin_move_user', { p_user: user, p_flat: flat, p_role: role, p_leave_others: leaveOthers }),
  removeMember: (user: string, flat: string) => run('admin_remove_member', { p_user: user, p_flat: flat }),
  setRole: (user: string, flat: string, role: 'admin' | 'member') => run('admin_set_role', { p_user: user, p_flat: flat, p_role: role }),
  renameFlat: (flat: string, name: string) => run('admin_rename_flat', { p_flat: flat, p_name: name }),
  changeFlatId: (flat: string, newId: string) => run('admin_change_flat_id', { p_flat: flat, p_new: newId }),
  deleteFlat: (flat: string) => run('admin_delete_flat', { p_flat: flat }),
  unlock: (user: string) => run('admin_unlock', { p_user: user }),
  setPin: (user: string, pin: string) => run('admin_set_pin', { p_user: user, p_pin: pin }),
  signOut: (user: string) => run('admin_sign_out', { p_user: user }),
  deleteUser: (user: string) => run('admin_delete_user', { p_user: user }),
  deletePush: (endpoint: string) => run('admin_delete_push', { p_endpoint: endpoint }),
  clearErrors: () => run('admin_clear_errors', {}),
  resolveError: (fingerprint: string, resolved: boolean) => run('admin_resolve_error', { p_fingerprint: fingerprint, p_resolved: resolved }),
  deleteError: (fingerprint: string) => run('admin_delete_error', { p_fingerprint: fingerprint }),
}

/** Daily counts → the three KPI metrics, each with its change against the period before */
export function kpiMetrics(daily: AdminDay[]): KpiMetric[] {
  const metric = (key: keyof Omit<AdminDay, 'day'>, label: string, tone: KpiMetric['tone']): KpiMetric => {
    const all = daily.map((d) => Number(d[key]) || 0)
    const data = {} as KpiMetric['data']
    for (const p of Object.keys(PERIOD_DAYS) as KpiPeriod[]) {
      const n = PERIOD_DAYS[p]
      const series = all.slice(-n)
      const prev = all.slice(-2 * n, -n).reduce((a, b) => a + b, 0)
      const cur = series.reduce((a, b) => a + b, 0)
      data[p] = { series, delta: prev === 0 ? (cur === 0 ? 0 : null) : ((cur - prev) / prev) * 100 }
    }
    return { key, label, format: 'number', aggregate: 'sum', tone, data }
  }
  return [metric('signups', 'Sign-ups', 'emerald'), metric('changes', 'Activity', 'sky'), metric('flats', 'New flats', 'violet')]
}
