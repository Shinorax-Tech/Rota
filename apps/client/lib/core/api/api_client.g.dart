// Generated from packages/api-contract/openapi.yaml. Do not edit.
import 'dart:convert';
import 'package:http/http.dart' as http;

class ApiException implements Exception {
  final int statusCode;
  final String code;
  final String message;
  final String requestId;
  const ApiException({
    required this.statusCode,
    required this.code,
    required this.message,
    required this.requestId,
  });

  @override
  String toString() => 'ApiException($statusCode, $code, $requestId): $message';
}

class HealthResponse {
  final bool ok;
  final String environment;
  final bool registrationOpen;
  const HealthResponse({
    required this.ok,
    required this.environment,
    required this.registrationOpen,
  });

  factory HealthResponse.fromJson(Map<String, dynamic> json) => HealthResponse(
    ok: json['ok'] as bool,
    environment: json['environment'] as String,
    registrationOpen: json['registrationOpen'] as bool,
  );

  Map<String, dynamic> toJson() => {
    'ok': ok,
    'environment': environment,
    'registrationOpen': registrationOpen,
  };
}

class AppConfigResponse {
  final int minSupportedBuild;
  final bool maintenance;
  final bool registrationOpen;
  const AppConfigResponse({
    required this.minSupportedBuild,
    required this.maintenance,
    required this.registrationOpen,
  });

  factory AppConfigResponse.fromJson(Map<String, dynamic> json) => AppConfigResponse(
    minSupportedBuild: json['minSupportedBuild'] as int,
    maintenance: json['maintenance'] as bool,
    registrationOpen: json['registrationOpen'] as bool,
  );

  Map<String, dynamic> toJson() => {
    'minSupportedBuild': minSupportedBuild,
    'maintenance': maintenance,
    'registrationOpen': registrationOpen,
  };
}

class IssueInvitationRequest {
  final String householdId;
  final String token;
  final int expiresAt;
  final int memberLimit;
  const IssueInvitationRequest({
    required this.householdId,
    required this.token,
    required this.expiresAt,
    required this.memberLimit,
  });

  factory IssueInvitationRequest.fromJson(Map<String, dynamic> json) => IssueInvitationRequest(
    householdId: json['householdId'] as String,
    token: json['token'] as String,
    expiresAt: json['expiresAt'] as int,
    memberLimit: json['memberLimit'] as int,
  );

  Map<String, dynamic> toJson() => {
    'householdId': householdId,
    'token': token,
    'expiresAt': expiresAt,
    'memberLimit': memberLimit,
  };
}

class JoinRequestInput {
  final String token;
  const JoinRequestInput({
    required this.token,
  });

  factory JoinRequestInput.fromJson(Map<String, dynamic> json) => JoinRequestInput(
    token: json['token'] as String,
  );

  Map<String, dynamic> toJson() => {
    'token': token,
  };
}

class HouseholdInput {
  final String householdId;
  const HouseholdInput({
    required this.householdId,
  });

  factory HouseholdInput.fromJson(Map<String, dynamic> json) => HouseholdInput(
    householdId: json['householdId'] as String,
  );

  Map<String, dynamic> toJson() => {
    'householdId': householdId,
  };
}

class ApproveRequestInput {
  final String householdId;
  final String requestId;
  const ApproveRequestInput({
    required this.householdId,
    required this.requestId,
  });

  factory ApproveRequestInput.fromJson(Map<String, dynamic> json) => ApproveRequestInput(
    householdId: json['householdId'] as String,
    requestId: json['requestId'] as String,
  );

  Map<String, dynamic> toJson() => {
    'householdId': householdId,
    'requestId': requestId,
  };
}

class AdmissionResult {
  final String status;
  const AdmissionResult({
    required this.status,
  });

  factory AdmissionResult.fromJson(Map<String, dynamic> json) => AdmissionResult(
    status: json['status'] as String,
  );

  Map<String, dynamic> toJson() => {
    'status': status,
  };
}

class JoinRequestsResponse {
  final List<Object?> requests;
  const JoinRequestsResponse({
    required this.requests,
  });

  factory JoinRequestsResponse.fromJson(Map<String, dynamic> json) => JoinRequestsResponse(
    requests: json['requests'] as List<Object?>,
  );

  Map<String, dynamic> toJson() => {
    'requests': requests,
  };
}

class CancelJoinRequestInput {
  final String requestId;
  const CancelJoinRequestInput({
    required this.requestId,
  });

  factory CancelJoinRequestInput.fromJson(Map<String, dynamic> json) => CancelJoinRequestInput(
    requestId: json['requestId'] as String,
  );

  Map<String, dynamic> toJson() => {
    'requestId': requestId,
  };
}

class MyJoinRequestsResponse {
  final List<Object?> requests;
  const MyJoinRequestsResponse({
    required this.requests,
  });

  factory MyJoinRequestsResponse.fromJson(Map<String, dynamic> json) => MyJoinRequestsResponse(
    requests: json['requests'] as List<Object?>,
  );

  Map<String, dynamic> toJson() => {
    'requests': requests,
  };
}

class RevokeInvitationInput {
  final String householdId;
  final String inviteId;
  const RevokeInvitationInput({
    required this.householdId,
    required this.inviteId,
  });

  factory RevokeInvitationInput.fromJson(Map<String, dynamic> json) => RevokeInvitationInput(
    householdId: json['householdId'] as String,
    inviteId: json['inviteId'] as String,
  );

  Map<String, dynamic> toJson() => {
    'householdId': householdId,
    'inviteId': inviteId,
  };
}

class InvitationsResponse {
  final List<Object?> invitations;
  const InvitationsResponse({
    required this.invitations,
  });

  factory InvitationsResponse.fromJson(Map<String, dynamic> json) => InvitationsResponse(
    invitations: json['invitations'] as List<Object?>,
  );

  Map<String, dynamic> toJson() => {
    'invitations': invitations,
  };
}

class BlockApplicantInput {
  final String householdId;
  final String userId;
  const BlockApplicantInput({
    required this.householdId,
    required this.userId,
  });

  factory BlockApplicantInput.fromJson(Map<String, dynamic> json) => BlockApplicantInput(
    householdId: json['householdId'] as String,
    userId: json['userId'] as String,
  );

  Map<String, dynamic> toJson() => {
    'householdId': householdId,
    'userId': userId,
  };
}

class BlockedApplicantsResponse {
  final List<Object?> blocks;
  const BlockedApplicantsResponse({
    required this.blocks,
  });

  factory BlockedApplicantsResponse.fromJson(Map<String, dynamic> json) => BlockedApplicantsResponse(
    blocks: json['blocks'] as List<Object?>,
  );

  Map<String, dynamic> toJson() => {
    'blocks': blocks,
  };
}

class HouseholdOverviewResponse {
  final String id;
  final String name;
  final String timeZone;
  final int? memberLimit;
  final int version;
  final String role;
  final String membershipId;
  final List<Object?> members;
  final List<Object?> ownershipOffers;
  const HouseholdOverviewResponse({
    required this.id,
    required this.name,
    required this.timeZone,
    this.memberLimit,
    required this.version,
    required this.role,
    required this.membershipId,
    required this.members,
    required this.ownershipOffers,
  });

  factory HouseholdOverviewResponse.fromJson(Map<String, dynamic> json) => HouseholdOverviewResponse(
    id: json['id'] as String,
    name: json['name'] as String,
    timeZone: json['timeZone'] as String,
    memberLimit: json['memberLimit'] as int?,
    version: json['version'] as int,
    role: json['role'] as String,
    membershipId: json['membershipId'] as String,
    members: json['members'] as List<Object?>,
    ownershipOffers: json['ownershipOffers'] as List<Object?>,
  );

  Map<String, dynamic> toJson() => {
    'id': id,
    'name': name,
    'timeZone': timeZone,
    'memberLimit': memberLimit,
    'version': version,
    'role': role,
    'membershipId': membershipId,
    'members': members,
    'ownershipOffers': ownershipOffers,
  };
}

class UpdateHouseholdSettingsInput {
  final String householdId;
  final String name;
  final String timeZone;
  final int expectedVersion;
  const UpdateHouseholdSettingsInput({
    required this.householdId,
    required this.name,
    required this.timeZone,
    required this.expectedVersion,
  });

  factory UpdateHouseholdSettingsInput.fromJson(Map<String, dynamic> json) => UpdateHouseholdSettingsInput(
    householdId: json['householdId'] as String,
    name: json['name'] as String,
    timeZone: json['timeZone'] as String,
    expectedVersion: json['expectedVersion'] as int,
  );

  Map<String, dynamic> toJson() => {
    'householdId': householdId,
    'name': name,
    'timeZone': timeZone,
    'expectedVersion': expectedVersion,
  };
}

class HouseholdSettingsResponse {
  final String householdId;
  final String name;
  final String timeZone;
  final int version;
  const HouseholdSettingsResponse({
    required this.householdId,
    required this.name,
    required this.timeZone,
    required this.version,
  });

  factory HouseholdSettingsResponse.fromJson(Map<String, dynamic> json) => HouseholdSettingsResponse(
    householdId: json['householdId'] as String,
    name: json['name'] as String,
    timeZone: json['timeZone'] as String,
    version: json['version'] as int,
  );

