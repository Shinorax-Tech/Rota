import 'dart:math';

import 'package:material_ui/material_ui.dart';
import 'package:share_plus/share_plus.dart';
import '../core/api/api_client.g.dart';
import 'invitation_link.dart';

class JoinHousehold extends StatefulWidget {
  const JoinHousehold({
    super.key,
    required this.client,
    required this.onBack,
    this.invitation,
    this.invitationOrigin,
    this.loadRequestsOnInit = false,
  });
  final RotaApiClient client;
  final VoidCallback onBack;
  final String? invitation;
  final Uri? invitationOrigin;
  final bool loadRequestsOnInit;
  @override
  State<JoinHousehold> createState() => _JoinHouseholdState();
}

class _JoinHouseholdState extends State<JoinHousehold> {
  final token = TextEditingController();
  bool busy = false;
  String? message;
  List<Object?> myRequests = [];

  @override
  void initState() {
    super.initState();
    token.text = widget.invitation ?? '';
    if (widget.loadRequestsOnInit) {
      _loadRequests();
    }
  }

  Future<void> _loadRequests() async {
    try {
      final result = await widget.client.listMyJoinRequests();
      if (mounted) setState(() => myRequests = result.requests);
    } catch (_) {
      // Optional status list; submission remains usable even if refresh fails.
    }
  }

  @override
  void dispose() {
    token.dispose();
    super.dispose();
  }

