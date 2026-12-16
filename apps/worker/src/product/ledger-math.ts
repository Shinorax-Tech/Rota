export const CURRENCY_EXPONENTS: Record<string, number> = {
  USD: 2,
  EUR: 2,
  GBP: 2,
  INR: 2,
  CAD: 2,
  AUD: 2,
  SGD: 2,
  JPY: 0,
  KRW: 0,
  KWD: 3,
  BHD: 3
}

export function isSupportedCurrency(code: string): boolean {
  return Object.prototype.hasOwnProperty.call(CURRENCY_EXPONENTS, code)
}

/**
 * Exact integer allocation using floor(total * weight / totalWeight), then
 * distributing remaining minor units by descending fractional remainder with
 * deterministic ties broken by ascending immutable participant ID (B5).
 */
export function allocateByWeights(
  totalMinor: number,
  participants: Array<{ participantId: string; weight: number }>
): Map<string, number> {
  if (!Number.isSafeInteger(totalMinor) || totalMinor <= 0) {
    throw new Error('INVALID_TOTAL')
  }
  if (participants.length === 0) {
    throw new Error('NO_PARTICIPANTS')
  }
  const seen = new Set<string>()
  let totalWeight = 0
  for (const item of participants) {
    if (!item.participantId || seen.has(item.participantId)) throw new Error('DUPLICATE_PARTICIPANT')
    if (!Number.isSafeInteger(item.weight) || item.weight < 0) throw new Error('INVALID_WEIGHT')
    seen.add(item.participantId)
    totalWeight += item.weight
  }
  if (totalWeight <= 0) throw new Error('INVALID_WEIGHT_SUM')

  const totalBig = BigInt(totalMinor)
  const weightSumBig = BigInt(totalWeight)
  const rows = participants.map((p) => {
    const num = totalBig * BigInt(p.weight)
    const floorVal = Number(num / weightSumBig)
    const remainder = num % weightSumBig
    return { participantId: p.participantId, floorVal, remainder }
  })

  const allocatedSum = rows.reduce((acc, r) => acc + r.floorVal, 0)
  let remaining = totalMinor - allocatedSum

  const ranked = [...rows].sort((a, b) => {
    if (a.remainder !== b.remainder) return b.remainder > a.remainder ? 1 : -1
    return a.participantId < b.participantId ? -1 : a.participantId > b.participantId ? 1 : 0
  })

  const result = new Map<string, number>()
  for (const r of rows) result.set(r.participantId, r.floorVal)
  for (let i = 0; i < remaining; i++) {
    const winner = ranked[i]
    if (!winner) break
    result.set(winner.participantId, (result.get(winner.participantId) ?? 0) + 1)
  }
  return result
}

export function allocateEqual(totalMinor: number, participantIds: string[]): Map<string, number> {
  return allocateByWeights(
    totalMinor,
    participantIds.map((participantId) => ({ participantId, weight: 1 }))
  )
}

export function allocateFixed(
  totalMinor: number,
  shares: Array<{ participantId: string; shareMinor: number }>
): Map<string, number> {
  if (!Number.isSafeInteger(totalMinor) || totalMinor <= 0 || shares.length === 0) {
    throw new Error('INVALID_FIXED_SPLIT')
  }
  const result = new Map<string, number>()
  let sum = 0
  for (const item of shares) {
    if (!item.participantId || result.has(item.participantId)) throw new Error('DUPLICATE_PARTICIPANT')
    if (!Number.isSafeInteger(item.shareMinor) || item.shareMinor < 0) throw new Error('INVALID_SHARE')
    result.set(item.participantId, item.shareMinor)
    sum += item.shareMinor
  }
  if (sum !== totalMinor) throw new Error('FIXED_SUM_MISMATCH')
  return result
}

/** Percentage basis points (0..10000 summing to 10000 = 100.00%). */
export function allocatePercentage(
  totalMinor: number,
  shares: Array<{ participantId: string; basisPoints: number }>
): Map<string, number> {
  const sumBp = shares.reduce((acc, s) => acc + s.basisPoints, 0)
  if (sumBp !== 10000) throw new Error('PERCENTAGE_SUM_MISMATCH')
  return allocateByWeights(
    totalMinor,
    shares.map((s) => ({ participantId: s.participantId, weight: s.basisPoints }))
  )
}