  Map<String, dynamic> toJson() => {
    'householdId': householdId,
    'name': name,
    'timeZone': timeZone,
    'version': version,
  };
}

class SetMemberRoleInput {
  final String householdId;
  final String membershipId;
  final String role;
  const SetMemberRoleInput({
    required this.householdId,
    required this.membershipId,
    required this.role,
  });

  factory SetMemberRoleInput.fromJson(Map<String, dynamic> json) => SetMemberRoleInput(
    householdId: json['householdId'] as String,
    membershipId: json['membershipId'] as String,
    role: json['role'] as String,
  );

  Map<String, dynamic> toJson() => {
    'householdId': householdId,
    'membershipId': membershipId,
    'role': role,
  };
}

class MemberActionInput {
  final String householdId;
  final String membershipId;
  const MemberActionInput({
    required this.householdId,
    required this.membershipId,
  });

  factory MemberActionInput.fromJson(Map<String, dynamic> json) => MemberActionInput(
    householdId: json['householdId'] as String,
    membershipId: json['membershipId'] as String,
  );

  Map<String, dynamic> toJson() => {
    'householdId': householdId,
    'membershipId': membershipId,
  };
}

class TransferActionInput {
  final String householdId;
  final String offerId;
  const TransferActionInput({
    required this.householdId,
    required this.offerId,
  });

  factory TransferActionInput.fromJson(Map<String, dynamic> json) => TransferActionInput(
    householdId: json['householdId'] as String,
    offerId: json['offerId'] as String,
  );

  Map<String, dynamic> toJson() => {
    'householdId': householdId,
    'offerId': offerId,
  };
}

class OwnershipOfferResult {
  final String status;
  final String offerId;
  const OwnershipOfferResult({
    required this.status,
    required this.offerId,
  });

  factory OwnershipOfferResult.fromJson(Map<String, dynamic> json) => OwnershipOfferResult(
    status: json['status'] as String,
    offerId: json['offerId'] as String,
  );

  Map<String, dynamic> toJson() => {
    'status': status,
    'offerId': offerId,
  };
}

class CreateHouseholdRequest {
  final String name;
  final String timeZone;
  const CreateHouseholdRequest({
    required this.name,
    required this.timeZone,
  });

  factory CreateHouseholdRequest.fromJson(Map<String, dynamic> json) => CreateHouseholdRequest(
    name: json['name'] as String,
    timeZone: json['timeZone'] as String,
  );

  Map<String, dynamic> toJson() => {
    'name': name,
    'timeZone': timeZone,
  };
}

class CreateHouseholdResponse {
  final String householdId;
  final String name;
  final String timeZone;
  const CreateHouseholdResponse({
    required this.householdId,
    required this.name,
    required this.timeZone,
  });

  factory CreateHouseholdResponse.fromJson(Map<String, dynamic> json) => CreateHouseholdResponse(
    householdId: json['householdId'] as String,
    name: json['name'] as String,
    timeZone: json['timeZone'] as String,
  );

  Map<String, dynamic> toJson() => {
    'householdId': householdId,
    'name': name,
    'timeZone': timeZone,
  };
}

class BootstrapResponse {
  final String userId;
  final List<Object?> households;
  const BootstrapResponse({
    required this.userId,
    required this.households,
  });

  factory BootstrapResponse.fromJson(Map<String, dynamic> json) => BootstrapResponse(
    userId: json['userId'] as String,
    households: json['households'] as List<Object?>,
  );

  Map<String, dynamic> toJson() => {
    'userId': userId,
    'households': households,
  };
}

class OperatorSummaryResponse {
  final bool authorized;
  final String scope;
  final int activeUsers;
  final int pendingDeliveries;
  final String auditId;
  const OperatorSummaryResponse({
    required this.authorized,
    required this.scope,
    required this.activeUsers,
    required this.pendingDeliveries,
    required this.auditId,
  });

  factory OperatorSummaryResponse.fromJson(Map<String, dynamic> json) => OperatorSummaryResponse(
    authorized: json['authorized'] as bool,
    scope: json['scope'] as String,
    activeUsers: json['activeUsers'] as int,
    pendingDeliveries: json['pendingDeliveries'] as int,
    auditId: json['auditId'] as String,
  );

  Map<String, dynamic> toJson() => {
    'authorized': authorized,
    'scope': scope,
    'activeUsers': activeUsers,
    'pendingDeliveries': pendingDeliveries,
    'auditId': auditId,
  };
}

class UnsubscribeRequest {
  final String token;
  const UnsubscribeRequest({
    required this.token,
  });

  factory UnsubscribeRequest.fromJson(Map<String, dynamic> json) => UnsubscribeRequest(
    token: json['token'] as String,
  );

  Map<String, dynamic> toJson() => {
    'token': token,
  };
}

class UnsubscribeResponse {
  final bool ok;
  final bool suppressed;
  const UnsubscribeResponse({
    required this.ok,
    required this.suppressed,
  });

  factory UnsubscribeResponse.fromJson(Map<String, dynamic> json) => UnsubscribeResponse(
    ok: json['ok'] as bool,
    suppressed: json['suppressed'] as bool,
  );

  Map<String, dynamic> toJson() => {
    'ok': ok,
    'suppressed': suppressed,
  };
}

class WeekViewInput {
  final String householdId;
  final String? weekStart;
  const WeekViewInput({
    required this.householdId,
    this.weekStart,
  });

  factory WeekViewInput.fromJson(Map<String, dynamic> json) => WeekViewInput(
    householdId: json['householdId'] as String,
    weekStart: json['weekStart'] as String?,
  );

  Map<String, dynamic> toJson() => {
    'householdId': householdId,
    'weekStart': weekStart,
  };
}

class WeekViewResponse {
  final String weekStart;
  final String weekEnd;
  final String today;
  final String timeZone;
  final int houseDone;
  final int houseTotal;
  final String scoreLabel;
  final int myDone;
  final int myTotal;
  final List<Object?> weekJobs;
  final List<Object?> overdueJobs;
  final List<Object?> pendingSwaps;
  final List<Object?> members;
  final int pendingJoinRequests;
  const WeekViewResponse({
    required this.weekStart,
    required this.weekEnd,
    required this.today,
    required this.timeZone,
    required this.houseDone,
    required this.houseTotal,
    required this.scoreLabel,
    required this.myDone,
    required this.myTotal,
    required this.weekJobs,
    required this.overdueJobs,
    required this.pendingSwaps,
    required this.members,
    required this.pendingJoinRequests,
  });

  factory WeekViewResponse.fromJson(Map<String, dynamic> json) => WeekViewResponse(
    weekStart: json['weekStart'] as String,
    weekEnd: json['weekEnd'] as String,
    today: json['today'] as String,
    timeZone: json['timeZone'] as String,
    houseDone: json['houseDone'] as int,
    houseTotal: json['houseTotal'] as int,
    scoreLabel: json['scoreLabel'] as String,
    myDone: json['myDone'] as int,
    myTotal: json['myTotal'] as int,
    weekJobs: json['weekJobs'] as List<Object?>,
    overdueJobs: json['overdueJobs'] as List<Object?>,
    pendingSwaps: json['pendingSwaps'] as List<Object?>,
    members: json['members'] as List<Object?>,
    pendingJoinRequests: json['pendingJoinRequests'] as int,
  );

  Map<String, dynamic> toJson() => {
    'weekStart': weekStart,
    'weekEnd': weekEnd,
    'today': today,
    'timeZone': timeZone,
    'houseDone': houseDone,
    'houseTotal': houseTotal,
    'scoreLabel': scoreLabel,
    'myDone': myDone,
    'myTotal': myTotal,
    'weekJobs': weekJobs,
    'overdueJobs': overdueJobs,
    'pendingSwaps': pendingSwaps,
    'members': members,
    'pendingJoinRequests': pendingJoinRequests,
  };
}

class CalendarViewInput {
  final String householdId;
  final String? month;
  const CalendarViewInput({
    required this.householdId,
    this.month,
  });

  factory CalendarViewInput.fromJson(Map<String, dynamic> json) => CalendarViewInput(
    householdId: json['householdId'] as String,
    month: json['month'] as String?,
  );

  Map<String, dynamic> toJson() => {
    'householdId': householdId,
    'month': month,
  };
}

class CalendarViewResponse {
  final String month;
  final String today;
  final String timeZone;
  final List<Object?> jobs;
  final List<Object?> nextUp;
  const CalendarViewResponse({
    required this.month,
    required this.today,
    required this.timeZone,
    required this.jobs,
    required this.nextUp,
  });

  factory CalendarViewResponse.fromJson(Map<String, dynamic> json) => CalendarViewResponse(
    month: json['month'] as String,
    today: json['today'] as String,
    timeZone: json['timeZone'] as String,
    jobs: json['jobs'] as List<Object?>,
    nextUp: json['nextUp'] as List<Object?>,
  );

  Map<String, dynamic> toJson() => {
    'month': month,
    'today': today,
    'timeZone': timeZone,
    'jobs': jobs,
    'nextUp': nextUp,
  };
}

