import {
  getNotificationPreferences,
  getProfile,
  listMyCases,
  listPresence,
  recordClientError,
  registerDevice,
  requestAccountDeletion,
  saveNotificationPreferences,
  setPresence,
  submitCase,
  updateProfile
} from './account-ops.ts'
import type { D1LikeDatabase } from './d1-spike.ts'
import {
  attachExpenseReceipt,
  correctOrVoidExpense,
  createExpense,
  getMoneySummary,
  listPersonalPaymentCases,
  readExpenseReceipt,
  reportSettlement,
  transitionSettlement
} from './ledger.ts'
import {
  addShoppingItem,
  buyShoppingItem,
  clearPurchasedShopping,
  deleteFlatInfo,
  getTogetherFeed,
  listFlatInfo,
  listShoppingItems,
  revealWifiSecret,
  saveFlatInfo,
  toggleReaction
} from './together.ts'
import {
  archiveChore,
  claimJob,
  completeJob,
  createChore,
  createTask,
  endMyBreak,
  getCalendarView,
  getWeekView,
  listChores,
  reopenJob,
  requestSwap,
  resolveSwap,
  setMyBreak,
  updateChore,
  updateOrCancelTask
} from './work.ts'

export const P3_P7_GET_PATHS = new Set([
  '/api/v1/me/payment-cases',
  '/api/v1/me/profile',
  '/api/v1/me/cases',
  '/api/v1/admin/cases'
])

export const P3_P7_POST_PATHS = new Set([
  '/api/v1/work/week',
  '/api/v1/work/calendar',
  '/api/v1/chores/list',
  '/api/v1/chores/create',
  '/api/v1/chores/update',
  '/api/v1/chores/archive',
  '/api/v1/tasks/create',
  '/api/v1/tasks/update',
  '/api/v1/jobs/complete',
  '/api/v1/jobs/reopen',
  '/api/v1/jobs/claim',
  '/api/v1/swaps/request',
  '/api/v1/swaps/resolve',
  '/api/v1/breaks/set',
  '/api/v1/breaks/end',
  '/api/v1/together/feed',
  '/api/v1/together/reactions/toggle',
  '/api/v1/shopping/list',
  '/api/v1/shopping/add',
  '/api/v1/shopping/buy',
  '/api/v1/shopping/clear',
  '/api/v1/info/list',
  '/api/v1/info/save',
  '/api/v1/info/delete',
  '/api/v1/info/reveal',
  '/api/v1/money/summary',
  '/api/v1/money/expenses/create',
  '/api/v1/money/expenses/update',
  '/api/v1/money/receipts/upload',
  '/api/v1/money/receipts/read',
  '/api/v1/money/settlements/report',
  '/api/v1/money/settlements/resolve',
  '/api/v1/me/payment-cases/act',
  '/api/v1/presence/list',
  '/api/v1/presence/set',
  '/api/v1/notifications/preferences/get',
  '/api/v1/notifications/preferences/save',
  '/api/v1/me/devices/register',
  '/api/v1/me/profile',
  '/api/v1/me/deletion-request',
  '/api/v1/me/cases/submit',
  '/api/v1/errors/report',
  '/api/v1/admin/cases/resolve'
])

function err(status: number, code: string, message: string, headers: Record<string, string>): Response {
  return Response.json({ error: { code, message, requestId: crypto.randomUUID() } }, { status, headers })
}

export async function handleP3P7Get(
  pathname: string,
  db: D1LikeDatabase,
  userId: string,
  headers: Record<string, string>
): Promise<Response> {
  if (pathname === '/api/v1/me/payment-cases') {
    return Response.json({ cases: await listPersonalPaymentCases(db, userId) }, { headers })
  }
  if (pathname === '/api/v1/me/profile') {
    return Response.json(await getProfile(db, userId), { headers })
  }
  if (pathname === '/api/v1/me/cases') {
    return Response.json({ cases: await listMyCases(db, userId) }, { headers })
  }
  return err(404, 'NOT_FOUND', 'Route not found.', headers)
}

