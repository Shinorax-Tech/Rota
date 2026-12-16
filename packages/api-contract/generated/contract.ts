// Generated from packages/api-contract/openapi.yaml. Do not edit.

export interface HealthResponse {
  ok: boolean
  environment: string
  registrationOpen: boolean
}

export interface AppConfigResponse {
  minSupportedBuild: number
  maintenance: boolean
  registrationOpen: boolean
}

export interface IssueInvitationRequest {
  householdId: string
  token: string
  expiresAt: number
  memberLimit: number
}

export interface JoinRequestInput {
  token: string
}

export interface HouseholdInput {
  householdId: string
}

export interface ApproveRequestInput {
  householdId: string
  requestId: string
}

export interface AdmissionResult {
  status: string
}

export interface JoinRequestsResponse {
  requests: { id: string; applicantId: string }[]
}

export interface CancelJoinRequestInput {
  requestId: string
}

export interface MyJoinRequestsResponse {
  requests: { id: string; householdId: string; state: string; createdAt: number; resolvedAt?: number }[]
}

export interface RevokeInvitationInput {
  householdId: string
  inviteId: string
}

export interface InvitationsResponse {
  invitations: { id: string; kind: string; createdAt: number; expiresAt?: number }[]
}

export interface BlockApplicantInput {
  householdId: string
  userId: string
}

export interface BlockedApplicantsResponse {
  blocks: { userId: string; createdAt: number }[]
}

export interface HouseholdOverviewResponse {
  id: string
  name: string
  timeZone: string
  memberLimit?: number
  version: number
  role: string
  membershipId: string
  members: { membershipId: string; userId: string; role: string; joinedAt: number }[]
  ownershipOffers: { id: string; fromMembershipId: string; toMembershipId: string; createdAt: number }[]
}

export interface UpdateHouseholdSettingsInput {
  householdId: string
  name: string
  timeZone: string
  expectedVersion: number
}

export interface HouseholdSettingsResponse {
  householdId: string
  name: string
  timeZone: string
  version: number
}

export interface SetMemberRoleInput {
  householdId: string
  membershipId: string
  role: string
}

export interface MemberActionInput {
  householdId: string
  membershipId: string
}

export interface TransferActionInput {
  householdId: string
  offerId: string
}

export interface OwnershipOfferResult {
  status: string
  offerId: string
}

export interface CreateHouseholdRequest {
  name: string
  timeZone: string
}

export interface CreateHouseholdResponse {
  householdId: string
  name: string
  timeZone: string
}

export interface BootstrapResponse {
  userId: string
  households: { id: string; name: string; role: string }[]
}

export interface OperatorSummaryResponse {
  authorized: boolean
  scope: string
  activeUsers: number
  pendingDeliveries: number
  auditId: string
}

export interface UnsubscribeRequest {
  token: string
}

export interface UnsubscribeResponse {
  ok: boolean
  suppressed: boolean
}

export interface WeekViewInput {
  householdId: string
  weekStart?: string
}

export interface WeekViewResponse {
  weekStart: string
  weekEnd: string
  today: string
  timeZone: string
  houseDone: number
  houseTotal: number
  scoreLabel: string
  myDone: number
  myTotal: number
  weekJobs: {  }[]
  overdueJobs: {  }[]
  pendingSwaps: {  }[]
  members: {  }[]
  pendingJoinRequests: number
}

export interface CalendarViewInput {
  householdId: string
  month?: string
}

export interface CalendarViewResponse {
  month: string
  today: string
  timeZone: string
  jobs: {  }[]
  nextUp: {  }[]
}

export interface ChoresListResponse {
  chores: {  }[]
  breaks: {  }[]
}

export interface CreateChoreInput {
  householdId: string
  title: string
  scheduleKind: string
  intervalCount: number
  unit: string
  weekday?: number
  dayOfMonth?: number
  lastDay?: boolean
  anchorDate?: string
  roster: string[]
  excluded?: string[]
}

export interface CreateChoreResult {
  status: string
  choreId: string
}

export interface UpdateChoreInput {
  householdId: string
  choreId: string
  expectedVersion: number
  title?: string
  scheduleKind?: string
  intervalCount?: number
  unit?: string
  weekday?: number
  dayOfMonth?: number
  lastDay?: boolean
  anchorDate?: string
  roster?: string[]
  excluded?: string[]
}