class ChoresListResponse {
  final List<Object?> chores;
  final List<Object?> breaks;
  const ChoresListResponse({
    required this.chores,
    required this.breaks,
  });

  factory ChoresListResponse.fromJson(Map<String, dynamic> json) => ChoresListResponse(
    chores: json['chores'] as List<Object?>,
    breaks: json['breaks'] as List<Object?>,
  );

  Map<String, dynamic> toJson() => {
    'chores': chores,
    'breaks': breaks,
  };
}

class CreateChoreInput {
  final String householdId;
  final String title;
  final String scheduleKind;
  final int intervalCount;
  final String unit;
  final int? weekday;
  final int? dayOfMonth;
  final bool? lastDay;
  final String? anchorDate;
  final List<String> roster;
  final List<String>? excluded;
  const CreateChoreInput({
    required this.householdId,
    required this.title,
    required this.scheduleKind,
    required this.intervalCount,
    required this.unit,
    this.weekday,
    this.dayOfMonth,
    this.lastDay,
    this.anchorDate,
    required this.roster,
    this.excluded,
  });

  factory CreateChoreInput.fromJson(Map<String, dynamic> json) => CreateChoreInput(
    householdId: json['householdId'] as String,
    title: json['title'] as String,
    scheduleKind: json['scheduleKind'] as String,
    intervalCount: json['intervalCount'] as int,
    unit: json['unit'] as String,
    weekday: json['weekday'] as int?,
    dayOfMonth: json['dayOfMonth'] as int?,
    lastDay: json['lastDay'] as bool?,
    anchorDate: json['anchorDate'] as String?,
    roster: (json['roster'] as List<dynamic>).cast<String>(),
    excluded: (json['excluded'] as List<dynamic>?)?.cast<String>(),
  );

  Map<String, dynamic> toJson() => {
    'householdId': householdId,
    'title': title,
    'scheduleKind': scheduleKind,
    'intervalCount': intervalCount,
    'unit': unit,
    'weekday': weekday,
    'dayOfMonth': dayOfMonth,
    'lastDay': lastDay,
    'anchorDate': anchorDate,
    'roster': roster,
    'excluded': excluded,
  };
}

class CreateChoreResult {
  final String status;
  final String choreId;
  const CreateChoreResult({
    required this.status,
    required this.choreId,
  });

  factory CreateChoreResult.fromJson(Map<String, dynamic> json) => CreateChoreResult(
    status: json['status'] as String,
    choreId: json['choreId'] as String,
  );

  Map<String, dynamic> toJson() => {
    'status': status,
    'choreId': choreId,
  };
}

class UpdateChoreInput {
  final String householdId;
  final String choreId;
  final int expectedVersion;
  final String? title;
  final String? scheduleKind;
  final int? intervalCount;
  final String? unit;
  final int? weekday;
  final int? dayOfMonth;
  final bool? lastDay;
  final String? anchorDate;
  final List<String>? roster;
  final List<String>? excluded;
  const UpdateChoreInput({
    required this.householdId,
    required this.choreId,
    required this.expectedVersion,
    this.title,
    this.scheduleKind,
    this.intervalCount,
    this.unit,
    this.weekday,
    this.dayOfMonth,
    this.lastDay,
    this.anchorDate,
    this.roster,
    this.excluded,
  });

  factory UpdateChoreInput.fromJson(Map<String, dynamic> json) => UpdateChoreInput(
    householdId: json['householdId'] as String,
    choreId: json['choreId'] as String,
    expectedVersion: json['expectedVersion'] as int,
    title: json['title'] as String?,
    scheduleKind: json['scheduleKind'] as String?,
    intervalCount: json['intervalCount'] as int?,
    unit: json['unit'] as String?,
    weekday: json['weekday'] as int?,
    dayOfMonth: json['dayOfMonth'] as int?,
    lastDay: json['lastDay'] as bool?,
    anchorDate: json['anchorDate'] as String?,
    roster: (json['roster'] as List<dynamic>?)?.cast<String>(),
    excluded: (json['excluded'] as List<dynamic>?)?.cast<String>(),
  );

  Map<String, dynamic> toJson() => {
    'householdId': householdId,
    'choreId': choreId,
    'expectedVersion': expectedVersion,
    'title': title,
    'scheduleKind': scheduleKind,
    'intervalCount': intervalCount,
    'unit': unit,
    'weekday': weekday,
    'dayOfMonth': dayOfMonth,
    'lastDay': lastDay,
    'anchorDate': anchorDate,
    'roster': roster,
    'excluded': excluded,
  };
}

class ArchiveChoreInput {
  final String householdId;
  final String choreId;
  const ArchiveChoreInput({
    required this.householdId,
    required this.choreId,
  });

  factory ArchiveChoreInput.fromJson(Map<String, dynamic> json) => ArchiveChoreInput(
    householdId: json['householdId'] as String,
    choreId: json['choreId'] as String,
  );

  Map<String, dynamic> toJson() => {
    'householdId': householdId,
    'choreId': choreId,
  };
}

class CreateTaskInput {
  final String householdId;
  final String title;
  final String dueLocal;
  final String assigneeUserId;
  const CreateTaskInput({
    required this.householdId,
    required this.title,
    required this.dueLocal,
    required this.assigneeUserId,
  });

  factory CreateTaskInput.fromJson(Map<String, dynamic> json) => CreateTaskInput(
    householdId: json['householdId'] as String,
    title: json['title'] as String,
    dueLocal: json['dueLocal'] as String,
    assigneeUserId: json['assigneeUserId'] as String,
  );

  Map<String, dynamic> toJson() => {
    'householdId': householdId,
    'title': title,
    'dueLocal': dueLocal,
    'assigneeUserId': assigneeUserId,
  };
}

class CreateTaskResult {
  final String status;
  final String jobId;
  const CreateTaskResult({
    required this.status,
    required this.jobId,
  });

  factory CreateTaskResult.fromJson(Map<String, dynamic> json) => CreateTaskResult(
    status: json['status'] as String,
    jobId: json['jobId'] as String,
  );

  Map<String, dynamic> toJson() => {
    'status': status,
    'jobId': jobId,
  };
}

class UpdateTaskInput {
  final String householdId;
  final String jobId;
  final int expectedVersion;
  final String? title;
  final String? dueLocal;
  final String? assigneeUserId;
  final bool? cancel;
  const UpdateTaskInput({
    required this.householdId,
    required this.jobId,
    required this.expectedVersion,
    this.title,
    this.dueLocal,
    this.assigneeUserId,
    this.cancel,
  });

  factory UpdateTaskInput.fromJson(Map<String, dynamic> json) => UpdateTaskInput(
    householdId: json['householdId'] as String,
    jobId: json['jobId'] as String,
    expectedVersion: json['expectedVersion'] as int,
    title: json['title'] as String?,
    dueLocal: json['dueLocal'] as String?,
    assigneeUserId: json['assigneeUserId'] as String?,
    cancel: json['cancel'] as bool?,
  );

  Map<String, dynamic> toJson() => {
    'householdId': householdId,
    'jobId': jobId,
    'expectedVersion': expectedVersion,
    'title': title,
    'dueLocal': dueLocal,
    'assigneeUserId': assigneeUserId,
    'cancel': cancel,
  };
}

class JobActionInput {
  final String householdId;
  final String jobId;
  final int expectedVersion;
  const JobActionInput({
    required this.householdId,
    required this.jobId,
    required this.expectedVersion,
  });

  factory JobActionInput.fromJson(Map<String, dynamic> json) => JobActionInput(
    householdId: json['householdId'] as String,
    jobId: json['jobId'] as String,
    expectedVersion: json['expectedVersion'] as int,
  );

  Map<String, dynamic> toJson() => {
    'householdId': householdId,
    'jobId': jobId,
    'expectedVersion': expectedVersion,
  };
}

class RequestSwapInput {
  final String householdId;
  final String jobId;
  final String recipientUserId;
  const RequestSwapInput({
    required this.householdId,
    required this.jobId,
    required this.recipientUserId,
  });

  factory RequestSwapInput.fromJson(Map<String, dynamic> json) => RequestSwapInput(
    householdId: json['householdId'] as String,
    jobId: json['jobId'] as String,
    recipientUserId: json['recipientUserId'] as String,
  );

  Map<String, dynamic> toJson() => {
    'householdId': householdId,
    'jobId': jobId,
    'recipientUserId': recipientUserId,
  };
}

class RequestSwapResult {
  final String status;
  final String swapId;
  const RequestSwapResult({
    required this.status,
    required this.swapId,
  });

  factory RequestSwapResult.fromJson(Map<String, dynamic> json) => RequestSwapResult(
    status: json['status'] as String,
    swapId: json['swapId'] as String,
  );

  Map<String, dynamic> toJson() => {
    'status': status,
    'swapId': swapId,
  };
}

class ResolveSwapInput {
  final String householdId;
  final String swapId;
  final String action;
  const ResolveSwapInput({
    required this.householdId,
    required this.swapId,
    required this.action,
  });