export async function handleP3P7Post(
  pathname: string,
  deps: { db: D1LikeDatabase; files?: R2Bucket; notifyRoom: (householdId: string, eventType: string) => Promise<void> },
  userId: string,
  body: Record<string, unknown>,
  nowSeconds: number,
  headers: Record<string, string>
): Promise<Response> {
  const { db, files, notifyRoom } = deps

  // Personal / account routes (no householdId required)
  if (pathname === '/api/v1/me/devices/register') {
    const status = await registerDevice(
      db,
      userId,
      {
        deviceId: String(body.deviceId ?? ''),
        platform: String(body.platform ?? 'other'),
        pushToken: String(body.pushToken ?? ''),
        activeHouseholdId: typeof body.activeHouseholdId === 'string' ? body.activeHouseholdId : undefined
      },
      nowSeconds
    )
    return status === 'ok' ? Response.json({ status }, { headers }) : err(400, 'INVALID_REQUEST', 'Invalid device.', headers)
  }
  if (pathname === '/api/v1/me/profile') {
    const status = await updateProfile(db, userId, String(body.displayName ?? ''), nowSeconds)
    return status === 'ok' ? Response.json({ status }, { headers }) : err(400, 'INVALID_REQUEST', 'Invalid display name.', headers)
  }
  if (pathname === '/api/v1/me/deletion-request') {
    const result = await requestAccountDeletion(db, userId, nowSeconds)
    if (result.status === 'blocked') {
      return Response.json({ status: 'blocked', blockingHouseholds: result.blockingHouseholds }, { headers })
    }
    return Response.json({ status: 'deleting', blockingHouseholds: [] }, { headers })
  }
  if (pathname === '/api/v1/me/cases/submit') {
    const res = await submitCase(
      db,
      userId,
      {
        kind: String(body.kind ?? ''),
        summary: String(body.summary ?? ''),
        householdId: typeof body.householdId === 'string' ? body.householdId : undefined,
        evidenceRef: typeof body.evidenceRef === 'string' ? body.evidenceRef : undefined
      },
      nowSeconds
    )
    return res.status === 'ok' ? Response.json(res, { headers }) : err(400, 'INVALID_REQUEST', 'Invalid case details.', headers)
  }
  if (pathname === '/api/v1/errors/report') {
    const res = await recordClientError(
      db,
      userId,
      {
        screen: String(body.screen ?? ''),
        appVersion: String(body.appVersion ?? ''),
        deviceClass: String(body.deviceClass ?? ''),
        message: String(body.message ?? ''),
        householdId: typeof body.householdId === 'string' ? body.householdId : undefined
      },
      nowSeconds
    )
    return Response.json(res, { headers })
  }
  if (pathname === '/api/v1/me/payment-cases/act') {
    const householdId = String(body.householdId ?? '')
    const action = String(body.action ?? '')
    if (!householdId) return err(400, 'INVALID_REQUEST', 'Household ID required.', headers)
    if (action === 'report') {
      const res = await reportSettlement(
        db,
        userId,
        householdId,
        {
          currency: String(body.currency ?? ''),
          toParticipantId: String(body.counterpartyParticipantId ?? ''),
          amountMinor: Number(body.amountMinor ?? 0)
        },
        nowSeconds,
        true
      )
      return res.status === 'reported' ? Response.json(res, { headers }) : err(409, 'UNAVAILABLE', 'Cannot report payment.', headers)
    }
    if (action === 'withdraw' || action === 'confirm' || action === 'reject') {
      const status = await transitionSettlement(db, userId, householdId, String(body.settlementId ?? ''), action, nowSeconds, true)
      return status === 'ok' ? Response.json({ status }, { headers }) : err(409, 'UNAVAILABLE', 'Action unavailable.', headers)
    }
    return err(400, 'INVALID_REQUEST', 'Unsupported payment case action.', headers)
  }

  // Household-scoped routes
  if (typeof body.householdId !== 'string' || !body.householdId) {
    return err(400, 'INVALID_REQUEST', 'Household ID is required.', headers)
  }
  const householdId = body.householdId

  if (pathname === '/api/v1/work/week') {
    const res = await getWeekView(db, userId, householdId, typeof body.weekStart === 'string' ? body.weekStart : undefined, nowSeconds)
    return res.status === 'ok' ? Response.json(res.data, { headers }) : err(403, 'FORBIDDEN', 'Household access unavailable.', headers)
  }
  if (pathname === '/api/v1/work/calendar') {
    const res = await getCalendarView(db, userId, householdId, typeof body.month === 'string' ? body.month : undefined, nowSeconds)
    return res.status === 'ok' ? Response.json(res.data, { headers }) : err(403, 'FORBIDDEN', 'Household access unavailable.', headers)
  }
  if (pathname === '/api/v1/chores/list') {
    const res = await listChores(db, userId, householdId)
    return res.status === 'ok' ? Response.json({ chores: res.chores, breaks: res.breaks }, { headers }) : err(403, 'FORBIDDEN', 'Household access unavailable.', headers)
  }
  if (pathname === '/api/v1/chores/create') {
    const res = await createChore(db, userId, householdId, body, nowSeconds)
    if (res.status === 'forbidden') return err(403, 'FORBIDDEN', 'Household access unavailable.', headers)
    if (res.status === 'limit') return err(409, 'LIMIT_REACHED', 'Maximum active chores reached.', headers)
    if (res.status !== 'ok') return err(400, 'INVALID_REQUEST', 'Invalid chore schedule.', headers)
    await notifyRoom(householdId, 'chore.created')
    return Response.json({ status: 'ok', choreId: res.choreId }, { headers })
  }
  if (pathname === '/api/v1/chores/update') {
    const res = await updateChore(db, userId, householdId, body, nowSeconds)
    if (res.status === 'forbidden') return err(403, 'FORBIDDEN', 'Household access unavailable.', headers)
    if (res.status === 'conflict') return err(409, 'VERSION_CONFLICT', 'Chore changed elsewhere.', headers)
    if (res.status !== 'ok') return err(400, 'INVALID_REQUEST', 'Invalid chore update.', headers)
    await notifyRoom(householdId, 'chore.updated')
    return Response.json({ status: 'ok' }, { headers })
  }
  if (pathname === '/api/v1/chores/archive') {
    const status = await archiveChore(db, userId, householdId, String(body.choreId ?? ''), nowSeconds)
    if (status !== 'archived') return err(409, 'UNAVAILABLE', 'Chore cannot be archived.', headers)
    await notifyRoom(householdId, 'chore.archived')
    return Response.json({ status }, { headers })
  }
  if (pathname === '/api/v1/tasks/create') {
    const res = await createTask(db, userId, householdId, { title: body.title, dueLocal: body.dueLocal, assigneeUserId: body.assigneeUserId }, nowSeconds)
    if (res.status === 'forbidden') return err(403, 'FORBIDDEN', 'Household access unavailable.', headers)
    if (res.status !== 'ok') return err(400, 'INVALID_REQUEST', 'Invalid task details.', headers)
    await notifyRoom(householdId, 'task.created')
    return Response.json({ status: 'ok', jobId: res.jobId }, { headers })
  }
  if (pathname === '/api/v1/tasks/update') {
    const status = await updateOrCancelTask(db, userId, householdId, {
      jobId: String(body.jobId ?? ''),
      title: typeof body.title === 'string' ? body.title : undefined,
      dueLocal: typeof body.dueLocal === 'string' ? body.dueLocal : undefined,
      assigneeUserId: typeof body.assigneeUserId === 'string' ? body.assigneeUserId : undefined,
      cancel: Boolean(body.cancel),
      expectedVersion: Number(body.expectedVersion ?? 0)
    }, nowSeconds)
    if (status === 'conflict') return err(409, 'VERSION_CONFLICT', 'Task changed elsewhere.', headers)
    if (status !== 'ok') return err(403, 'UNAVAILABLE', 'Task update unavailable.', headers)
    await notifyRoom(householdId, 'task.updated')
    return Response.json({ status: 'ok' }, { headers })
  }
  if (pathname === '/api/v1/jobs/complete') {
    const status = await completeJob(db, userId, householdId, String(body.jobId ?? ''), Number(body.expectedVersion ?? 0), nowSeconds)
    if (status === 'conflict') return err(409, 'JOB_CHANGED', 'Job changed elsewhere. Refresh.', headers)
    if (status !== 'completed') return err(409, 'UNAVAILABLE', 'Job cannot be completed.', headers)
    await notifyRoom(householdId, 'work.completed')
    return Response.json({ status }, { headers })
  }
  if (pathname === '/api/v1/jobs/reopen') {
    const status = await reopenJob(db, userId, householdId, String(body.jobId ?? ''), Number(body.expectedVersion ?? 0), nowSeconds)
    if (status === 'conflict') return err(409, 'JOB_CHANGED', 'Job changed elsewhere. Refresh.', headers)
    if (status !== 'reopened') return err(409, 'UNAVAILABLE', 'Job cannot be reopened.', headers)
    await notifyRoom(householdId, 'work.reopened')
    return Response.json({ status }, { headers })
  }
  if (pathname === '/api/v1/jobs/claim') {
    const status = await claimJob(db, userId, householdId, String(body.jobId ?? ''), Number(body.expectedVersion ?? 0), nowSeconds)
    if (status === 'conflict') return err(409, 'JOB_CHANGED', 'Job already claimed or changed.', headers)
    if (status !== 'claimed') return err(409, 'UNAVAILABLE', 'Job cannot be claimed.', headers)
    await notifyRoom(householdId, 'work.claimed')
    return Response.json({ status }, { headers })
  }
  if (pathname === '/api/v1/swaps/request') {
    const res = await requestSwap(db, userId, householdId, String(body.jobId ?? ''), String(body.recipientUserId ?? ''), nowSeconds)
    if (res.status !== 'requested') return err(409, 'UNAVAILABLE', 'Swap request unavailable.', headers)
    await notifyRoom(householdId, 'swap.requested')
    return Response.json(res, { headers })
  }
  if (pathname === '/api/v1/swaps/resolve') {
    const action = body.action
    if (action !== 'accept' && action !== 'decline' && action !== 'cancel') {
      return err(400, 'INVALID_REQUEST', 'Invalid swap action.', headers)
    }
    const status = await resolveSwap(db, userId, householdId, String(body.swapId ?? ''), action, nowSeconds)
    if (status !== 'ok') return err(409, 'UNAVAILABLE', 'Swap action unavailable.', headers)
    await notifyRoom(householdId, `swap.${action}`)
    return Response.json({ status }, { headers })
  }
  if (pathname === '/api/v1/breaks/set') {
    const res = await setMyBreak(
      db,
      userId,
      householdId,
      String(body.startDate ?? ''),
      typeof body.endDate === 'string' && body.endDate.trim() ? body.endDate.trim() : null,
      nowSeconds
    )
    if (res.status === 'forbidden') return err(403, 'FORBIDDEN', 'Household access unavailable.', headers)
    if (res.status !== 'ok') return err(400, 'INVALID_REQUEST', 'Invalid break dates.', headers)
    return Response.json(res, { headers })
  }
  if (pathname === '/api/v1/breaks/end') {
    const status = await endMyBreak(db, userId, householdId, nowSeconds)
    return status === 'ok' ? Response.json({ status }, { headers }) : err(409, 'UNAVAILABLE', 'No active break.', headers)
  }

  // P4 Together
  if (pathname === '/api/v1/together/feed') {
    const res = await getTogetherFeed(db, userId, householdId, nowSeconds)
    return res.status === 'ok' ? Response.json(res.data, { headers }) : err(403, 'FORBIDDEN', 'Household access unavailable.', headers)
  }
  if (pathname === '/api/v1/together/reactions/toggle') {
    const status = await toggleReaction(db, userId, householdId, String(body.eventId ?? ''), String(body.emoji ?? ''), nowSeconds)
    return status === 'ok' ? Response.json({ status }, { headers }) : err(400, 'UNAVAILABLE', 'Reaction unavailable.', headers)
  }
  if (pathname === '/api/v1/shopping/list') {
    const res = await listShoppingItems(db, userId, householdId)
    return res.status === 'ok' ? Response.json({ items: res.items }, { headers }) : err(403, 'FORBIDDEN', 'Household access unavailable.', headers)
  }
  if (pathname === '/api/v1/shopping/add') {
    const res = await addShoppingItem(db, userId, householdId, String(body.label ?? ''), nowSeconds)
    if (res.status === 'forbidden') return err(403, 'FORBIDDEN', 'Household access unavailable.', headers)
    if (res.status !== 'ok') return err(400, 'INVALID_REQUEST', 'Item label is required.', headers)
    await notifyRoom(householdId, 'shopping.updated')
    return Response.json({ status: 'ok', itemId: res.itemId }, { headers })
  }
  if (pathname === '/api/v1/shopping/buy') {
    const status = await buyShoppingItem(db, userId, householdId, String(body.itemId ?? ''), nowSeconds)
    if (status === 'conflict') return err(409, 'ALREADY_BOUGHT', 'Item already purchased or cleared.', headers)
    if (status !== 'bought') return err(403, 'UNAVAILABLE', 'Shopping action unavailable.', headers)
    await notifyRoom(householdId, 'shopping.updated')
    return Response.json({ status }, { headers })
  }
  if (pathname === '/api/v1/shopping/clear') {
    const ids = Array.isArray(body.itemIds) ? body.itemIds.filter((x): x is string => typeof x === 'string') : []
    const res = await clearPurchasedShopping(db, userId, householdId, ids, nowSeconds)
    if (res.status !== 'ok') return err(403, 'FORBIDDEN', 'Household access unavailable.', headers)
    await notifyRoom(householdId, 'shopping.updated')
    return Response.json({ status: 'ok', clearedCount: res.clearedCount }, { headers })
  }
  if (pathname === '/api/v1/info/list') {
    const res = await listFlatInfo(db, userId, householdId)
    return res.status === 'ok' ? Response.json({ items: res.items }, { headers }) : err(403, 'FORBIDDEN', 'Household access unavailable.', headers)
  }
  if (pathname === '/api/v1/info/save') {
    const res = await saveFlatInfo(db, userId, householdId, body, nowSeconds)
    if (res.status === 'forbidden') return err(403, 'FORBIDDEN', 'Household access unavailable.', headers)
    if (res.status === 'conflict') return err(409, 'VERSION_CONFLICT', 'Entry changed elsewhere.', headers)
    if (res.status !== 'ok') return err(400, 'INVALID_REQUEST', 'Invalid flat info entry.', headers)
    return Response.json({ status: 'ok', itemId: res.itemId }, { headers })
  }
  if (pathname === '/api/v1/info/delete') {
    const status = await deleteFlatInfo(db, userId, householdId, String(body.itemId ?? ''))
    return status === 'deleted' ? Response.json({ status }, { headers }) : err(409, 'UNAVAILABLE', 'Entry cannot be deleted.', headers)
  }
  if (pathname === '/api/v1/info/reveal') {
    const res = await revealWifiSecret(db, userId, householdId, String(body.itemId ?? ''))
    return res.status === 'ok' ? Response.json({ wifiSsid: res.wifiSsid, wifiSecret: res.wifiSecret }, { headers }) : err(403, 'UNAVAILABLE', 'Wi-Fi secret unavailable.', headers)
  }

  // P5 Money
  if (pathname === '/api/v1/money/summary') {
    const res = await getMoneySummary(db, userId, householdId, nowSeconds)
    return res.status === 'ok' ? Response.json(res.data, { headers }) : err(403, 'FORBIDDEN', 'Household access unavailable.', headers)
  }
  if (pathname === '/api/v1/money/expenses/create') {
    const res = await createExpense(db, userId, householdId, body, nowSeconds)
    if (res.status === 'forbidden') return err(403, 'FORBIDDEN', 'Household access unavailable.', headers)
    if (res.status !== 'ok') return err(400, 'INVALID_REQUEST', 'Invalid expense or split totals.', headers)
    await notifyRoom(householdId, 'money.updated')
    return Response.json({ status: 'ok', expenseId: res.expenseId }, { headers })
  }
  if (pathname === '/api/v1/money/expenses/update') {
    const status = await correctOrVoidExpense(db, userId, householdId, body, nowSeconds)
    if (status === 'conflict') return err(409, 'VERSION_CONFLICT', 'Expense changed elsewhere.', headers)
    if (status !== 'ok') return err(403, 'UNAVAILABLE', 'Expense change unavailable.', headers)
    await notifyRoom(householdId, 'money.updated')
    return Response.json({ status }, { headers })
  }
  if (pathname === '/api/v1/money/receipts/upload') {
    const res = await attachExpenseReceipt(
      db,
      files,
      userId,
      householdId,
      String(body.expenseId ?? ''),
      String(body.contentType ?? ''),
      String(body.bytesBase64 ?? ''),
      nowSeconds
    )
    if (res.status === 'forbidden') return err(403, 'FORBIDDEN', 'Receipt upload unavailable.', headers)
    if (res.status === 'limit') return err(409, 'LIMIT_REACHED', 'Maximum 5 receipts per expense.', headers)
    if (res.status !== 'ok') return err(400, 'INVALID_REQUEST', 'Invalid receipt file.', headers)
    return Response.json(res, { headers })
  }
  if (pathname === '/api/v1/money/receipts/read') {
    const res = await readExpenseReceipt(db, files, userId, householdId, String(body.fileId ?? ''))
    return res.status === 'ok' ? Response.json({ contentType: res.contentType, bytesBase64: res.bytesBase64 }, { headers }) : err(403, 'UNAVAILABLE', 'Receipt unavailable.', headers)
  }
  if (pathname === '/api/v1/money/settlements/report') {
    const res = await reportSettlement(
      db,
      userId,
      householdId,
      {
        currency: String(body.currency ?? ''),
        toParticipantId: String(body.toParticipantId ?? ''),
        amountMinor: Number(body.amountMinor ?? 0)
      },
      nowSeconds
    )
    if (res.status !== 'reported') return err(409, 'UNAVAILABLE', 'Settlement suggestion changed. Refresh.', headers)
    await notifyRoom(householdId, 'money.updated')
    return Response.json(res, { headers })
  }
  if (pathname === '/api/v1/money/settlements/resolve') {
    const action = body.action
    if (action !== 'withdraw' && action !== 'confirm' && action !== 'reject' && action !== 'request_reversal' && action !== 'agree_reversal') {
      return err(400, 'INVALID_REQUEST', 'Invalid settlement action.', headers)
    }
    const status = await transitionSettlement(db, userId, householdId, String(body.settlementId ?? ''), action, nowSeconds)
    if (status !== 'ok') return err(409, 'UNAVAILABLE', 'Settlement transition unavailable.', headers)
    await notifyRoom(householdId, 'money.updated')
    return Response.json({ status }, { headers })
  }

  // P6 Presence & Preferences
  if (pathname === '/api/v1/presence/list') {
    const res = await listPresence(db, userId, householdId, nowSeconds)
    return res.status === 'ok' ? Response.json({ members: res.members }, { headers }) : err(403, 'FORBIDDEN', 'Household access unavailable.', headers)
  }
  if (pathname === '/api/v1/presence/set') {
    const status = await setPresence(
      db,
      userId,
      householdId,
      {
        status: String(body.status ?? ''),
        source: typeof body.source === 'string' ? body.source : 'manual',
        deviceId: typeof body.deviceId === 'string' ? body.deviceId : '',
        sequence: typeof body.sequence === 'number' ? body.sequence : 1
      },
      nowSeconds
    )
    if (status === 'unavailable') return err(403, 'UNAVAILABLE', 'Presence update unavailable.', headers)
    if (status === 'ok') await notifyRoom(householdId, 'presence.updated')
    return Response.json({ status }, { headers })
  }
  if (pathname === '/api/v1/notifications/preferences/get') {
    const res = await getNotificationPreferences(db, userId, householdId)
    return res.status === 'ok'
      ? Response.json({ pushEnabled: res.pushEnabled, emailEnabled: res.emailEnabled, categories: res.categories }, { headers })
      : err(403, 'FORBIDDEN', 'Household access unavailable.', headers)
  }
  if (pathname === '/api/v1/notifications/preferences/save') {
    const categories = Array.isArray(body.categories) ? body.categories.filter((x): x is string => typeof x === 'string') : []
    const status = await saveNotificationPreferences(
      db,
      userId,
      householdId,
      { pushEnabled: Boolean(body.pushEnabled), emailEnabled: Boolean(body.emailEnabled), categories },
      nowSeconds
    )
    return status === 'ok' ? Response.json({ status }, { headers }) : err(403, 'FORBIDDEN', 'Household access unavailable.', headers)
  }

  return err(404, 'NOT_FOUND', 'Route not found.', headers)
}