  Future<void> submit() async {
    setState(() {
      busy = true;
      message = null;
    });
    try {
      final entered = token.text.trim();
      final uri = Uri.tryParse(entered);
      final credential = uri == null
          ? entered
          : invitationFromRoute(uri, widget.invitationOrigin) ?? entered;
      await widget.client.requestAdmission(JoinRequestInput(token: credential));
      if (mounted)
        setState(
          () => message = 'Request sent. An owner or admin must approve it.',
        );
    } catch (_) {
      if (mounted)
        setState(
          () => message =
              'Invitation unavailable or connection failed. Check the invitation and try again.',
        );
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> cancelRequest(String requestId) async {
    setState(() {
      busy = true;
      message = null;
    });
    try {
      await widget.client.cancelJoinRequest(
        CancelJoinRequestInput(requestId: requestId),
      );
      await _loadRequests();
      if (mounted) setState(() => message = 'Request cancelled.');
    } catch (_) {
      if (mounted) setState(() => message = 'Could not cancel request.');
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => ListView(
    shrinkWrap: true,
    children: [
      Text('Request to join', style: Theme.of(context).textTheme.headlineSmall),
      TextField(
        controller: token,
        enabled: !busy,
        decoration: const InputDecoration(labelText: 'Invitation'),
      ),
      if (message != null) Text(message!),
      FilledButton(
        onPressed: busy ? null : submit,
        child: const Text('Request access'),
      ),
      TextButton(
        onPressed: busy ? null : _loadRequests,
        child: const Text('My join requests'),
      ),
      if (myRequests.isNotEmpty) ...[
        const SizedBox(height: 12),
        const Text('Your join requests'),
        for (final value in myRequests)
          Builder(
            builder: (context) {
              final item = Map<String, dynamic>.from(value as Map);
              final state = item['state'] as String;
              return ListTile(
                contentPadding: EdgeInsets.zero,
                title: Text('Household ${item['householdId']}'),
                subtitle: Text('Status: $state'),
                trailing: state == 'pending'
                    ? TextButton(
                        onPressed: busy
                            ? null
                            : () => cancelRequest(item['id'] as String),
                        child: const Text('Cancel request'),
                      )
                    : null,
              );
            },
          ),
      ],
      TextButton(
        onPressed: busy ? null : widget.onBack,
        child: const Text('Back'),
      ),
    ],
  );
}

class HouseholdAdmission extends StatefulWidget {
  const HouseholdAdmission({
    super.key,
    required this.client,
    required this.householdId,
    required this.role,
    this.invitationOrigin,
    this.onAccessEnded,
  });
  final RotaApiClient client;
  final String householdId;
  final String role;
  final Uri? invitationOrigin;
  final VoidCallback? onAccessEnded;
  @override
  State<HouseholdAdmission> createState() => _HouseholdAdmissionState();
}

class _HouseholdAdmissionState extends State<HouseholdAdmission> {
  final days = TextEditingController(text: '7');
  final limit = TextEditingController(text: '10');
  IssueInvitationRequest? intent;
  String? invitation;
  String? message;
  List<Object?> requests = [];
  List<Object?> invitations = [];
  List<Object?> blocks = [];
  bool busy = false;
  @override
  void initState() {
    super.initState();
    if (widget.role == 'owner' || widget.role == 'admin') refresh();
  }

  @override
  void dispose() {
    days.dispose();
    limit.dispose();
    super.dispose();
  }

  Future<void> refresh() async {
    try {
      final result = await widget.client.listJoinRequests(
        HouseholdInput(householdId: widget.householdId),
      );
      if (mounted) setState(() => requests = result.requests);
    } on ApiException catch (error) {
      if (error.statusCode == 403 || error.statusCode == 404) {
        widget.onAccessEnded?.call();
        return;
      }
      if (mounted) setState(() => message = 'Could not load requests.');
    } catch (_) {
      if (mounted) setState(() => message = 'Could not load requests.');
    }
    try {
      final inv = await widget.client.listInvitations(
        HouseholdInput(householdId: widget.householdId),
      );
      if (mounted) setState(() => invitations = inv.invitations);
    } catch (_) {
      // Optional reviewer details; keep primary pending requests intact.
    }
    try {
      final blocked = await widget.client.listBlockedApplicants(
        HouseholdInput(householdId: widget.householdId),
      );
      if (mounted) setState(() => blocks = blocked.blocks);
    } catch (_) {
      // Optional reviewer details.
    }
  }

  Future<void> issue() async {
    if (intent == null) {
      final duration = int.tryParse(days.text);
      final max = int.tryParse(limit.text);
      if (duration == null ||
          duration < 1 ||
          duration > 365 ||
          max == null ||
          max < 2 ||
          max > 1000) {
        setState(
          () => message = 'Enter 1–365 days and a limit of 2–1000 members.',
        );
        return;
      }
      final random = Random.secure();
      final token = List.generate(
        32,
        (_) => random.nextInt(256).toRadixString(16).padLeft(2, '0'),
      ).join();
      intent = IssueInvitationRequest(
        householdId: widget.householdId,
        token: token,
        expiresAt:
            DateTime.now().toUtc().millisecondsSinceEpoch ~/ 1000 +
            duration * 86400,
        memberLimit: max,
      );
    }
    setState(() {
      busy = true;
      message = null;
    });
    try {
      await widget.client.issueInvitation(intent!);
      if (mounted) setState(() => invitation = intent!.token);
      await refresh();
    } catch (_) {
      if (mounted)
        setState(
          () => message =
              'Could not confirm the invitation. Retry the same request.',
        );
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> approve(String id) async {
    setState(() {
      busy = true;
      message = null;
    });
    try {
      await widget.client.approveAdmission(
        ApproveRequestInput(householdId: widget.householdId, requestId: id),
      );
      await refresh();
    } on ApiException catch (error) {
      if (error.statusCode == 403 || error.statusCode == 404) {
        widget.onAccessEnded?.call();
        return;
      }
      if (mounted)
        setState(
          () => message =
              'Could not approve. Refresh requests and check capacity.',
        );
    } catch (_) {
      if (mounted)
        setState(
          () => message =
              'Could not approve. Refresh requests and check capacity.',
        );
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> decline(String id) async {
    setState(() {
      busy = true;
      message = null;
    });
    try {
      await widget.client.declineAdmission(
        ApproveRequestInput(householdId: widget.householdId, requestId: id),
      );
      await refresh();
    } catch (_) {
      if (mounted) setState(() => message = 'Could not decline request.');
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> block(String userId) async {
    setState(() {
      busy = true;
      message = null;
    });
    try {
      await widget.client.blockApplicant(
        BlockApplicantInput(householdId: widget.householdId, userId: userId),
      );
      await refresh();
    } catch (_) {
      if (mounted) setState(() => message = 'Could not block applicant.');
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> unblock(String userId) async {
    setState(() {
      busy = true;
      message = null;
    });
    try {
      await widget.client.unblockApplicant(
        BlockApplicantInput(householdId: widget.householdId, userId: userId),
      );
      await refresh();
    } catch (_) {
      if (mounted) setState(() => message = 'Could not remove block.');
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> revokeInvite(String inviteId) async {
    setState(() {
      busy = true;
      message = null;
    });
    try {
      await widget.client.revokeInvitation(
        RevokeInvitationInput(
          householdId: widget.householdId,
          inviteId: inviteId,
        ),
      );
      if (mounted) {
        invitation = null;
        intent = null;
      }
      await refresh();
    } catch (_) {
      if (mounted) setState(() => message = 'Could not revoke invitation.');
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    mainAxisSize: MainAxisSize.min,
    children: [
      if (widget.role == 'owner') ...[
        TextField(
          controller: days,
          enabled: !busy && intent == null,
          keyboardType: TextInputType.number,
          decoration: const InputDecoration(
            labelText: 'Invitation valid for days (1–365)',
          ),
        ),
        TextField(
          controller: limit,
          enabled: !busy && intent == null,
          keyboardType: TextInputType.number,
          decoration: const InputDecoration(
            labelText: 'Household member limit (2–1000)',
          ),
        ),
        if (invitation == null)
          FilledButton(
            onPressed: busy ? null : issue,
            child: Text(
              intent == null ? 'Create invitation' : 'Retry invitation',
            ),
          ),
        if (invitation != null) ...[
          const Text('Share this invitation. Approval is required.'),
          SelectableText(
            widget.invitationOrigin == null
                ? invitation!
                : invitationUrl(
                    widget.invitationOrigin!,
                    invitation!,
                  ).toString(),
          ),
          if (widget.invitationOrigin != null)
            Builder(
              builder: (context) => TextButton(
                onPressed: () async {
                  final box = context.findRenderObject() as RenderBox?;
                  try {
                    await SharePlus.instance.share(
                      ShareParams(
                        text: invitationUrl(
                          widget.invitationOrigin!,
                          invitation!,
                        ).toString(),
                        sharePositionOrigin: box == null
                            ? null
                            : box.localToGlobal(Offset.zero) & box.size,
                      ),
                    );
                  } catch (_) {
                    if (mounted)
                      setState(
                        () => message =
                            'Could not open sharing. Copy the invitation link instead.',
                      );
                  }
                },
                child: const Text('Share invitation'),
              ),
            ),
        ],
      ],
      if (widget.role == 'owner' || widget.role == 'admin') ...[
        const Text('Pending requests'),
        for (final value in requests)
          Builder(
            builder: (context) {
              final item = Map<String, dynamic>.from(value as Map);
              return ListTile(
                contentPadding: EdgeInsets.zero,
                title: Text('Applicant ${item['applicantId']}'),
                trailing: Wrap(
                  spacing: 4,
                  children: [
                    TextButton(
                      onPressed: busy
                          ? null
                          : () => approve(item['id'] as String),
                      child: const Text('Approve'),
                    ),
                    TextButton(
                      onPressed: busy
                          ? null
                          : () => decline(item['id'] as String),
                      child: const Text('Decline'),
                    ),
                    TextButton(
                      onPressed: busy
                          ? null
                          : () => block(item['applicantId'] as String),
                      child: const Text('Block'),
                    ),
                  ],
                ),
              );
            },
          ),
        if (invitations.isNotEmpty) ...[
          const Text('Active invitations'),
          for (final value in invitations)
            Builder(
              builder: (context) {
                final item = Map<String, dynamic>.from(value as Map);
                return ListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text('Invitation ${item['id']}'),
                  subtitle: Text('Kind: ${item['kind']}'),
                  trailing: TextButton(
                    onPressed: busy
                        ? null
                        : () => revokeInvite(item['id'] as String),
                    child: const Text('Revoke'),
                  ),
                );
              },
            ),
        ],
        if (blocks.isNotEmpty) ...[
          const Text('Blocked applicants'),
          for (final value in blocks)
            Builder(
              builder: (context) {
                final item = Map<String, dynamic>.from(value as Map);
                return ListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text('Blocked ${item['userId']}'),
                  trailing: TextButton(
                    onPressed: busy
                        ? null
                        : () => unblock(item['userId'] as String),
                    child: const Text('Unblock'),
                  ),
                );
              },
            ),
        ],
        TextButton(
          onPressed: busy ? null : refresh,
          child: const Text('Refresh requests'),
        ),
      ],
      if (message != null) Text(message!),
    ],
  );
}