  factory ResolveSwapInput.fromJson(Map<String, dynamic> json) => ResolveSwapInput(
    householdId: json['householdId'] as String,
    swapId: json['swapId'] as String,
    action: json['action'] as String,
  );

  Map<String, dynamic> toJson() => {
    'householdId': householdId,
    'swapId': swapId,
    'action': action,
  };
}

class SetBreakInput {
  final String householdId;
  final String startDate;
  final String? endDate;
  const SetBreakInput({
    required this.householdId,
    required this.startDate,
    this.endDate,
  });

  factory SetBreakInput.fromJson(Map<String, dynamic> json) => SetBreakInput(
    householdId: json['householdId'] as String,
    startDate: json['startDate'] as String,
    endDate: json['endDate'] as String?,
  );

  Map<String, dynamic> toJson() => {
    'householdId': householdId,
    'startDate': startDate,
    'endDate': endDate,
  };
}

class SetBreakResult {
  final String status;
  final String breakId;
  const SetBreakResult({
    required this.status,
    required this.breakId,
  });

  factory SetBreakResult.fromJson(Map<String, dynamic> json) => SetBreakResult(
    status: json['status'] as String,
    breakId: json['breakId'] as String,
  );

  Map<String, dynamic> toJson() => {
    'status': status,
    'breakId': breakId,
  };
}

class TogetherFeedResponse {
  final int houseDone;
  final int houseTotal;
  final int? scorePercent;
  final String scoreLabel;
  final int streakWeeks;
  final List<Object?> events;
  const TogetherFeedResponse({
    required this.houseDone,
    required this.houseTotal,
    this.scorePercent,
    required this.scoreLabel,
    required this.streakWeeks,
    required this.events,
  });

  factory TogetherFeedResponse.fromJson(Map<String, dynamic> json) => TogetherFeedResponse(
    houseDone: json['houseDone'] as int,
    houseTotal: json['houseTotal'] as int,
    scorePercent: json['scorePercent'] as int?,
    scoreLabel: json['scoreLabel'] as String,
    streakWeeks: json['streakWeeks'] as int,
    events: json['events'] as List<Object?>,
  );

  Map<String, dynamic> toJson() => {
    'houseDone': houseDone,
    'houseTotal': houseTotal,
    'scorePercent': scorePercent,
    'scoreLabel': scoreLabel,
    'streakWeeks': streakWeeks,
    'events': events,
  };
}

class ToggleReactionInput {
  final String householdId;
  final String eventId;
  final String emoji;
  const ToggleReactionInput({
    required this.householdId,
    required this.eventId,
    required this.emoji,
  });

  factory ToggleReactionInput.fromJson(Map<String, dynamic> json) => ToggleReactionInput(
    householdId: json['householdId'] as String,
    eventId: json['eventId'] as String,
    emoji: json['emoji'] as String,
  );

  Map<String, dynamic> toJson() => {
    'householdId': householdId,
    'eventId': eventId,
    'emoji': emoji,
  };
}

class ShoppingListResponse {
  final List<Object?> items;
  const ShoppingListResponse({
    required this.items,
  });

  factory ShoppingListResponse.fromJson(Map<String, dynamic> json) => ShoppingListResponse(
    items: json['items'] as List<Object?>,
  );

  Map<String, dynamic> toJson() => {
    'items': items,
  };
}

class AddShoppingInput {
  final String householdId;
  final String label;
  const AddShoppingInput({
    required this.householdId,
    required this.label,
  });

  factory AddShoppingInput.fromJson(Map<String, dynamic> json) => AddShoppingInput(
    householdId: json['householdId'] as String,
    label: json['label'] as String,
  );

  Map<String, dynamic> toJson() => {
    'householdId': householdId,
    'label': label,
  };
}

class AddShoppingResult {
  final String status;
  final String itemId;
  const AddShoppingResult({
    required this.status,
    required this.itemId,
  });

  factory AddShoppingResult.fromJson(Map<String, dynamic> json) => AddShoppingResult(
    status: json['status'] as String,
    itemId: json['itemId'] as String,
  );

  Map<String, dynamic> toJson() => {
    'status': status,
    'itemId': itemId,
  };
}

class ShoppingItemActionInput {
  final String householdId;
  final String itemId;
  const ShoppingItemActionInput({
    required this.householdId,
    required this.itemId,
  });

  factory ShoppingItemActionInput.fromJson(Map<String, dynamic> json) => ShoppingItemActionInput(
    householdId: json['householdId'] as String,
    itemId: json['itemId'] as String,
  );

  Map<String, dynamic> toJson() => {
    'householdId': householdId,
    'itemId': itemId,
  };
}

class ClearShoppingInput {
  final String householdId;
  final List<String> itemIds;
  const ClearShoppingInput({
    required this.householdId,
    required this.itemIds,
  });

  factory ClearShoppingInput.fromJson(Map<String, dynamic> json) => ClearShoppingInput(
    householdId: json['householdId'] as String,
    itemIds: (json['itemIds'] as List<dynamic>).cast<String>(),
  );

  Map<String, dynamic> toJson() => {
    'householdId': householdId,
    'itemIds': itemIds,
  };
}

class ClearShoppingResult {
  final String status;
  final int clearedCount;
  const ClearShoppingResult({
    required this.status,
    required this.clearedCount,
  });

  factory ClearShoppingResult.fromJson(Map<String, dynamic> json) => ClearShoppingResult(
    status: json['status'] as String,
    clearedCount: json['clearedCount'] as int,
  );

  Map<String, dynamic> toJson() => {
    'status': status,
    'clearedCount': clearedCount,
  };
}

class FlatInfoListResponse {
  final List<Object?> items;
  const FlatInfoListResponse({
    required this.items,
  });

  factory FlatInfoListResponse.fromJson(Map<String, dynamic> json) => FlatInfoListResponse(
    items: json['items'] as List<Object?>,
  );

  Map<String, dynamic> toJson() => {
    'items': items,
  };
}

class SaveFlatInfoInput {
  final String householdId;
  final String? id;
  final int? expectedVersion;
  final String kind;
  final String title;
  final String? body;
  final String? phone;
  final String? email;
  final String? wifiSsid;
  final String? wifiSecret;
  const SaveFlatInfoInput({
    required this.householdId,
    this.id,
    this.expectedVersion,
    required this.kind,
    required this.title,
    this.body,
    this.phone,
    this.email,
    this.wifiSsid,
    this.wifiSecret,
  });

  factory SaveFlatInfoInput.fromJson(Map<String, dynamic> json) => SaveFlatInfoInput(
    householdId: json['householdId'] as String,
    id: json['id'] as String?,
    expectedVersion: json['expectedVersion'] as int?,
    kind: json['kind'] as String,
    title: json['title'] as String,
    body: json['body'] as String?,
    phone: json['phone'] as String?,
    email: json['email'] as String?,
    wifiSsid: json['wifiSsid'] as String?,
    wifiSecret: json['wifiSecret'] as String?,
  );

  Map<String, dynamic> toJson() => {
    'householdId': householdId,
    'id': id,
    'expectedVersion': expectedVersion,
    'kind': kind,
    'title': title,
    'body': body,
    'phone': phone,
    'email': email,
    'wifiSsid': wifiSsid,
    'wifiSecret': wifiSecret,
  };
}

class SaveFlatInfoResult {
  final String status;
  final String itemId;
  const SaveFlatInfoResult({
    required this.status,
    required this.itemId,
  });

  factory SaveFlatInfoResult.fromJson(Map<String, dynamic> json) => SaveFlatInfoResult(
    status: json['status'] as String,
    itemId: json['itemId'] as String,
  );

  Map<String, dynamic> toJson() => {
    'status': status,
    'itemId': itemId,
  };
}

class InfoItemActionInput {
  final String householdId;
  final String itemId;
  const InfoItemActionInput({
    required this.householdId,
    required this.itemId,
  });

  factory InfoItemActionInput.fromJson(Map<String, dynamic> json) => InfoItemActionInput(
    householdId: json['householdId'] as String,
    itemId: json['itemId'] as String,
  );

  Map<String, dynamic> toJson() => {
    'householdId': householdId,
    'itemId': itemId,
  };
}

class RevealWifiResponse {
  final String wifiSsid;
  final String wifiSecret;
  const RevealWifiResponse({
    required this.wifiSsid,
    required this.wifiSecret,
  });

  factory RevealWifiResponse.fromJson(Map<String, dynamic> json) => RevealWifiResponse(
    wifiSsid: json['wifiSsid'] as String,
    wifiSecret: json['wifiSecret'] as String,
  );

  Map<String, dynamic> toJson() => {
    'wifiSsid': wifiSsid,
    'wifiSecret': wifiSecret,
  };
}

class MoneySummaryResponse {
  final String myParticipantId;
  final List<Object?> participants;
  final List<Object?> balances;
  final List<Object?> suggestions;
  final List<Object?> expenses;
  final List<Object?> settlements;
  const MoneySummaryResponse({
    required this.myParticipantId,
    required this.participants,
    required this.balances,
    required this.suggestions,
    required this.expenses,
    required this.settlements,
  });