export interface ArchiveChoreInput {
  householdId: string
  choreId: string
}

export interface CreateTaskInput {
  householdId: string
  title: string
  dueLocal: string
  assigneeUserId: string
}

export interface CreateTaskResult {
  status: string
  jobId: string
}

export interface UpdateTaskInput {
  householdId: string
  jobId: string
  expectedVersion: number
  title?: string
  dueLocal?: string
  assigneeUserId?: string
  cancel?: boolean
}

export interface JobActionInput {
  householdId: string
  jobId: string
  expectedVersion: number
}

export interface RequestSwapInput {
  householdId: string
  jobId: string
  recipientUserId: string
}

export interface RequestSwapResult {
  status: string
  swapId: string
}

export interface ResolveSwapInput {
  householdId: string
  swapId: string
  action: string
}

export interface SetBreakInput {
  householdId: string
  startDate: string
  endDate?: string
}

export interface SetBreakResult {
  status: string
  breakId: string
}

export interface TogetherFeedResponse {
  houseDone: number
  houseTotal: number
  scorePercent?: number
  scoreLabel: string
  streakWeeks: number
  events: {  }[]
}

export interface ToggleReactionInput {
  householdId: string
  eventId: string
  emoji: string
}

export interface ShoppingListResponse {
  items: {  }[]
}

export interface AddShoppingInput {
  householdId: string
  label: string
}

export interface AddShoppingResult {
  status: string
  itemId: string
}

export interface ShoppingItemActionInput {
  householdId: string
  itemId: string
}

export interface ClearShoppingInput {
  householdId: string
  itemIds: string[]
}

export interface ClearShoppingResult {
  status: string
  clearedCount: number
}

export interface FlatInfoListResponse {
  items: {  }[]
}

export interface SaveFlatInfoInput {
  householdId: string
  id?: string
  expectedVersion?: number
  kind: string
  title: string
  body?: string
  phone?: string
  email?: string
  wifiSsid?: string
  wifiSecret?: string
}

export interface SaveFlatInfoResult {
  status: string
  itemId: string
}

export interface InfoItemActionInput {
  householdId: string
  itemId: string
}

export interface RevealWifiResponse {
  wifiSsid: string
  wifiSecret: string
}

export interface MoneySummaryResponse {
  myParticipantId: string
  participants: {  }[]
  balances: {  }[]
  suggestions: {  }[]
  expenses: {  }[]
  settlements: {  }[]
}

export interface CreateExpenseInput {
  householdId: string
  description: string
  currency: string
  totalMinor: number
  splitMode: string
  payerUserId: string
  shares: {  }[]
}

export interface CreateExpenseResult {
  status: string
  expenseId: string
}

export interface UpdateExpenseInput {
  householdId: string
  expenseId: string
  expectedVersion: number
  reason: string
  description?: string
  totalMinor?: number
  voidExpense?: boolean
}

export interface UploadReceiptInput {
  householdId: string
  expenseId: string
  contentType: string
  bytesBase64: string
}

export interface UploadReceiptResult {
  status: string
  fileId: string
  slot: number
}

export interface ReadReceiptInput {
  householdId: string
  fileId: string
}

export interface ReadReceiptResponse {
  contentType: string
  bytesBase64: string
}

export interface ReportSettlementInput {
  householdId: string
  currency: string
  toParticipantId: string
  amountMinor: number
}

export interface ReportSettlementResult {
  status: string
  settlementId: string
}

export interface ResolveSettlementInput {
  householdId: string
  settlementId: string
  action: string
}

export interface PersonalPaymentCasesResponse {
  cases: {  }[]
}

export interface PersonalPaymentCaseActionInput {
  householdId: string
  action: string
  settlementId?: string
  currency?: string
  counterpartyParticipantId?: string
  amountMinor?: number
}

export interface PresenceListResponse {
  members: {  }[]
}

export interface SetPresenceInput {
  householdId: string
  status: string
  source?: string
  deviceId?: string
  sequence?: number
}

export interface NotificationPreferencesResponse {
  pushEnabled: boolean
  emailEnabled: boolean
  categories: string[]
}

