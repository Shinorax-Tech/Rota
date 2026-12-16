import type { D1LikeDatabase } from './d1-spike.ts'
import { validateUploadPayload } from './files.ts'
import {
  allocateEqual,
  allocateFixed,
  allocatePercentage,
  computeBalancesAndSuggestions,
  isSupportedCurrency,
  type ExpenseLedgerRecord,
  type SettlementEntry
} from './ledger-math.ts'
import { getActiveMemberContext } from './work.ts'

async function ensureParticipantsForHousehold(db: D1LikeDatabase, householdId: string, nowSeconds: number): Promise<void> {
  const { results: activeMembers } = await db
    .prepare('SELECT user_id AS userId FROM household_memberships WHERE household_id = ? AND ended_at IS NULL')
    .bind(householdId)
    .all<{ userId: string }>()
  for (const m of activeMembers) {
    await db
      .prepare(
        `INSERT INTO ledger_participants (id, household_id, user_id, label, created_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (household_id, user_id) DO NOTHING`
      )
      .bind(`part_${crypto.randomUUID()}`, householdId, m.userId, m.userId, nowSeconds)
      .run()
  }
}

async function loadHouseholdLedgerState(db: D1LikeDatabase, householdId: string) {
  const { results: participants } = await db
    .prepare('SELECT id, user_id AS userId, label FROM ledger_participants WHERE household_id = ? ORDER BY created_at, id')
    .bind(householdId)
    .all<{ id: string; userId: string; label: string }>()

  const { results: expenses } = await db
    .prepare(
      `SELECT id, description, currency, total_minor AS totalMinor, split_mode AS splitMode,
              creator_participant_id AS creatorParticipantId, payer_participant_id AS payerParticipantId,
              version, voided_at AS voidedAt, created_at AS createdAt
       FROM expenses WHERE household_id = ? ORDER BY created_at DESC, id DESC LIMIT 200`
    )
    .bind(householdId)
    .all<{
      id: string; description: string; currency: string; totalMinor: number; splitMode: string
      creatorParticipantId: string; payerParticipantId: string; version: number; voidedAt: number | null; createdAt: number
    }>()

  const { results: shareRows } = await db
    .prepare(
      `SELECT es.expense_id AS expenseId, es.version, es.participant_id AS participantId, es.share_minor AS shareMinor
       FROM expense_shares es
       JOIN expenses e ON e.id = es.expense_id AND e.version = es.version
       WHERE es.household_id = ?`
    )
    .bind(householdId)
    .all<{ expenseId: string; version: number; participantId: string; shareMinor: number }>()

  const sharesByExpense = new Map<string, Array<{ participantId: string; shareMinor: number }>>()
  for (const row of shareRows) {
    const list = sharesByExpense.get(row.expenseId) ?? []
    list.push({ participantId: row.participantId, shareMinor: row.shareMinor })
    sharesByExpense.set(row.expenseId, list)
  }

  const { results: settlements } = await db
    .prepare(
      `SELECT id, currency, from_participant_id AS fromParticipantId, to_participant_id AS toParticipantId,
              amount_minor AS amountMinor, state, reported_by_user_id AS reportedByUserId,
              confirmed_by_user_id AS confirmedByUserId, reversal_requested_by AS reversalRequestedBy,
              created_at AS createdAt, resolved_at AS resolvedAt
       FROM settlements WHERE household_id = ? ORDER BY created_at DESC, id DESC LIMIT 200`
    )
    .bind(householdId)
    .all<SettlementEntry & {
      id: string; reportedByUserId: string; confirmedByUserId: string | null
      reversalRequestedBy: string | null; createdAt: number; resolvedAt: number | null
    }>()

  const { results: receipts } = await db
    .prepare(
      `SELECT r.expense_id AS expenseId, r.file_id AS fileId, r.slot, f.content_type AS contentType, f.size_bytes AS sizeBytes
       FROM expense_receipts r
       JOIN file_objects f ON f.id = r.file_id AND f.state = 'active'
       WHERE r.household_id = ? ORDER BY r.slot ASC`
    )
    .bind(householdId)
    .all<{ expenseId: string; fileId: string; slot: number; contentType: string; sizeBytes: number }>()

  const records: ExpenseLedgerRecord[] = expenses.map((e) => ({
    currency: e.currency,
    totalMinor: e.totalMinor,
    payerParticipantId: e.payerParticipantId,
    voidedAt: e.voidedAt,
    shares: sharesByExpense.get(e.id) ?? []
  }))

  const { postedBalances, suggestions } = computeBalancesAndSuggestions(records, settlements)
  return { participants, expenses, sharesByExpense, settlements, receipts, postedBalances, suggestions }
}