  factory MoneySummaryResponse.fromJson(Map<String, dynamic> json) => MoneySummaryResponse(
    myParticipantId: json['myParticipantId'] as String,
    participants: json['participants'] as List<Object?>,
    balances: json['balances'] as List<Object?>,
    suggestions: json['suggestions'] as List<Object?>,
    expenses: json['expenses'] as List<Object?>,
    settlements: json['settlements'] as List<Object?>,
  );

  Map<String, dynamic> toJson() => {
    'myParticipantId': myParticipantId,
    'participants': participants,
    'balances': balances,
    'suggestions': suggestions,
    'expenses': expenses,
    'settlements': settlements,
  };
}

class CreateExpenseInput {
  final String householdId;
  final String description;
  final String currency;
  final int totalMinor;
  final String splitMode;
  final String payerUserId;
  final List<Object?> shares;
  const CreateExpenseInput({
    required this.householdId,
    required this.description,
    required this.currency,
    required this.totalMinor,
    required this.splitMode,
    required this.payerUserId,
    required this.shares,
  });

  factory CreateExpenseInput.fromJson(Map<String, dynamic> json) => CreateExpenseInput(
    householdId: json['householdId'] as String,
    description: json['description'] as String,
    currency: json['currency'] as String,
    totalMinor: json['totalMinor'] as int,
    splitMode: json['splitMode'] as String,
    payerUserId: json['payerUserId'] as String,
    shares: json['shares'] as List<Object?>,
  );

  Map<String, dynamic> toJson() => {
    'householdId': householdId,
    'description': description,
    'currency': currency,
    'totalMinor': totalMinor,
    'splitMode': splitMode,
    'payerUserId': payerUserId,
    'shares': shares,
  };
}

class CreateExpenseResult {
  final String status;
  final String expenseId;
  const CreateExpenseResult({
    required this.status,
    required this.expenseId,
  });

  factory CreateExpenseResult.fromJson(Map<String, dynamic> json) => CreateExpenseResult(
    status: json['status'] as String,
    expenseId: json['expenseId'] as String,
  );

  Map<String, dynamic> toJson() => {
    'status': status,
    'expenseId': expenseId,
  };
}

class UpdateExpenseInput {
  final String householdId;
  final String expenseId;
  final int expectedVersion;
  final String reason;
  final String? description;
  final int? totalMinor;
  final bool? voidExpense;
  const UpdateExpenseInput({
    required this.householdId,
    required this.expenseId,
    required this.expectedVersion,
    required this.reason,
    this.description,
    this.totalMinor,
    this.voidExpense,
  });

  factory UpdateExpenseInput.fromJson(Map<String, dynamic> json) => UpdateExpenseInput(
    householdId: json['householdId'] as String,
    expenseId: json['expenseId'] as String,
    expectedVersion: json['expectedVersion'] as int,
    reason: json['reason'] as String,
    description: json['description'] as String?,
    totalMinor: json['totalMinor'] as int?,
    voidExpense: json['voidExpense'] as bool?,
  );

  Map<String, dynamic> toJson() => {
    'householdId': householdId,
    'expenseId': expenseId,
    'expectedVersion': expectedVersion,
    'reason': reason,
    'description': description,
    'totalMinor': totalMinor,
    'voidExpense': voidExpense,
  };
}

class UploadReceiptInput {
  final String householdId;
  final String expenseId;
  final String contentType;
  final String bytesBase64;
  const UploadReceiptInput({
    required this.householdId,
    required this.expenseId,
    required this.contentType,
    required this.bytesBase64,
  });

  factory UploadReceiptInput.fromJson(Map<String, dynamic> json) => UploadReceiptInput(
    householdId: json['householdId'] as String,
    expenseId: json['expenseId'] as String,
    contentType: json['contentType'] as String,
    bytesBase64: json['bytesBase64'] as String,
  );

  Map<String, dynamic> toJson() => {
    'householdId': householdId,
    'expenseId': expenseId,
    'contentType': contentType,
    'bytesBase64': bytesBase64,
  };
}

class UploadReceiptResult {
  final String status;
  final String fileId;
  final int slot;
  const UploadReceiptResult({
    required this.status,
    required this.fileId,
    required this.slot,
  });

  factory UploadReceiptResult.fromJson(Map<String, dynamic> json) => UploadReceiptResult(
    status: json['status'] as String,
    fileId: json['fileId'] as String,
    slot: json['slot'] as int,
  );

  Map<String, dynamic> toJson() => {
    'status': status,
    'fileId': fileId,
    'slot': slot,
  };
}

class ReadReceiptInput {
  final String householdId;
  final String fileId;
  const ReadReceiptInput({
    required this.householdId,
    required this.fileId,
  });

  factory ReadReceiptInput.fromJson(Map<String, dynamic> json) => ReadReceiptInput(
    householdId: json['householdId'] as String,
    fileId: json['fileId'] as String,
  );

  Map<String, dynamic> toJson() => {
    'householdId': householdId,
    'fileId': fileId,
  };
}

class ReadReceiptResponse {
  final String contentType;
  final String bytesBase64;
  const ReadReceiptResponse({
    required this.contentType,
    required this.bytesBase64,
  });

  factory ReadReceiptResponse.fromJson(Map<String, dynamic> json) => ReadReceiptResponse(
    contentType: json['contentType'] as String,
    bytesBase64: json['bytesBase64'] as String,
  );

  Map<String, dynamic> toJson() => {
    'contentType': contentType,
    'bytesBase64': bytesBase64,
  };
}

class ReportSettlementInput {
  final String householdId;
  final String currency;
  final String toParticipantId;
  final int amountMinor;
  const ReportSettlementInput({
    required this.householdId,
    required this.currency,
    required this.toParticipantId,
    required this.amountMinor,
  });

  factory ReportSettlementInput.fromJson(Map<String, dynamic> json) => ReportSettlementInput(
    householdId: json['householdId'] as String,
    currency: json['currency'] as String,
    toParticipantId: json['toParticipantId'] as String,
    amountMinor: json['amountMinor'] as int,
  );

  Map<String, dynamic> toJson() => {
    'householdId': householdId,
    'currency': currency,
    'toParticipantId': toParticipantId,
    'amountMinor': amountMinor,
  };
}

class ReportSettlementResult {
  final String status;
  final String settlementId;
  const ReportSettlementResult({
    required this.status,
    required this.settlementId,
  });

  factory ReportSettlementResult.fromJson(Map<String, dynamic> json) => ReportSettlementResult(
    status: json['status'] as String,
    settlementId: json['settlementId'] as String,
  );

  Map<String, dynamic> toJson() => {
    'status': status,
    'settlementId': settlementId,
  };
}

class ResolveSettlementInput {
  final String householdId;
  final String settlementId;
  final String action;
  const ResolveSettlementInput({
    required this.householdId,
    required this.settlementId,
    required this.action,
  });

  factory ResolveSettlementInput.fromJson(Map<String, dynamic> json) => ResolveSettlementInput(
    householdId: json['householdId'] as String,
    settlementId: json['settlementId'] as String,
    action: json['action'] as String,
  );

  Map<String, dynamic> toJson() => {
    'householdId': householdId,
    'settlementId': settlementId,
    'action': action,
  };
}

class PersonalPaymentCasesResponse {
  final List<Object?> cases;
  const PersonalPaymentCasesResponse({
    required this.cases,
  });

  factory PersonalPaymentCasesResponse.fromJson(Map<String, dynamic> json) => PersonalPaymentCasesResponse(
    cases: json['cases'] as List<Object?>,
  );

  Map<String, dynamic> toJson() => {
    'cases': cases,
  };
}

class PersonalPaymentCaseActionInput {
  final String householdId;
  final String action;
  final String? settlementId;
  final String? currency;
  final String? counterpartyParticipantId;
  final int? amountMinor;
  const PersonalPaymentCaseActionInput({
    required this.householdId,
    required this.action,
    this.settlementId,
    this.currency,
    this.counterpartyParticipantId,
    this.amountMinor,
  });

  factory PersonalPaymentCaseActionInput.fromJson(Map<String, dynamic> json) => PersonalPaymentCaseActionInput(
    householdId: json['householdId'] as String,
    action: json['action'] as String,
    settlementId: json['settlementId'] as String?,
    currency: json['currency'] as String?,
    counterpartyParticipantId: json['counterpartyParticipantId'] as String?,
    amountMinor: json['amountMinor'] as int?,
  );

  Map<String, dynamic> toJson() => {
    'householdId': householdId,
    'action': action,
    'settlementId': settlementId,
    'currency': currency,
    'counterpartyParticipantId': counterpartyParticipantId,
    'amountMinor': amountMinor,
  };
}

class PresenceListResponse {
  final List<Object?> members;
  const PresenceListResponse({
    required this.members,
  });

  factory PresenceListResponse.fromJson(Map<String, dynamic> json) => PresenceListResponse(
    members: json['members'] as List<Object?>,
  );

  Map<String, dynamic> toJson() => {
    'members': members,
  };
}

class SetPresenceInput {
  final String householdId;
  final String status;
  final String? source;
  final String? deviceId;
  final int? sequence;
  const SetPresenceInput({
    required this.householdId,
    required this.status,
    this.source,
    this.deviceId,
    this.sequence,
  });