export interface SaveNotificationPreferencesInput {
  householdId: string
  pushEnabled: boolean
  emailEnabled: boolean
  categories: string[]
}

export interface RegisterDeviceInput {
  deviceId: string
  platform: string
  pushToken: string
  activeHouseholdId?: string
}

export interface UserProfileResponse {
  userId: string
  displayName: string
}

export interface UpdateProfileInput {
  displayName: string
}

export interface DeletionRequestResponse {
  status: string
  blockingHouseholds: {  }[]
}

export interface MyCasesResponse {
  cases: {  }[]
}

export interface SubmitCaseInput {
  kind: string
  summary: string
  householdId?: string
  evidenceRef?: string
}

export interface SubmitCaseResult {
  status: string
  caseId: string
}

export interface ClientErrorInput {
  screen: string
  appVersion: string
  deviceClass: string
  message: string
  householdId?: string
}

export interface ClientErrorResult {
  status: string
  id: string
}

export interface OperatorCasesResponse {
  cases: {  }[]
  errors: {  }[]
}

export interface OperatorResolveInput {
  kind: string
  id: string
  note?: string
}

export interface ErrorEnvelope {
  error: { code: string; message: string; requestId: string; retryAfter?: number }
}

export const CONTRACT_OPERATIONS = [
  { id: 'getHealth', method: 'GET', path: '/api/v1/health' },
  { id: 'getAppConfig', method: 'GET', path: '/api/v1/config' },
  { id: 'getMyBootstrap', method: 'GET', path: '/api/v1/me/bootstrap' },
  { id: 'createHousehold', method: 'POST', path: '/api/v1/households' },
  { id: 'issueInvitation', method: 'POST', path: '/api/v1/invitations' },
  { id: 'requestAdmission', method: 'POST', path: '/api/v1/join-requests' },
  { id: 'listJoinRequests', method: 'POST', path: '/api/v1/join-requests/list' },
  { id: 'approveAdmission', method: 'POST', path: '/api/v1/join-requests/approve' },
  { id: 'declineAdmission', method: 'POST', path: '/api/v1/join-requests/decline' },
  { id: 'listMyJoinRequests', method: 'GET', path: '/api/v1/me/join-requests' },
  { id: 'cancelJoinRequest', method: 'POST', path: '/api/v1/join-requests/cancel' },
  { id: 'listInvitations', method: 'POST', path: '/api/v1/invitations/list' },
  { id: 'revokeInvitation', method: 'POST', path: '/api/v1/invitations/revoke' },
  { id: 'listBlockedApplicants', method: 'POST', path: '/api/v1/blocks/list' },
  { id: 'blockApplicant', method: 'POST', path: '/api/v1/blocks/add' },
  { id: 'unblockApplicant', method: 'POST', path: '/api/v1/blocks/lift' },
  { id: 'getHouseholdOverview', method: 'POST', path: '/api/v1/households/overview' },
  { id: 'updateHouseholdSettings', method: 'POST', path: '/api/v1/households/settings' },
  { id: 'setMemberRole', method: 'POST', path: '/api/v1/households/members/role' },
  { id: 'removeMember', method: 'POST', path: '/api/v1/households/members/remove' },
  { id: 'offerOwnership', method: 'POST', path: '/api/v1/households/transfers/offer' },
  { id: 'cancelOwnershipOffer', method: 'POST', path: '/api/v1/households/transfers/cancel' },
  { id: 'declineOwnershipOffer', method: 'POST', path: '/api/v1/households/transfers/decline' },
  { id: 'acceptOwnershipOffer', method: 'POST', path: '/api/v1/households/transfers/accept' },
  { id: 'leaveHousehold', method: 'POST', path: '/api/v1/households/leave' },
  { id: 'closeHousehold', method: 'POST', path: '/api/v1/households/close' },
  { id: 'getWeekView', method: 'POST', path: '/api/v1/work/week' },
  { id: 'getCalendarView', method: 'POST', path: '/api/v1/work/calendar' },
  { id: 'listChores', method: 'POST', path: '/api/v1/chores/list' },
  { id: 'createChore', method: 'POST', path: '/api/v1/chores/create' },
  { id: 'updateChore', method: 'POST', path: '/api/v1/chores/update' },
  { id: 'archiveChore', method: 'POST', path: '/api/v1/chores/archive' },
  { id: 'createTask', method: 'POST', path: '/api/v1/tasks/create' },
  { id: 'updateTask', method: 'POST', path: '/api/v1/tasks/update' },
  { id: 'completeJob', method: 'POST', path: '/api/v1/jobs/complete' },
  { id: 'reopenJob', method: 'POST', path: '/api/v1/jobs/reopen' },
  { id: 'claimJob', method: 'POST', path: '/api/v1/jobs/claim' },
  { id: 'requestSwap', method: 'POST', path: '/api/v1/swaps/request' },
  { id: 'resolveSwap', method: 'POST', path: '/api/v1/swaps/resolve' },
  { id: 'setMyBreak', method: 'POST', path: '/api/v1/breaks/set' },
  { id: 'endMyBreak', method: 'POST', path: '/api/v1/breaks/end' },
  { id: 'getTogetherFeed', method: 'POST', path: '/api/v1/together/feed' },
  { id: 'toggleReaction', method: 'POST', path: '/api/v1/together/reactions/toggle' },
  { id: 'listShopping', method: 'POST', path: '/api/v1/shopping/list' },
  { id: 'addShoppingItem', method: 'POST', path: '/api/v1/shopping/add' },
  { id: 'buyShoppingItem', method: 'POST', path: '/api/v1/shopping/buy' },
  { id: 'clearPurchasedShopping', method: 'POST', path: '/api/v1/shopping/clear' },
  { id: 'listFlatInfo', method: 'POST', path: '/api/v1/info/list' },
  { id: 'saveFlatInfo', method: 'POST', path: '/api/v1/info/save' },
  { id: 'deleteFlatInfo', method: 'POST', path: '/api/v1/info/delete' },
  { id: 'revealWifiSecret', method: 'POST', path: '/api/v1/info/reveal' },
  { id: 'getMoneySummary', method: 'POST', path: '/api/v1/money/summary' },
  { id: 'createExpense', method: 'POST', path: '/api/v1/money/expenses/create' },
  { id: 'updateOrVoidExpense', method: 'POST', path: '/api/v1/money/expenses/update' },
  { id: 'uploadReceipt', method: 'POST', path: '/api/v1/money/receipts/upload' },
  { id: 'readReceipt', method: 'POST', path: '/api/v1/money/receipts/read' },
  { id: 'reportSettlement', method: 'POST', path: '/api/v1/money/settlements/report' },
  { id: 'resolveSettlement', method: 'POST', path: '/api/v1/money/settlements/resolve' },
  { id: 'listPersonalPaymentCases', method: 'GET', path: '/api/v1/me/payment-cases' },
  { id: 'actOnPersonalPaymentCase', method: 'POST', path: '/api/v1/me/payment-cases/act' },
  { id: 'listPresence', method: 'POST', path: '/api/v1/presence/list' },
  { id: 'setPresence', method: 'POST', path: '/api/v1/presence/set' },
  { id: 'getNotificationPreferences', method: 'POST', path: '/api/v1/notifications/preferences/get' },
  { id: 'saveNotificationPreferences', method: 'POST', path: '/api/v1/notifications/preferences/save' },
  { id: 'registerDevice', method: 'POST', path: '/api/v1/me/devices/register' },
  { id: 'getMyProfile', method: 'GET', path: '/api/v1/me/profile' },
  { id: 'updateMyProfile', method: 'POST', path: '/api/v1/me/profile' },
  { id: 'requestAccountDeletion', method: 'POST', path: '/api/v1/me/deletion-request' },
  { id: 'listMyCases', method: 'GET', path: '/api/v1/me/cases' },
  { id: 'submitCase', method: 'POST', path: '/api/v1/me/cases/submit' },
  { id: 'reportClientError', method: 'POST', path: '/api/v1/errors/report' },
  { id: 'getOperatorCases', method: 'GET', path: '/api/v1/admin/cases' },
  { id: 'resolveOperatorItem', method: 'POST', path: '/api/v1/admin/cases/resolve' },
  { id: 'getOperatorSummary', method: 'GET', path: '/api/v1/admin/summary' },
  { id: 'unsubscribeEmail', method: 'POST', path: '/api/v1/me/email/unsubscribe' },
] as const