/** Return household money summary: balances per currency, suggestions, expenses, and settlements. */
export async function getMoneySummary(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string,
  nowSeconds: number
): Promise<{ status: 'ok'; data: Record<string, unknown> } | { status: 'forbidden' }> {
  const ctx = await getActiveMemberContext(db, actorId, householdId)
  if (!ctx) return { status: 'forbidden' }

  await ensureParticipantsForHousehold(db, householdId, nowSeconds)
  const state = await loadHouseholdLedgerState(db, householdId)
  const mine = state.participants.find((p) => p.userId === actorId)

  const balances: Array<{ currency: string; participantId: string; userId: string; amountMinor: number }> = []
  const partMap = new Map(state.participants.map((p) => [p.id, p]))
  for (const [currency, byPart] of state.postedBalances.entries()) {
    for (const [participantId, amountMinor] of byPart.entries()) {
      const p = partMap.get(participantId)
      balances.push({ currency, participantId, userId: p?.userId ?? participantId, amountMinor })
    }
  }

  return {
    status: 'ok',
    data: {
      myParticipantId: mine?.id ?? '',
      participants: state.participants,
      balances,
      suggestions: state.suggestions,
      expenses: state.expenses.map((e) => ({
        ...e,
        shares: state.sharesByExpense.get(e.id) ?? [],
        receipts: state.receipts.filter((r) => r.expenseId === e.id)
      })),
      settlements: state.settlements
    }
  }
}

function computeSplitMap(
  splitMode: string,
  totalMinor: number,
  participants: Array<{ participantId: string; shareMinor?: number; basisPoints?: number }>
): Map<string, number> | null {
  try {
    if (splitMode === 'equal') {
      return allocateEqual(totalMinor, participants.map((p) => p.participantId))
    }
    if (splitMode === 'fixed') {
      return allocateFixed(
        totalMinor,
        participants.map((p) => ({ participantId: p.participantId, shareMinor: Number(p.shareMinor ?? -1) }))
      )
    }
    if (splitMode === 'percentage') {
      return allocatePercentage(
        totalMinor,
        participants.map((p) => ({ participantId: p.participantId, basisPoints: Number(p.basisPoints ?? -1) }))
      )
    }
    return null
  } catch {
    return null
  }
}