  factory SetPresenceInput.fromJson(Map<String, dynamic> json) => SetPresenceInput(
    householdId: json['householdId'] as String,
    status: json['status'] as String,
    source: json['source'] as String?,
    deviceId: json['deviceId'] as String?,
    sequence: json['sequence'] as int?,
  );

  Map<String, dynamic> toJson() => {
    'householdId': householdId,
    'status': status,
    'source': source,
    'deviceId': deviceId,
    'sequence': sequence,
  };
}

class NotificationPreferencesResponse {
  final bool pushEnabled;
  final bool emailEnabled;
  final List<String> categories;
  const NotificationPreferencesResponse({
    required this.pushEnabled,
    required this.emailEnabled,
    required this.categories,
  });

  factory NotificationPreferencesResponse.fromJson(Map<String, dynamic> json) => NotificationPreferencesResponse(
    pushEnabled: json['pushEnabled'] as bool,
    emailEnabled: json['emailEnabled'] as bool,
    categories: (json['categories'] as List<dynamic>).cast<String>(),
  );

  Map<String, dynamic> toJson() => {
    'pushEnabled': pushEnabled,
    'emailEnabled': emailEnabled,
    'categories': categories,
  };
}

class SaveNotificationPreferencesInput {
  final String householdId;
  final bool pushEnabled;
  final bool emailEnabled;
  final List<String> categories;
  const SaveNotificationPreferencesInput({
    required this.householdId,
    required this.pushEnabled,
    required this.emailEnabled,
    required this.categories,
  });

  factory SaveNotificationPreferencesInput.fromJson(Map<String, dynamic> json) => SaveNotificationPreferencesInput(
    householdId: json['householdId'] as String,
    pushEnabled: json['pushEnabled'] as bool,
    emailEnabled: json['emailEnabled'] as bool,
    categories: (json['categories'] as List<dynamic>).cast<String>(),
  );

  Map<String, dynamic> toJson() => {
    'householdId': householdId,
    'pushEnabled': pushEnabled,
    'emailEnabled': emailEnabled,
    'categories': categories,
  };
}

class RegisterDeviceInput {
  final String deviceId;
  final String platform;
  final String pushToken;
  final String? activeHouseholdId;
  const RegisterDeviceInput({
    required this.deviceId,
    required this.platform,
    required this.pushToken,
    this.activeHouseholdId,
  });

  factory RegisterDeviceInput.fromJson(Map<String, dynamic> json) => RegisterDeviceInput(
    deviceId: json['deviceId'] as String,
    platform: json['platform'] as String,
    pushToken: json['pushToken'] as String,
    activeHouseholdId: json['activeHouseholdId'] as String?,
  );

  Map<String, dynamic> toJson() => {
    'deviceId': deviceId,
    'platform': platform,
    'pushToken': pushToken,
    'activeHouseholdId': activeHouseholdId,
  };
}

class UserProfileResponse {
  final String userId;
  final String displayName;
  const UserProfileResponse({
    required this.userId,
    required this.displayName,
  });

  factory UserProfileResponse.fromJson(Map<String, dynamic> json) => UserProfileResponse(
    userId: json['userId'] as String,
    displayName: json['displayName'] as String,
  );

  Map<String, dynamic> toJson() => {
    'userId': userId,
    'displayName': displayName,
  };
}

class UpdateProfileInput {
  final String displayName;
  const UpdateProfileInput({
    required this.displayName,
  });

  factory UpdateProfileInput.fromJson(Map<String, dynamic> json) => UpdateProfileInput(
    displayName: json['displayName'] as String,
  );

  Map<String, dynamic> toJson() => {
    'displayName': displayName,
  };
}

class DeletionRequestResponse {
  final String status;
  final List<Object?> blockingHouseholds;
  const DeletionRequestResponse({
    required this.status,
    required this.blockingHouseholds,
  });

  factory DeletionRequestResponse.fromJson(Map<String, dynamic> json) => DeletionRequestResponse(
    status: json['status'] as String,
    blockingHouseholds: json['blockingHouseholds'] as List<Object?>,
  );

  Map<String, dynamic> toJson() => {
    'status': status,
    'blockingHouseholds': blockingHouseholds,
  };
}

class MyCasesResponse {
  final List<Object?> cases;
  const MyCasesResponse({
    required this.cases,
  });

  factory MyCasesResponse.fromJson(Map<String, dynamic> json) => MyCasesResponse(
    cases: json['cases'] as List<Object?>,
  );

  Map<String, dynamic> toJson() => {
    'cases': cases,
  };
}

class SubmitCaseInput {
  final String kind;
  final String summary;
  final String? householdId;
  final String? evidenceRef;
  const SubmitCaseInput({
    required this.kind,
    required this.summary,
    this.householdId,
    this.evidenceRef,
  });

  factory SubmitCaseInput.fromJson(Map<String, dynamic> json) => SubmitCaseInput(
    kind: json['kind'] as String,
    summary: json['summary'] as String,
    householdId: json['householdId'] as String?,
    evidenceRef: json['evidenceRef'] as String?,
  );

  Map<String, dynamic> toJson() => {
    'kind': kind,
    'summary': summary,
    'householdId': householdId,
    'evidenceRef': evidenceRef,
  };
}

class SubmitCaseResult {
  final String status;
  final String caseId;
  const SubmitCaseResult({
    required this.status,
    required this.caseId,
  });

  factory SubmitCaseResult.fromJson(Map<String, dynamic> json) => SubmitCaseResult(
    status: json['status'] as String,
    caseId: json['caseId'] as String,
  );

  Map<String, dynamic> toJson() => {
    'status': status,
    'caseId': caseId,
  };
}

class ClientErrorInput {
  final String screen;
  final String appVersion;
  final String deviceClass;
  final String message;
  final String? householdId;
  const ClientErrorInput({
    required this.screen,
    required this.appVersion,
    required this.deviceClass,
    required this.message,
    this.householdId,
  });

  factory ClientErrorInput.fromJson(Map<String, dynamic> json) => ClientErrorInput(
    screen: json['screen'] as String,
    appVersion: json['appVersion'] as String,
    deviceClass: json['deviceClass'] as String,
    message: json['message'] as String,
    householdId: json['householdId'] as String?,
  );

  Map<String, dynamic> toJson() => {
    'screen': screen,
    'appVersion': appVersion,
    'deviceClass': deviceClass,
    'message': message,
    'householdId': householdId,
  };
}

class ClientErrorResult {
  final String status;
  final String id;
  const ClientErrorResult({
    required this.status,
    required this.id,
  });

  factory ClientErrorResult.fromJson(Map<String, dynamic> json) => ClientErrorResult(
    status: json['status'] as String,
    id: json['id'] as String,
  );

  Map<String, dynamic> toJson() => {
    'status': status,
    'id': id,
  };
}

class OperatorCasesResponse {
  final List<Object?> cases;
  final List<Object?> errors;
  const OperatorCasesResponse({
    required this.cases,
    required this.errors,
  });

  factory OperatorCasesResponse.fromJson(Map<String, dynamic> json) => OperatorCasesResponse(
    cases: json['cases'] as List<Object?>,
    errors: json['errors'] as List<Object?>,
  );

  Map<String, dynamic> toJson() => {
    'cases': cases,
    'errors': errors,
  };
}

class OperatorResolveInput {
  final String kind;
  final String id;
  final String? note;
  const OperatorResolveInput({
    required this.kind,
    required this.id,
    this.note,
  });

  factory OperatorResolveInput.fromJson(Map<String, dynamic> json) => OperatorResolveInput(
    kind: json['kind'] as String,
    id: json['id'] as String,
    note: json['note'] as String?,
  );

  Map<String, dynamic> toJson() => {
    'kind': kind,
    'id': id,
    'note': note,
  };
}

class RotaApiClient {
  final Uri origin;
  final Future<String?> Function() tokenProvider;
  final http.Client _client;

  RotaApiClient({
    required this.origin,
    required this.tokenProvider,
    http.Client? client,
  }) : _client = client ?? http.Client();

  Future<Map<String, dynamic>> _request(
    String method,
    String path, {
    Map<String, dynamic>? body,
    String? idempotencyKey,
    bool authenticated = true,
  }) async {
    final uri = origin.resolve(path);
    final req = http.Request(method, uri)..followRedirects = false;
    if (idempotencyKey != null) req.headers['Idempotency-Key'] = idempotencyKey;
    if (authenticated) {
      final token = await tokenProvider();
      if (token != null && token.isNotEmpty) {
        req.headers['Authorization'] = 'Bearer $token';
      }
    }
    if (body != null) {
      req.headers['Content-Type'] = 'application/json';
      req.bodyBytes = utf8.encode(jsonEncode(body));
    }
    final streamed = await _client.send(req).timeout(const Duration(seconds: 12));
    final bytes = await streamed.stream.toBytes().timeout(const Duration(seconds: 12));
    final decoded = jsonDecode(utf8.decode(bytes)) as Map<String, dynamic>;
    if (streamed.statusCode < 200 || streamed.statusCode >= 300) {
      final err = (decoded['error'] as Map<String, dynamic>?) ?? const <String, dynamic>{};
      throw ApiException(
        statusCode: streamed.statusCode,
        code: (err['code'] as String?) ?? 'HTTP_ERROR',
        message: (err['message'] as String?) ?? 'Request failed.',
        requestId: (err['requestId'] as String?) ?? '',
      );
    }
    return decoded;
  }