export interface SettlementEntry {
  currency: string
  fromParticipantId: string
  toParticipantId: string
  amountMinor: number
  state: string
}

export interface ExpenseLedgerRecord {
  currency: string
  totalMinor: number
  payerParticipantId: string
  voidedAt: number | null
  shares: Array<{ participantId: string; shareMinor: number }>
}

export interface Suggestion {
  currency: string
  fromParticipantId: string
  toParticipantId: string
  amountMinor: number
}

/**
 * Compute posted net balances per currency and deterministic settle-up suggestions
 * adjusted for pending settlement reservations (B5–B6).
 */
export function computeBalancesAndSuggestions(
  expenses: ExpenseLedgerRecord[],
  settlements: SettlementEntry[]
): {
  postedBalances: Map<string, Map<string, number>>
  suggestions: Suggestion[]
} {
  const postedBalances = new Map<string, Map<string, number>>()
  const adjustedBalances = new Map<string, Map<string, number>>()

  const addDelta = (store: Map<string, Map<string, number>>, currency: string, participantId: string, delta: number) => {
    let byPart = store.get(currency)
    if (!byPart) {
      byPart = new Map<string, number>()
      store.set(currency, byPart)
    }
    byPart.set(participantId, (byPart.get(participantId) ?? 0) + delta)
  }

  for (const exp of expenses) {
    if (exp.voidedAt !== null) continue
    addDelta(postedBalances, exp.currency, exp.payerParticipantId, exp.totalMinor)
    addDelta(adjustedBalances, exp.currency, exp.payerParticipantId, exp.totalMinor)
    for (const share of exp.shares) {
      addDelta(postedBalances, exp.currency, share.participantId, -share.shareMinor)
      addDelta(adjustedBalances, exp.currency, share.participantId, -share.shareMinor)
    }
  }

  for (const s of settlements) {
    if (s.state === 'confirmed' || s.state === 'reversal_requested' || s.state === 'disputed') {
      addDelta(postedBalances, s.currency, s.fromParticipantId, s.amountMinor)
      addDelta(postedBalances, s.currency, s.toParticipantId, -s.amountMinor)
      addDelta(adjustedBalances, s.currency, s.fromParticipantId, s.amountMinor)
      addDelta(adjustedBalances, s.currency, s.toParticipantId, -s.amountMinor)
    } else if (s.state === 'pending') {
      addDelta(adjustedBalances, s.currency, s.fromParticipantId, s.amountMinor)
      addDelta(adjustedBalances, s.currency, s.toParticipantId, -s.amountMinor)
    }
  }

  const suggestions: Suggestion[] = []
  const currencies = Array.from(adjustedBalances.keys()).sort()
  for (const currency of currencies) {
    const net = adjustedBalances.get(currency)!
    const debtors: Array<{ id: string; amount: number }> = []
    const creditors: Array<{ id: string; amount: number }> = []
    for (const [id, bal] of net.entries()) {
      if (bal < 0) debtors.push({ id, amount: -bal })
      else if (bal > 0) creditors.push({ id, amount: bal })
    }
    const sortDescIdAsc = (a: { id: string; amount: number }, b: { id: string; amount: number }) =>
      a.amount !== b.amount ? b.amount - a.amount : a.id < b.id ? -1 : a.id > b.id ? 1 : 0

    while (debtors.length > 0 && creditors.length > 0) {
      debtors.sort(sortDescIdAsc)
      creditors.sort(sortDescIdAsc)
      const debtor = debtors[0]
      const creditor = creditors[0]
      if (!debtor || !creditor) break
      const transfer = Math.min(debtor.amount, creditor.amount)
      if (transfer <= 0) break
      suggestions.push({
        currency,
        fromParticipantId: debtor.id,
        toParticipantId: creditor.id,
        amountMinor: transfer
      })
      debtor.amount -= transfer
      creditor.amount -= transfer
      if (debtor.amount === 0) debtors.shift()
      if (creditor.amount === 0) creditors.shift()
    }
  }

  return { postedBalances, suggestions }
}
