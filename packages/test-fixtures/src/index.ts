export interface FixturePrincipal {
  readonly id: string
  readonly subject: string
  readonly displayName: string
  readonly roleInAlpha: 'owner' | 'admin' | 'member' | 'applicant' | 'former' | 'blocked' | 'none'
  readonly ownsFlat?: string
  readonly state: 'active' | 'deleted'
  readonly operatorScope?: string
  readonly mfaAgeSeconds?: number | null
}

export const FIXTURE_FLATS = {
  ALPHA: { id: 'flat_alpha', name: 'Alpha', zone: 'Asia/Kolkata' },
  BETA: { id: 'flat_beta', name: 'Beta', zone: 'Europe/Berlin' },
  UTC_FLAT: { id: 'flat_utc', name: 'Gamma', zone: 'UTC' }
} as const

export const FIXTURE_PRINCIPALS: Record<string, FixturePrincipal> = {
  A: { id: 'usr_A', subject: 'sub_A', displayName: 'Asha (Synthetic)', roleInAlpha: 'owner', ownsFlat: FIXTURE_FLATS.ALPHA.id, state: 'active' },
  B: { id: 'usr_B', subject: 'sub_B', displayName: 'Bala (Synthetic)', roleInAlpha: 'admin', state: 'active' },
  C: { id: 'usr_C', subject: 'sub_C', displayName: 'Chandra (Synthetic)', roleInAlpha: 'member', ownsFlat: FIXTURE_FLATS.BETA.id, state: 'active' },
  D: { id: 'usr_D', subject: 'sub_D', displayName: 'Dev (Synthetic)', roleInAlpha: 'member', state: 'active' },
  E: { id: 'usr_E', subject: 'sub_E', displayName: 'Esha (Synthetic)', roleInAlpha: 'applicant', state: 'active' },
  F: { id: 'usr_F', subject: 'sub_F', displayName: 'Farid (Synthetic)', roleInAlpha: 'none', state: 'active' },
  FORMER: { id: 'usr_former', subject: 'sub_former', displayName: 'Former (Synthetic)', roleInAlpha: 'former', state: 'active' },
  BLOCKED: { id: 'usr_blocked', subject: 'sub_blocked', displayName: 'Blocked (Synthetic)', roleInAlpha: 'blocked', state: 'active' },
  DELETED: { id: 'usr_deleted', subject: 'sub_deleted', displayName: 'Deleted (Synthetic)', roleInAlpha: 'none', state: 'deleted' },
  OP_VALID: { id: 'usr_op_valid', subject: 'sub_op_valid', displayName: 'Operator Valid', roleInAlpha: 'none', state: 'active', operatorScope: 'ops:read', mfaAgeSeconds: 30 },
  OP_EXPIRED_MFA: { id: 'usr_op_expired', subject: 'sub_op_expired', displayName: 'Operator Expired MFA', roleInAlpha: 'none', state: 'active', operatorScope: 'ops:read', mfaAgeSeconds: 900 },
  OP_NO_MFA: { id: 'usr_op_nomfa', subject: 'sub_op_nomfa', displayName: 'Operator Missing MFA', roleInAlpha: 'none', state: 'active', operatorScope: 'ops:read', mfaAgeSeconds: null },
  OP_WRONG_SCOPE: { id: 'usr_op_scope', subject: 'sub_op_scope', displayName: 'Operator Wrong Scope', roleInAlpha: 'none', state: 'active', operatorScope: 'feedback:read', mfaAgeSeconds: 30 }
}

export const FIXTURE_TIME_BOUNDARIES = {
  utcMondayMidnightIso: '2026-12-14T00:00:00Z',
  kolkataLocalIso: '2026-12-14T00:00:00+05:30',
  berlinGapLocal: '2026-03-29T02:30:00',
  berlinFoldLocal: '2026-10-25T02:30:00',
  ordinaryFebEnd: '2026-02-28',
  leapFebEnd: '2024-02-29',
  month31Then30: ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30']
} as const

export const FIXTURE_CURRENCIES = {
  XJP: { code: 'XJP', decimals: 0, minorUnitName: 'unit' },
  XEU: { code: 'XEU', decimals: 2, minorUnitName: 'cent' },
  XKW: { code: 'XKW', decimals: 3, minorUnitName: 'fil' }
} as const

export class TrustedClock {
  private epochSeconds: number

  constructor(initialEpochSeconds = 1_765_800_000) {
    this.epochSeconds = initialEpochSeconds
  }

  nowSeconds(): number {
    return this.epochSeconds
  }

  nowMs(): number {
    return this.epochSeconds * 1000
  }

  nowIso(): string {
    return new Date(this.nowMs()).toISOString()
  }

  advanceSeconds(deltaSeconds: number): number {
    this.epochSeconds += deltaSeconds
    return this.epochSeconds
  }

  setEpochSeconds(epochSeconds: number): void {
    this.epochSeconds = epochSeconds
  }
}

export async function runConcurrent<T>(tasks: Array<() => Promise<T>>): Promise<T[]> {
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  const armed = tasks.map(async (fn) => {
    await gate
    return fn()
  })
  await Promise.resolve()
  release()
  return Promise.all(armed)
}

export interface FaultConfig {
  dropReply?: boolean
  timeout?: boolean
  crashAfterCommit?: boolean
}

export function createFaultInjector(initial: FaultConfig = {}) {
  const state: FaultConfig = { ...initial }
  return {
    set(next: Partial<FaultConfig>) {
      Object.assign(state, next)
    },
    async wrapCommit<T>(commitFn: () => Promise<T>): Promise<T> {
      if (state.timeout) {
        throw new Error('FAULT_TIMEOUT_BEFORE_COMMIT')
      }
      const result = await commitFn()
      if (state.crashAfterCommit) {
        throw new Error('FAULT_CRASH_AFTER_COMMIT')
      }
      if (state.dropReply) {
        throw new Error('FAULT_DROPPED_REPLY')
      }
      return result
    }
  }
}