  Future<HealthResponse> getHealth() async {
    final data = await _request('GET', '/api/v1/health', authenticated: false);
    return HealthResponse.fromJson(data);
  }

  Future<AppConfigResponse> getAppConfig() async {
    final data = await _request('GET', '/api/v1/config', authenticated: false);
    return AppConfigResponse.fromJson(data);
  }

  Future<BootstrapResponse> getMyBootstrap() async {
    final data = await _request('GET', '/api/v1/me/bootstrap', authenticated: true);
    return BootstrapResponse.fromJson(data);
  }

  Future<CreateHouseholdResponse> createHousehold(CreateHouseholdRequest input, String idempotencyKey) async {
    final data = await _request('POST', '/api/v1/households', body: input.toJson(), idempotencyKey: idempotencyKey, authenticated: true);
    return CreateHouseholdResponse.fromJson(data);
  }

  Future<AdmissionResult> issueInvitation(IssueInvitationRequest input) async {
    final data = await _request('POST', '/api/v1/invitations', body: input.toJson(), authenticated: true);
    return AdmissionResult.fromJson(data);
  }

  Future<AdmissionResult> requestAdmission(JoinRequestInput input) async {
    final data = await _request('POST', '/api/v1/join-requests', body: input.toJson(), authenticated: true);
    return AdmissionResult.fromJson(data);
  }

  Future<JoinRequestsResponse> listJoinRequests(HouseholdInput input) async {
    final data = await _request('POST', '/api/v1/join-requests/list', body: input.toJson(), authenticated: true);
    return JoinRequestsResponse.fromJson(data);
  }

  Future<AdmissionResult> approveAdmission(ApproveRequestInput input) async {
    final data = await _request('POST', '/api/v1/join-requests/approve', body: input.toJson(), authenticated: true);
    return AdmissionResult.fromJson(data);
  }

  Future<AdmissionResult> declineAdmission(ApproveRequestInput input) async {
    final data = await _request('POST', '/api/v1/join-requests/decline', body: input.toJson(), authenticated: true);
    return AdmissionResult.fromJson(data);
  }

  Future<MyJoinRequestsResponse> listMyJoinRequests() async {
    final data = await _request('GET', '/api/v1/me/join-requests', authenticated: true);
    return MyJoinRequestsResponse.fromJson(data);
  }

  Future<AdmissionResult> cancelJoinRequest(CancelJoinRequestInput input) async {
    final data = await _request('POST', '/api/v1/join-requests/cancel', body: input.toJson(), authenticated: true);
    return AdmissionResult.fromJson(data);
  }

  Future<InvitationsResponse> listInvitations(HouseholdInput input) async {
    final data = await _request('POST', '/api/v1/invitations/list', body: input.toJson(), authenticated: true);
    return InvitationsResponse.fromJson(data);
  }

  Future<AdmissionResult> revokeInvitation(RevokeInvitationInput input) async {
    final data = await _request('POST', '/api/v1/invitations/revoke', body: input.toJson(), authenticated: true);
    return AdmissionResult.fromJson(data);
  }

  Future<BlockedApplicantsResponse> listBlockedApplicants(HouseholdInput input) async {
    final data = await _request('POST', '/api/v1/blocks/list', body: input.toJson(), authenticated: true);
    return BlockedApplicantsResponse.fromJson(data);
  }

  Future<AdmissionResult> blockApplicant(BlockApplicantInput input) async {
    final data = await _request('POST', '/api/v1/blocks/add', body: input.toJson(), authenticated: true);
    return AdmissionResult.fromJson(data);
  }

  Future<AdmissionResult> unblockApplicant(BlockApplicantInput input) async {
    final data = await _request('POST', '/api/v1/blocks/lift', body: input.toJson(), authenticated: true);
    return AdmissionResult.fromJson(data);
  }

  Future<HouseholdOverviewResponse> getHouseholdOverview(HouseholdInput input) async {
    final data = await _request('POST', '/api/v1/households/overview', body: input.toJson(), authenticated: true);
    return HouseholdOverviewResponse.fromJson(data);
  }

  Future<HouseholdSettingsResponse> updateHouseholdSettings(UpdateHouseholdSettingsInput input) async {
    final data = await _request('POST', '/api/v1/households/settings', body: input.toJson(), authenticated: true);
    return HouseholdSettingsResponse.fromJson(data);
  }

  Future<AdmissionResult> setMemberRole(SetMemberRoleInput input) async {
    final data = await _request('POST', '/api/v1/households/members/role', body: input.toJson(), authenticated: true);
    return AdmissionResult.fromJson(data);
  }

  Future<AdmissionResult> removeMember(MemberActionInput input) async {
    final data = await _request('POST', '/api/v1/households/members/remove', body: input.toJson(), authenticated: true);
    return AdmissionResult.fromJson(data);
  }

  Future<OwnershipOfferResult> offerOwnership(MemberActionInput input) async {
    final data = await _request('POST', '/api/v1/households/transfers/offer', body: input.toJson(), authenticated: true);
    return OwnershipOfferResult.fromJson(data);
  }

  Future<AdmissionResult> cancelOwnershipOffer(TransferActionInput input) async {
    final data = await _request('POST', '/api/v1/households/transfers/cancel', body: input.toJson(), authenticated: true);
    return AdmissionResult.fromJson(data);
  }

  Future<AdmissionResult> declineOwnershipOffer(TransferActionInput input) async {
    final data = await _request('POST', '/api/v1/households/transfers/decline', body: input.toJson(), authenticated: true);
    return AdmissionResult.fromJson(data);
  }

  Future<AdmissionResult> acceptOwnershipOffer(TransferActionInput input) async {
    final data = await _request('POST', '/api/v1/households/transfers/accept', body: input.toJson(), authenticated: true);
    return AdmissionResult.fromJson(data);
  }

  Future<AdmissionResult> leaveHousehold(HouseholdInput input) async {
    final data = await _request('POST', '/api/v1/households/leave', body: input.toJson(), authenticated: true);
    return AdmissionResult.fromJson(data);
  }

  Future<AdmissionResult> closeHousehold(HouseholdInput input) async {
    final data = await _request('POST', '/api/v1/households/close', body: input.toJson(), authenticated: true);
    return AdmissionResult.fromJson(data);
  }

  Future<WeekViewResponse> getWeekView(WeekViewInput input) async {
    final data = await _request('POST', '/api/v1/work/week', body: input.toJson(), authenticated: true);
    return WeekViewResponse.fromJson(data);
  }

  Future<CalendarViewResponse> getCalendarView(CalendarViewInput input) async {
    final data = await _request('POST', '/api/v1/work/calendar', body: input.toJson(), authenticated: true);
    return CalendarViewResponse.fromJson(data);
  }

  Future<ChoresListResponse> listChores(HouseholdInput input) async {
    final data = await _request('POST', '/api/v1/chores/list', body: input.toJson(), authenticated: true);
    return ChoresListResponse.fromJson(data);
  }

  Future<CreateChoreResult> createChore(CreateChoreInput input) async {
    final data = await _request('POST', '/api/v1/chores/create', body: input.toJson(), authenticated: true);
    return CreateChoreResult.fromJson(data);
  }

  Future<AdmissionResult> updateChore(UpdateChoreInput input) async {
    final data = await _request('POST', '/api/v1/chores/update', body: input.toJson(), authenticated: true);
    return AdmissionResult.fromJson(data);
  }

  Future<AdmissionResult> archiveChore(ArchiveChoreInput input) async {
    final data = await _request('POST', '/api/v1/chores/archive', body: input.toJson(), authenticated: true);
    return AdmissionResult.fromJson(data);
  }

  Future<CreateTaskResult> createTask(CreateTaskInput input) async {
    final data = await _request('POST', '/api/v1/tasks/create', body: input.toJson(), authenticated: true);
    return CreateTaskResult.fromJson(data);
  }

  Future<AdmissionResult> updateTask(UpdateTaskInput input) async {
    final data = await _request('POST', '/api/v1/tasks/update', body: input.toJson(), authenticated: true);
    return AdmissionResult.fromJson(data);
  }

  Future<AdmissionResult> completeJob(JobActionInput input) async {
    final data = await _request('POST', '/api/v1/jobs/complete', body: input.toJson(), authenticated: true);
    return AdmissionResult.fromJson(data);
  }

  Future<AdmissionResult> reopenJob(JobActionInput input) async {
    final data = await _request('POST', '/api/v1/jobs/reopen', body: input.toJson(), authenticated: true);
    return AdmissionResult.fromJson(data);
  }

  Future<AdmissionResult> claimJob(JobActionInput input) async {
    final data = await _request('POST', '/api/v1/jobs/claim', body: input.toJson(), authenticated: true);
    return AdmissionResult.fromJson(data);
  }

