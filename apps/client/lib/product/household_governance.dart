import 'package:material_ui/material_ui.dart';

import '../core/api/api_client.g.dart';

/// Displays household members, roles, settings, ownership transfer, and departure controls.
class HouseholdGovernance extends StatefulWidget {
  const HouseholdGovernance({
    super.key,
    required this.client,
    required this.householdId,
    required this.onAccessEnded,
    required this.onOverviewChanged,
  });

  final RotaApiClient client;
  final String householdId;
  final VoidCallback onAccessEnded;
  final VoidCallback onOverviewChanged;

  @override
  State<HouseholdGovernance> createState() => _HouseholdGovernanceState();
}

class _HouseholdGovernanceState extends State<HouseholdGovernance> {
  final _name = TextEditingController();
  final _zone = TextEditingController();
  HouseholdOverviewResponse? _overview;
  bool _loading = true;
  bool _busy = false;
  String? _message;
  int _generation = 0;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void didUpdateWidget(covariant HouseholdGovernance oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.householdId != widget.householdId) {
      _generation++;
      _overview = null;
      _message = null;
      _load();
    }
  }

  @override
  void dispose() {
    _name.dispose();
    _zone.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    final gen = _generation;
    setState(() {
      _loading = true;
      _message = null;
    });
    try {
      final overview = await widget.client.getHouseholdOverview(
        HouseholdInput(householdId: widget.householdId),
      );
      if (!mounted || gen != _generation) return;
      _name.text = overview.name;
      _zone.text = overview.timeZone;
      setState(() {
        _overview = overview;
        _loading = false;
      });
    } on ApiException catch (error) {
      if (!mounted || gen != _generation) return;
      if (error.statusCode == 403 || error.statusCode == 404) {
        setState(() => _loading = false);
        widget.onAccessEnded();
        return;
      }
      setState(() {
        _loading = false;
        _message = error.message;
      });
    } catch (_) {
      if (!mounted || gen != _generation) return;
      setState(() {
        _loading = false;
        _message = 'Could not load household details.';
      });
    }
  }

  Future<bool> _confirm(String title, String body, String actionLabel) async {
    final result = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(title),
        content: Text(body),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.of(context).pop(true),
            child: Text(actionLabel),
          ),
        ],
      ),
    );
    return result == true;
  }

  Future<void> _runAction(
    Future<void> Function() action, {
    bool endsAccess = false,
  }) async {
    final gen = _generation;
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      await action();
      if (!mounted || gen != _generation) return;
      if (endsAccess) {
        widget.onAccessEnded();
        return;
      }
      widget.onOverviewChanged();
      await _load();
    } on ApiException catch (error) {
      if (!mounted || gen != _generation) return;
      if (error.statusCode == 403 || error.statusCode == 404) {
        setState(() => _loading = false);
        widget.onAccessEnded();
        return;
      }
      setState(() => _message = error.message);
    } catch (_) {
      if (!mounted || gen != _generation) return;
      setState(() => _message = 'Action failed. Refresh and try again.');
    } finally {
      if (mounted && gen == _generation) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return const Padding(
        padding: EdgeInsets.symmetric(vertical: 16),
        child: Center(child: CircularProgressIndicator()),
      );
    }
    final overview = _overview;
    if (overview == null) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (_message != null) Text(_message!),
          TextButton(onPressed: _load, child: const Text('Retry')),
        ],
      );
    }

    final isOwner = overview.role == 'owner';
    final isReviewer = isOwner || overview.role == 'admin';
    final members = overview.members
        .map((m) => Map<String, dynamic>.from(m as Map))
        .toList();
    final offers = overview.ownershipOffers
        .map((o) => Map<String, dynamic>.from(o as Map))
        .toList();
    final pendingOffer = offers.isEmpty ? null : offers.first;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: [
        const Divider(height: 24),
        Text(
          'Household settings',
          style: Theme.of(context).textTheme.titleMedium,
        ),
        TextField(
          controller: _name,
          enabled: !_busy && isReviewer,
          decoration: const InputDecoration(labelText: 'Household name'),
        ),
        TextField(
          controller: _zone,
          enabled: !_busy && isReviewer,
          decoration: const InputDecoration(labelText: 'Time zone'),
        ),
        if (isReviewer)
          FilledButton(
            onPressed: _busy
                ? null
                : () => _runAction(() async {
                    await widget.client.updateHouseholdSettings(
                      UpdateHouseholdSettingsInput(
                        householdId: widget.householdId,
                        name: _name.text.trim(),
                        timeZone: _zone.text.trim(),
                        expectedVersion: overview.version,
                      ),
                    );
                  }),
            child: const Text('Save settings'),
          ),
        if (pendingOffer != null) ...[
          const SizedBox(height: 12),
          Text(
            'Ownership transfer',
            style: Theme.of(context).textTheme.titleMedium,
          ),
          if (pendingOffer['toMembershipId'] == overview.membershipId) ...[
            const Text('You have been offered ownership of this household.'),
            Row(
              children: [
                FilledButton(
                  onPressed: _busy
                      ? null
                      : () async {
                          if (!await _confirm(
                            'Accept ownership?',
                            'You will become the sole owner and the current owner will become a member.',
                            'Accept ownership',
                          )) {
                            return;
                          }
                          await _runAction(
                            () => widget.client.acceptOwnershipOffer(
                              TransferActionInput(
                                householdId: widget.householdId,
                                offerId: pendingOffer['id'] as String,
                              ),
                            ),
                          );
                        },
                  child: const Text('Accept ownership'),
                ),
                TextButton(
                  onPressed: _busy
                      ? null
                      : () => _runAction(
                          () => widget.client.declineOwnershipOffer(
                            TransferActionInput(
                              householdId: widget.householdId,
                              offerId: pendingOffer['id'] as String,
                            ),
                          ),
                        ),
                  child: const Text('Decline offer'),
                ),
              ],
            ),
          ] else ...[
            Text(
              'Pending transfer to ${pendingOffer['toMembershipId']}.',
            ),
            if (isOwner)
              TextButton(
                onPressed: _busy
                    ? null
                    : () => _runAction(
                        () => widget.client.cancelOwnershipOffer(
                          TransferActionInput(
                            householdId: widget.householdId,
                            offerId: pendingOffer['id'] as String,
                          ),
                        ),
                      ),
                child: const Text('Cancel transfer offer'),
              ),
          ],
        ],
        const SizedBox(height: 12),
        Text('Members', style: Theme.of(context).textTheme.titleMedium),
        for (final member in members)
          Builder(
            builder: (context) {
              final membershipId = member['membershipId'] as String;
              final userId = member['userId'] as String;
              final role = member['role'] as String;
              final isSelf = membershipId == overview.membershipId;
              return ListTile(
                contentPadding: EdgeInsets.zero,
                title: Text(isSelf ? '$userId (You)' : userId),
                subtitle: Text(role),
                trailing: Wrap(
                  spacing: 4,
                  children: [
                    if (isOwner && !isSelf && role == 'member')
                      TextButton(
                        onPressed: _busy
                            ? null
                            : () async {
                                if (!await _confirm(
                                  'Promote to admin?',
                                  '$userId will be able to review requests and edit household settings.',
                                  'Promote',
                                )) {
                                  return;
                                }
                                await _runAction(
                                  () => widget.client.setMemberRole(
                                    SetMemberRoleInput(
                                      householdId: widget.householdId,
                                      membershipId: membershipId,
                                      role: 'admin',
                                    ),
                                  ),
                                );
                              },
                        child: const Text('Make admin'),
                      ),
                    if (isOwner && !isSelf && role == 'admin')
                      TextButton(
                        onPressed: _busy
                            ? null
                            : () async {
                                if (!await _confirm(
                                  'Demote admin?',
                                  '$userId will become an ordinary member.',
                                  'Demote',
                                )) {
                                  return;
                                }
                                await _runAction(
                                  () => widget.client.setMemberRole(
                                    SetMemberRoleInput(
                                      householdId: widget.householdId,
                                      membershipId: membershipId,
                                      role: 'member',
                                    ),
                                  ),
                                );
                              },
                        child: const Text('Demote'),
                      ),
                    if (isOwner && !isSelf)
                      TextButton(
                        onPressed: _busy
                            ? null
                            : () async {
                                if (!await _confirm(
                                  'Offer ownership?',
                                  'If $userId accepts, they become owner and you become an ordinary member.',
                                  'Offer ownership',
                                )) {
                                  return;
                                }
                                await _runAction(
                                  () => widget.client.offerOwnership(
                                    MemberActionInput(
                                      householdId: widget.householdId,
                                      membershipId: membershipId,
                                    ),
                                  ),
                                );
                              },
                        child: const Text('Transfer'),
                      ),
                    if (isReviewer && !isSelf && role == 'member')
                      TextButton(
                        onPressed: _busy
                            ? null
                            : () async {
                                if (!await _confirm(
                                  'Remove member?',
                                  '$userId will immediately lose access to ${overview.name}.',
                                  'Remove',
                                )) {
                                  return;
                                }
                                await _runAction(
                                  () => widget.client.removeMember(
                                    MemberActionInput(
                                      householdId: widget.householdId,
                                      membershipId: membershipId,
                                    ),
                                  ),
                                );
                              },
                        child: const Text('Remove'),
                      ),
                  ],
                ),
              );
            },
          ),
        const SizedBox(height: 12),
        if (!isOwner)
          TextButton(
            onPressed: _busy
                ? null
                : () async {
                    if (!await _confirm(
                      'Leave household?',
                      'You will immediately lose access to ${overview.name}.',
                      'Leave',
                    )) {
                      return;
                    }
                    await _runAction(
                      () => widget.client.leaveHousehold(
                        HouseholdInput(householdId: widget.householdId),
                      ),
                      endsAccess: true,
                    );
                  },
            child: const Text('Leave household'),
          ),
        if (isOwner)
          TextButton(
            onPressed: _busy
                ? null
                : () async {
                    if (!await _confirm(
                      'Close household?',
                      'This ends all memberships, revokes invitations, and permanently closes ${overview.name}.',
                      'Close household',
                    )) {
                      return;
                    }
                    await _runAction(
                      () => widget.client.closeHousehold(
                        HouseholdInput(householdId: widget.householdId),
                      ),
                      endsAccess: true,
                    );
                  },
            child: const Text('Close household'),
          ),
        if (_message != null) Text(_message!),
      ],
    );
  }
}