/** Record a new multi-currency expense with exact integer shares (B5). */
export async function createExpense(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string,
  input: Record<string, unknown>,
  nowSeconds: number
): Promise<{ status: 'ok'; expenseId: string } | { status: 'invalid' | 'forbidden' }> {
  const ctx = await getActiveMemberContext(db, actorId, householdId)
  if (!ctx) return { status: 'forbidden' }

  const description = typeof input.description === 'string' ? input.description.trim() : ''
  const currency = typeof input.currency === 'string' ? input.currency.trim().toUpperCase() : ''
  const totalMinor = typeof input.totalMinor === 'number' ? input.totalMinor : 0
  const splitMode = typeof input.splitMode === 'string' ? input.splitMode : ''
  const payerUserId = typeof input.payerUserId === 'string' ? input.payerUserId : ''
  const rawShares = Array.isArray(input.shares) ? input.shares : []

  if (!description || description.length > 160 || !isSupportedCurrency(currency) ||
      !Number.isSafeInteger(totalMinor) || totalMinor <= 0 ||
      !['equal', 'fixed', 'percentage'].includes(splitMode) || rawShares.length === 0) {
    return { status: 'invalid' }
  }

  await ensureParticipantsForHousehold(db, householdId, nowSeconds)
  const { results: activeParts } = await db
    .prepare(
      `SELECT lp.id AS participantId, lp.user_id AS userId
       FROM ledger_participants lp
       JOIN household_memberships m ON m.household_id = lp.household_id AND m.user_id = lp.user_id AND m.ended_at IS NULL
       WHERE lp.household_id = ?`
    )
    .bind(householdId)
    .all<{ participantId: string; userId: string }>()
  const byUser = new Map(activeParts.map((p) => [p.userId, p.participantId]))
  const creatorPartId = byUser.get(actorId)
  const payerPartId = byUser.get(payerUserId)
  if (!creatorPartId || !payerPartId) return { status: 'invalid' }

  const mappedShares: Array<{ participantId: string; shareMinor?: number; basisPoints?: number }> = []
  for (const item of rawShares) {
    if (!item || typeof item !== 'object') return { status: 'invalid' }
    const obj = item as Record<string, unknown>
    const partId = typeof obj.userId === 'string' ? byUser.get(obj.userId) : undefined
    if (!partId) return { status: 'invalid' }
    mappedShares.push({
      participantId: partId,
      shareMinor: typeof obj.shareMinor === 'number' ? obj.shareMinor : undefined,
      basisPoints: typeof obj.basisPoints === 'number' ? obj.basisPoints : undefined
    })
  }

  const allocated = computeSplitMap(splitMode, totalMinor, mappedShares)
  if (!allocated) return { status: 'invalid' }

  const expenseId = `exp_${crypto.randomUUID()}`
  const statements = [
    db
      .prepare(
        `INSERT INTO expenses (id, household_id, description, currency, total_minor, split_mode, creator_participant_id, payer_participant_id, version, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
      )
      .bind(expenseId, householdId, description, currency, totalMinor, splitMode, creatorPartId, payerPartId, nowSeconds),
    db
      .prepare(
        `INSERT INTO expense_revisions (id, household_id, expense_id, version, actor_user_id, reason, currency, total_minor, payer_participant_id, created_at)
         VALUES (?, ?, ?, 1, ?, 'created', ?, ?, ?, ?)`
      )
      .bind(`rev_${crypto.randomUUID()}`, householdId, expenseId, actorId, currency, totalMinor, payerPartId, nowSeconds),
    db
      .prepare(
        `INSERT INTO activity_events (id, household_id, event_type, actor_user_id, summary, source_id, created_at)
         VALUES (?, ?, 'money.expense', ?, ?, ?, ?) ON CONFLICT DO NOTHING`
      )
      .bind(`evt_${crypto.randomUUID()}`, householdId, actorId, `Added expense: ${description}`, expenseId, nowSeconds)
  ]

  for (const [participantId, shareMinor] of allocated.entries()) {
    const bp = mappedShares.find((m) => m.participantId === participantId)?.basisPoints ?? 0
    statements.push(
      db
        .prepare(
          `INSERT INTO expense_shares (expense_id, household_id, version, participant_id, share_minor, weight_bp)
           VALUES (?, ?, 1, ?, ?, ?)`
        )
        .bind(expenseId, householdId, participantId, shareMinor, bp)
    )
  }

  await db.batch(statements)
  return { status: 'ok', expenseId }
}

/** Correct or void an expense (active creator or current payer only, no admin override). */
export async function correctOrVoidExpense(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string,
  input: Record<string, unknown>,
  nowSeconds: number
): Promise<'ok' | 'conflict' | 'unavailable'> {
  const ctx = await getActiveMemberContext(db, actorId, householdId)
  if (!ctx) return 'unavailable'
  const expenseId = typeof input.expenseId === 'string' ? input.expenseId : ''
  const expectedVersion = typeof input.expectedVersion === 'number' ? input.expectedVersion : 0
  const reason = typeof input.reason === 'string' ? input.reason.trim() : ''
  const isVoid = Boolean(input.voidExpense ?? input.void)
  if (!expenseId || !Number.isInteger(expectedVersion) || expectedVersion < 1 || !reason || reason.length > 200) {
    return 'unavailable'
  }

  const expense = await db
    .prepare(
      `SELECT e.*, lp.id AS actorPartId
       FROM expenses e
       JOIN ledger_participants lp ON lp.household_id = e.household_id AND lp.user_id = ?
       WHERE e.id = ? AND e.household_id = ? AND e.voided_at IS NULL`
    )
    .bind(actorId, expenseId, householdId)
    .first<Record<string, unknown>>()
  if (!expense) return 'unavailable'
  if (expense.actorPartId !== expense.creator_participant_id && expense.actorPartId !== expense.payer_participant_id) {
    return 'unavailable'
  }
  if (expense.version !== expectedVersion) return 'conflict'

  const nextVersion = expectedVersion + 1
  if (isVoid) {
    await db.batch([
      db
        .prepare('UPDATE expenses SET voided_at = ?, version = ? WHERE id = ? AND household_id = ? AND version = ?')
        .bind(nowSeconds, nextVersion, expenseId, householdId, expectedVersion),
      db
        .prepare(
          `INSERT INTO expense_revisions (id, household_id, expense_id, version, actor_user_id, reason, currency, total_minor, payer_participant_id, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(`rev_${crypto.randomUUID()}`, householdId, expenseId, nextVersion, actorId, reason, expense.currency, expense.total_minor, expense.payer_participant_id, nowSeconds)
    ])
    return 'ok'
  }

  const description = typeof input.description === 'string' && input.description.trim() ? input.description.trim() : String(expense.description)
  const totalMinor = typeof input.totalMinor === 'number' && Number.isSafeInteger(input.totalMinor) && input.totalMinor > 0
    ? input.totalMinor
    : Number(expense.total_minor)

  const { results: currentShares } = await db
    .prepare('SELECT participant_id AS participantId FROM expense_shares WHERE expense_id = ? AND version = ?')
    .bind(expenseId, expectedVersion)
    .all<{ participantId: string }>()
  const splitMap = allocateEqual(totalMinor, currentShares.map((s) => s.participantId))

  const statements = [
    db
      .prepare('UPDATE expenses SET description = ?, total_minor = ?, version = ? WHERE id = ? AND household_id = ? AND version = ?')
      .bind(description, totalMinor, nextVersion, expenseId, householdId, expectedVersion),
    db
      .prepare(
        `INSERT INTO expense_revisions (id, household_id, expense_id, version, actor_user_id, reason, currency, total_minor, payer_participant_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(`rev_${crypto.randomUUID()}`, householdId, expenseId, nextVersion, actorId, reason, expense.currency, totalMinor, expense.payer_participant_id, nowSeconds)
  ]
  for (const [participantId, shareMinor] of splitMap.entries()) {
    statements.push(
      db
        .prepare(
          `INSERT INTO expense_shares (expense_id, household_id, version, participant_id, share_minor, weight_bp)
           VALUES (?, ?, ?, ?, ?, 0)`
        )
        .bind(expenseId, householdId, nextVersion, participantId, shareMinor)
    )
  }
  await db.batch(statements)
  return 'ok'
}

/** Upload and attach a validated private receipt (max 5 per expense, 10 MiB each). */
export async function attachExpenseReceipt(
  db: D1LikeDatabase,
  bucket: R2Bucket | undefined,
  actorId: string,
  householdId: string,
  expenseId: string,
  contentType: string,
  bytesBase64: string,
  nowSeconds: number
): Promise<{ status: 'ok'; fileId: string; slot: number } | { status: 'invalid' | 'limit' | 'forbidden' }> {
  const ctx = await getActiveMemberContext(db, actorId, householdId)
  if (!ctx || !bucket) return { status: 'forbidden' }
  const expense = await db
    .prepare('SELECT 1 AS hit FROM expenses WHERE id = ? AND household_id = ? AND voided_at IS NULL')
    .bind(expenseId, householdId)
    .first()
  if (!expense) return { status: 'invalid' }

  const { results: existingSlots } = await db
    .prepare('SELECT slot FROM expense_receipts WHERE expense_id = ? AND household_id = ? ORDER BY slot')
    .bind(expenseId, householdId)
    .all<{ slot: number }>()
  if (existingSlots.length >= 5) return { status: 'limit' }
  const used = new Set(existingSlots.map((s) => s.slot))
  const slot = [1, 2, 3, 4, 5].find((n) => !used.has(n))
  if (!slot) return { status: 'limit' }

  let bytes: Uint8Array
  try {
    const binary = atob(bytesBase64)
    bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  } catch {
    return { status: 'invalid' }
  }

  const check = await validateUploadPayload(bytes.buffer as ArrayBuffer, contentType)
  if (!check.valid) return { status: 'invalid' }

  const normalizedType = contentType.split(';')[0]?.trim().toLowerCase() ?? contentType
  const fileId = `file_${crypto.randomUUID()}`
  const opaqueKey = `receipts/${householdId}/${expenseId}/${fileId}`
  await bucket.put(opaqueKey, bytes, { httpMetadata: { contentType: normalizedType } })

  await db.batch([
    db
      .prepare(
        `INSERT INTO file_objects (id, scope_type, scope_id, opaque_key, content_type, size_bytes, sha256_hex, state, created_by, created_at)
         VALUES (?, 'household', ?, ?, ?, ?, ?, 'active', ?, ?)`
      )
      .bind(fileId, householdId, opaqueKey, normalizedType, check.sizeBytes, check.sha256Hex, actorId, nowSeconds),
    db
      .prepare('INSERT INTO expense_receipts (id, household_id, expense_id, file_id, slot, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(`rcpt_${crypto.randomUUID()}`, householdId, expenseId, fileId, slot, nowSeconds)
  ])
  return { status: 'ok', fileId, slot }
}

/** Read private receipt bytes for an active member of the household only. */
export async function readExpenseReceipt(
  db: D1LikeDatabase,
  bucket: R2Bucket | undefined,
  actorId: string,
  householdId: string,
  fileId: string
): Promise<{ status: 'ok'; contentType: string; bytesBase64: string } | { status: 'unavailable' }> {
  const ctx = await getActiveMemberContext(db, actorId, householdId)
  if (!ctx || !bucket) return { status: 'unavailable' }
  const row = await db
    .prepare(
      `SELECT f.opaque_key AS opaqueKey, f.content_type AS contentType
       FROM file_objects f
       JOIN expense_receipts r ON r.file_id = f.id AND r.household_id = f.scope_id
       WHERE f.id = ? AND f.scope_type = 'household' AND f.scope_id = ? AND f.state = 'active'`
    )
    .bind(fileId, householdId)
    .first<{ opaqueKey: string; contentType: string }>()
  if (!row) return { status: 'unavailable' }
  const obj = await bucket.get(row.opaqueKey)
  if (!obj) return { status: 'unavailable' }
  const buf = new Uint8Array(await obj.arrayBuffer())
  let binary = ''
  for (const byte of buf) binary += String.fromCharCode(byte)
  return { status: 'ok', contentType: row.contentType, bytesBase64: btoa(binary) }
}

/** Report an external settlement payment (debtor only). */
export async function reportSettlement(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string,
  input: { currency: string; toParticipantId: string; amountMinor: number },
  nowSeconds: number,
  allowFormerMember = false
): Promise<{ status: 'reported'; settlementId: string } | { status: 'unavailable' }> {
  if (!allowFormerMember) {
    const ctx = await getActiveMemberContext(db, actorId, householdId)
    if (!ctx) return { status: 'unavailable' }
  }
  if (!isSupportedCurrency(input.currency) || !Number.isSafeInteger(input.amountMinor) || input.amountMinor <= 0) {
    return { status: 'unavailable' }
  }
  const actorPart = await db
    .prepare('SELECT id FROM ledger_participants WHERE household_id = ? AND user_id = ?')
    .bind(householdId, actorId)
    .first<{ id: string }>()
  if (!actorPart || actorPart.id === input.toParticipantId) return { status: 'unavailable' }

  const state = await loadHouseholdLedgerState(db, householdId)
  const matchingSuggestion = state.suggestions.find(
    (s) => s.currency === input.currency &&
      s.fromParticipantId === actorPart.id &&
      s.toParticipantId === input.toParticipantId &&
      s.amountMinor === input.amountMinor
  )
  if (!matchingSuggestion) return { status: 'unavailable' }

  const settlementId = `stl_${crypto.randomUUID()}`
  await db
    .prepare(
      `INSERT INTO settlements (id, household_id, currency, from_participant_id, to_participant_id, amount_minor, state, reported_by_user_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?)`
    )
    .bind(settlementId, householdId, input.currency, actorPart.id, input.toParticipantId, input.amountMinor, actorId, nowSeconds)
    .run()
  return { status: 'reported', settlementId }
}

/** Withdraw, confirm, reject, request reversal, or agree to reversal on a settlement (B6). */
export async function transitionSettlement(
  db: D1LikeDatabase,
  actorId: string,
  householdId: string,
  settlementId: string,
  action: 'withdraw' | 'confirm' | 'reject' | 'request_reversal' | 'agree_reversal',
  nowSeconds: number,
  allowFormerMember = false
): Promise<'ok' | 'unavailable'> {
  if (!allowFormerMember) {
    const ctx = await getActiveMemberContext(db, actorId, householdId)
    if (!ctx) return 'unavailable'
  }
  const actorPart = await db
    .prepare('SELECT id FROM ledger_participants WHERE household_id = ? AND user_id = ?')
    .bind(householdId, actorId)
    .first<{ id: string }>()
  if (!actorPart) return 'unavailable'

  const s = await db
    .prepare('SELECT * FROM settlements WHERE id = ? AND household_id = ?')
    .bind(settlementId, householdId)
    .first<Record<string, unknown>>()
  if (!s) return 'unavailable'

  if (action === 'withdraw') {
    if (s.state !== 'pending' || s.from_participant_id !== actorPart.id) return 'unavailable'
    const res = await db
      .prepare("UPDATE settlements SET state = 'withdrawn', resolved_at = ? WHERE id = ? AND state = 'pending'")
      .bind(nowSeconds, settlementId)
      .run()
    return (res.meta.changes ?? 0) > 0 ? 'ok' : 'unavailable'
  }

  if (action === 'confirm' || action === 'reject') {
    // Only the creditor (and never the debtor/reporter) may confirm or reject.
    if (s.state !== 'pending' || s.to_participant_id !== actorPart.id || s.reported_by_user_id === actorId) {
      return 'unavailable'
    }
    const nextState = action === 'confirm' ? 'confirmed' : 'rejected'
    const res = await db
      .prepare("UPDATE settlements SET state = ?, confirmed_by_user_id = ?, resolved_at = ? WHERE id = ? AND state = 'pending'")
      .bind(nextState, actorId, nowSeconds, settlementId)
      .run()
    return (res.meta.changes ?? 0) > 0 ? 'ok' : 'unavailable'
  }

  if (action === 'request_reversal') {
    if (s.state !== 'confirmed' || (s.from_participant_id !== actorPart.id && s.to_participant_id !== actorPart.id)) {
      return 'unavailable'
    }
    const res = await db
      .prepare("UPDATE settlements SET state = 'reversal_requested', reversal_requested_by = ? WHERE id = ? AND state = 'confirmed'")
      .bind(actorId, settlementId)
      .run()
    return (res.meta.changes ?? 0) > 0 ? 'ok' : 'unavailable'
  }

  if (action === 'agree_reversal') {
    if (
      s.state !== 'reversal_requested' ||
      (s.from_participant_id !== actorPart.id && s.to_participant_id !== actorPart.id) ||
      s.reversal_requested_by === actorId
    ) {
      return 'unavailable'
    }
    const res = await db
      .prepare("UPDATE settlements SET state = 'reversed', resolved_at = ? WHERE id = ? AND state = 'reversal_requested'")
      .bind(nowSeconds, settlementId)
      .run()
    return (res.meta.changes ?? 0) > 0 ? 'ok' : 'unavailable'
  }

  return 'unavailable'
}

/**
 * Personal outstanding payment cases for former members or closed households (B6).
 * Exposes only counterparty label, currency, amount, case ref, state, and allowed actions.
 */
export async function listPersonalPaymentCases(db: D1LikeDatabase, actorId: string): Promise<Array<Record<string, unknown>>> {
  const { results: memberships } = await db
    .prepare(
      `SELECT lp.id AS participantId, lp.household_id AS householdId
       FROM ledger_participants lp
       JOIN app_users u ON u.id = lp.user_id AND u.state = 'active'
       WHERE lp.user_id = ?
         AND NOT EXISTS (
           SELECT 1 FROM household_memberships m JOIN households h ON h.id = m.household_id
           WHERE m.household_id = lp.household_id AND m.user_id = lp.user_id AND m.ended_at IS NULL AND h.state = 'active'
         )`
    )
    .bind(actorId)
    .all<{ participantId: string; householdId: string }>()

  const cases: Array<Record<string, unknown>> = []
  for (const m of memberships) {
    const state = await loadHouseholdLedgerState(db, m.householdId)
    const labelByPart = new Map(state.participants.map((p) => [p.id, p.label]))
    for (const s of state.settlements) {
      if (s.state !== 'pending') continue
      if (s.fromParticipantId === m.participantId) {
        cases.push({
          caseRef: s.id,
          householdId: m.householdId,
          settlementId: s.id,
          counterpartyLabel: labelByPart.get(s.toParticipantId) ?? s.toParticipantId,
          counterpartyParticipantId: s.toParticipantId,
          currency: s.currency,
          amountMinor: s.amountMinor,
          direction: 'owe',
          state: 'pending',
          allowedActions: ['withdraw']
        })
      } else if (s.toParticipantId === m.participantId) {
        cases.push({
          caseRef: s.id,
          householdId: m.householdId,
          settlementId: s.id,
          counterpartyLabel: labelByPart.get(s.fromParticipantId) ?? s.fromParticipantId,
          counterpartyParticipantId: s.fromParticipantId,
          currency: s.currency,
          amountMinor: s.amountMinor,
          direction: 'owed',
          state: 'pending',
          allowedActions: ['confirm', 'reject']
        })
      }
    }
    for (const sug of state.suggestions) {
      if (sug.fromParticipantId === m.participantId) {
        cases.push({
          caseRef: `sug:${m.householdId}:${sug.currency}:${sug.toParticipantId}`,
          householdId: m.householdId,
          settlementId: '',
          counterpartyLabel: labelByPart.get(sug.toParticipantId) ?? sug.toParticipantId,
          counterpartyParticipantId: sug.toParticipantId,
          currency: sug.currency,
          amountMinor: sug.amountMinor,
          direction: 'owe',
          state: 'suggested',
          allowedActions: ['report']
        })
      } else if (sug.toParticipantId === m.participantId) {
        cases.push({
          caseRef: `sug:${m.householdId}:${sug.currency}:${sug.fromParticipantId}`,
          householdId: m.householdId,
          settlementId: '',
          counterpartyLabel: labelByPart.get(sug.fromParticipantId) ?? sug.fromParticipantId,
          counterpartyParticipantId: sug.fromParticipantId,
          currency: sug.currency,
          amountMinor: sug.amountMinor,
          direction: 'owed',
          state: 'suggested',
          allowedActions: []
        })
      }
    }
  }
  return cases
}