  Future<RequestSwapResult> requestSwap(RequestSwapInput input) async {
    final data = await _request('POST', '/api/v1/swaps/request', body: input.toJson(), authenticated: true);
    return RequestSwapResult.fromJson(data);
  }

  Future<AdmissionResult> resolveSwap(ResolveSwapInput input) async {
    final data = await _request('POST', '/api/v1/swaps/resolve', body: input.toJson(), authenticated: true);
    return AdmissionResult.fromJson(data);
  }

  Future<SetBreakResult> setMyBreak(SetBreakInput input) async {
    final data = await _request('POST', '/api/v1/breaks/set', body: input.toJson(), authenticated: true);
    return SetBreakResult.fromJson(data);
  }

  Future<AdmissionResult> endMyBreak(HouseholdInput input) async {
    final data = await _request('POST', '/api/v1/breaks/end', body: input.toJson(), authenticated: true);
    return AdmissionResult.fromJson(data);
  }

  Future<TogetherFeedResponse> getTogetherFeed(HouseholdInput input) async {
    final data = await _request('POST', '/api/v1/together/feed', body: input.toJson(), authenticated: true);
    return TogetherFeedResponse.fromJson(data);
  }

  Future<AdmissionResult> toggleReaction(ToggleReactionInput input) async {
    final data = await _request('POST', '/api/v1/together/reactions/toggle', body: input.toJson(), authenticated: true);
    return AdmissionResult.fromJson(data);
  }

  Future<ShoppingListResponse> listShopping(HouseholdInput input) async {
    final data = await _request('POST', '/api/v1/shopping/list', body: input.toJson(), authenticated: true);
    return ShoppingListResponse.fromJson(data);
  }

  Future<AddShoppingResult> addShoppingItem(AddShoppingInput input) async {
    final data = await _request('POST', '/api/v1/shopping/add', body: input.toJson(), authenticated: true);
    return AddShoppingResult.fromJson(data);
  }

  Future<AdmissionResult> buyShoppingItem(ShoppingItemActionInput input) async {
    final data = await _request('POST', '/api/v1/shopping/buy', body: input.toJson(), authenticated: true);
    return AdmissionResult.fromJson(data);
  }

  Future<ClearShoppingResult> clearPurchasedShopping(ClearShoppingInput input) async {
    final data = await _request('POST', '/api/v1/shopping/clear', body: input.toJson(), authenticated: true);
    return ClearShoppingResult.fromJson(data);
  }

  Future<FlatInfoListResponse> listFlatInfo(HouseholdInput input) async {
    final data = await _request('POST', '/api/v1/info/list', body: input.toJson(), authenticated: true);
    return FlatInfoListResponse.fromJson(data);
  }

  Future<SaveFlatInfoResult> saveFlatInfo(SaveFlatInfoInput input) async {
    final data = await _request('POST', '/api/v1/info/save', body: input.toJson(), authenticated: true);
    return SaveFlatInfoResult.fromJson(data);
  }

  Future<AdmissionResult> deleteFlatInfo(InfoItemActionInput input) async {
    final data = await _request('POST', '/api/v1/info/delete', body: input.toJson(), authenticated: true);
    return AdmissionResult.fromJson(data);
  }

  Future<RevealWifiResponse> revealWifiSecret(InfoItemActionInput input) async {
    final data = await _request('POST', '/api/v1/info/reveal', body: input.toJson(), authenticated: true);
    return RevealWifiResponse.fromJson(data);
  }

  Future<MoneySummaryResponse> getMoneySummary(HouseholdInput input) async {
    final data = await _request('POST', '/api/v1/money/summary', body: input.toJson(), authenticated: true);
    return MoneySummaryResponse.fromJson(data);
  }

  Future<CreateExpenseResult> createExpense(CreateExpenseInput input) async {
    final data = await _request('POST', '/api/v1/money/expenses/create', body: input.toJson(), authenticated: true);
    return CreateExpenseResult.fromJson(data);
  }

  Future<AdmissionResult> updateOrVoidExpense(UpdateExpenseInput input) async {
    final data = await _request('POST', '/api/v1/money/expenses/update', body: input.toJson(), authenticated: true);
    return AdmissionResult.fromJson(data);
  }

  Future<UploadReceiptResult> uploadReceipt(UploadReceiptInput input) async {
    final data = await _request('POST', '/api/v1/money/receipts/upload', body: input.toJson(), authenticated: true);
    return UploadReceiptResult.fromJson(data);
  }

  Future<ReadReceiptResponse> readReceipt(ReadReceiptInput input) async {
    final data = await _request('POST', '/api/v1/money/receipts/read', body: input.toJson(), authenticated: true);
    return ReadReceiptResponse.fromJson(data);
  }

  Future<ReportSettlementResult> reportSettlement(ReportSettlementInput input) async {
    final data = await _request('POST', '/api/v1/money/settlements/report', body: input.toJson(), authenticated: true);
    return ReportSettlementResult.fromJson(data);
  }

  Future<AdmissionResult> resolveSettlement(ResolveSettlementInput input) async {
    final data = await _request('POST', '/api/v1/money/settlements/resolve', body: input.toJson(), authenticated: true);
    return AdmissionResult.fromJson(data);
  }

  Future<PersonalPaymentCasesResponse> listPersonalPaymentCases() async {
    final data = await _request('GET', '/api/v1/me/payment-cases', authenticated: true);
    return PersonalPaymentCasesResponse.fromJson(data);
  }

  Future<AdmissionResult> actOnPersonalPaymentCase(PersonalPaymentCaseActionInput input) async {
    final data = await _request('POST', '/api/v1/me/payment-cases/act', body: input.toJson(), authenticated: true);
    return AdmissionResult.fromJson(data);
  }

  Future<PresenceListResponse> listPresence(HouseholdInput input) async {
    final data = await _request('POST', '/api/v1/presence/list', body: input.toJson(), authenticated: true);
    return PresenceListResponse.fromJson(data);
  }

  Future<AdmissionResult> setPresence(SetPresenceInput input) async {
    final data = await _request('POST', '/api/v1/presence/set', body: input.toJson(), authenticated: true);
    return AdmissionResult.fromJson(data);
  }

  Future<NotificationPreferencesResponse> getNotificationPreferences(HouseholdInput input) async {
    final data = await _request('POST', '/api/v1/notifications/preferences/get', body: input.toJson(), authenticated: true);
    return NotificationPreferencesResponse.fromJson(data);
  }

  Future<AdmissionResult> saveNotificationPreferences(SaveNotificationPreferencesInput input) async {
    final data = await _request('POST', '/api/v1/notifications/preferences/save', body: input.toJson(), authenticated: true);
    return AdmissionResult.fromJson(data);
  }

  Future<AdmissionResult> registerDevice(RegisterDeviceInput input) async {
    final data = await _request('POST', '/api/v1/me/devices/register', body: input.toJson(), authenticated: true);
    return AdmissionResult.fromJson(data);
  }

  Future<UserProfileResponse> getMyProfile() async {
    final data = await _request('GET', '/api/v1/me/profile', authenticated: true);
    return UserProfileResponse.fromJson(data);
  }

  Future<AdmissionResult> updateMyProfile(UpdateProfileInput input) async {
    final data = await _request('POST', '/api/v1/me/profile', body: input.toJson(), authenticated: true);
    return AdmissionResult.fromJson(data);
  }

  Future<DeletionRequestResponse> requestAccountDeletion() async {
    final data = await _request('POST', '/api/v1/me/deletion-request', authenticated: true);
    return DeletionRequestResponse.fromJson(data);
  }

  Future<MyCasesResponse> listMyCases() async {
    final data = await _request('GET', '/api/v1/me/cases', authenticated: true);
    return MyCasesResponse.fromJson(data);
  }

  Future<SubmitCaseResult> submitCase(SubmitCaseInput input) async {
    final data = await _request('POST', '/api/v1/me/cases/submit', body: input.toJson(), authenticated: true);
    return SubmitCaseResult.fromJson(data);
  }

  Future<ClientErrorResult> reportClientError(ClientErrorInput input) async {
    final data = await _request('POST', '/api/v1/errors/report', body: input.toJson(), authenticated: true);
    return ClientErrorResult.fromJson(data);
  }

  Future<OperatorCasesResponse> getOperatorCases() async {
    final data = await _request('GET', '/api/v1/admin/cases', authenticated: true);
    return OperatorCasesResponse.fromJson(data);
  }

  Future<AdmissionResult> resolveOperatorItem(OperatorResolveInput input) async {
    final data = await _request('POST', '/api/v1/admin/cases/resolve', body: input.toJson(), authenticated: true);
    return AdmissionResult.fromJson(data);
  }

  Future<OperatorSummaryResponse> getOperatorSummary() async {
    final data = await _request('GET', '/api/v1/admin/summary', authenticated: true);
    return OperatorSummaryResponse.fromJson(data);
  }

  Future<UnsubscribeResponse> unsubscribeEmail(UnsubscribeRequest input) async {
    final data = await _request('POST', '/api/v1/me/email/unsubscribe', body: input.toJson(), authenticated: false);
    return UnsubscribeResponse.fromJson(data);
  }

}
