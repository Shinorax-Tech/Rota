import 'package:material_ui/material_ui.dart';

import '../core/api/api_client.g.dart';

/// Account profile, personal former-member payment cases, privacy/support cases, and deletion checks (A04–A09, B6).
class AccountAndCasesScreen extends StatefulWidget {
  const AccountAndCasesScreen({
    super.key,
    required this.client,
    required this.onRefreshBootstrap,
  });

  final RotaApiClient client;
  final VoidCallback onRefreshBootstrap;

  @override
  State<AccountAndCasesScreen> createState() => _AccountAndCasesScreenState();
}

class _AccountAndCasesScreenState extends State<AccountAndCasesScreen> {
  final _nameCtrl = TextEditingController();
  final _caseCtrl = TextEditingController();
  var _caseKind = 'support';
  List<Map<String, dynamic>> _paymentCases = [];
  List<Map<String, dynamic>> _cases = [];
  List<Map<String, dynamic>> _blockingHouseholds = [];
  String? _statusMessage;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _nameCtrl.dispose();
    _caseCtrl.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final profile = await widget.client.getMyProfile();
      final payments = await widget.client.listPersonalPaymentCases();
      final cases = await widget.client.listMyCases();
      if (!mounted) return;
      _nameCtrl.text = profile.displayName;
      setState(() {
        _paymentCases = payments.cases
            .map((c) => Map<String, dynamic>.from(c as Map))
            .toList();
        _cases = cases.cases
            .map((c) => Map<String, dynamic>.from(c as Map))
            .toList();
        _loading = false;
      });
    } catch (_) {
      if (mounted) {
        setState(() {
          _loading = false;
          _statusMessage = 'Could not load account details.';
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Account & Support')),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : ListView(
              padding: const EdgeInsets.all(16),
              children: [
                if (_statusMessage != null)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 12),
                    child: Text(_statusMessage!),
                  ),
                Text('Profile', style: Theme.of(context).textTheme.titleMedium),
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: _nameCtrl,
                        decoration: const InputDecoration(
                          labelText: 'Display name',
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    FilledButton(
                      onPressed: () async {
                        await widget.client.updateMyProfile(
                          UpdateProfileInput(
                            displayName: _nameCtrl.text.trim(),
                          ),
                        );
                        setState(() => _statusMessage = 'Profile saved.');
                      },
                      child: const Text('Save'),
                    ),
                  ],
                ),
                const Divider(height: 24),
                Text(
                  'Outstanding personal payment cases',
                  style: Theme.of(context).textTheme.titleMedium,
                ),
                if (_paymentCases.isEmpty)
                  const Text('No outstanding former-flat payment cases.'),
                for (final c in _paymentCases)
                  Card(
                    child: ListTile(
                      title: Text(
                        '${c['counterpartyLabel']} · ${c['currency']} ${c['amountMinor']} (${c['direction']})',
                      ),
                      subtitle: Text('State: ${c['state']}'),
                      trailing: Wrap(
                        spacing: 4,
                        children: [
                          for (final action
                              in ((c['allowedActions'] as List?) ?? const [])
                                  .cast<String>())
                            TextButton(
                              onPressed: () async {
                                await widget.client.actOnPersonalPaymentCase(
                                  PersonalPaymentCaseActionInput(
                                    householdId: c['householdId'] as String,
                                    action: action,
                                    settlementId: c['settlementId'] as String?,
                                    currency: c['currency'] as String?,
                                    counterpartyParticipantId:
                                        c['counterpartyParticipantId']
                                            as String?,
                                    amountMinor: c['amountMinor'] as int?,
                                  ),
                                );
                                await _load();
                              },
                              child: Text(action),
                            ),
                        ],
                      ),
                    ),
                  ),
                const Divider(height: 24),
                Text(
                  'Privacy & support cases',
                  style: Theme.of(context).textTheme.titleMedium,
                ),
                DropdownButtonFormField<String>(
                  initialValue: _caseKind,
                  items: const [
                    DropdownMenuItem(value: 'support', child: Text('Support')),
                    DropdownMenuItem(
                      value: 'privacy_export',
                      child: Text('Request data export'),
                    ),
                    DropdownMenuItem(
                      value: 'erasure_help',
                      child: Text('Erasure help'),
                    ),
                    DropdownMenuItem(
                      value: 'abuse',
                      child: Text('Report abuse'),
                    ),
                    DropdownMenuItem(
                      value: 'dispute',
                      child: Text('Payment/ownership dispute'),
                    ),
                  ],
                  onChanged: (v) {
                    if (v != null) setState(() => _caseKind = v);
                  },
                ),
                TextField(
                  controller: _caseCtrl,
                  decoration: const InputDecoration(labelText: 'Summary'),
                ),
                FilledButton(
                  onPressed: () async {
                    if (_caseCtrl.text.trim().isEmpty) return;
                    await widget.client.submitCase(
                      SubmitCaseInput(
                        kind: _caseKind,
                        summary: _caseCtrl.text.trim(),
                      ),
                    );
                    _caseCtrl.clear();
                    await _load();
                  },
                  child: const Text('Submit request'),
                ),
                for (final c in _cases)
                  ListTile(
                    dense: true,
                    title: Text('${c['kind']} · ${c['status']}'),
                    subtitle: Text(c['summary'] as String),
                  ),
                const Divider(height: 24),
                Text(
                  'Account deletion',
                  style: Theme.of(context).textTheme.titleMedium,
                ),
                const Text(
                  'Leave or close all active households before requesting account deletion.',
                ),
                TextButton(
                  onPressed: () async {
                    final res = await widget.client.requestAccountDeletion();
                    if (!mounted) return;
                    setState(() {
                      _blockingHouseholds = res.blockingHouseholds
                          .map((h) => Map<String, dynamic>.from(h as Map))
                          .toList();
                      _statusMessage = res.status == 'deleting'
                          ? 'Account deletion initiated.'
                          : 'Leave or close active households before deletion.';
                    });
                    widget.onRefreshBootstrap();
                  },
                  child: const Text('Request account deletion'),
                ),
                for (final h in _blockingHouseholds)
                  Text('Blocker: ${h['name']} (${h['role']})'),
              ],
            ),
    );
  }
}

/// Three-step dismissible onboarding tour (A10).
class WelcomeTourScreen extends StatefulWidget {
  const WelcomeTourScreen({super.key});

  @override
  State<WelcomeTourScreen> createState() => _WelcomeTourScreenState();
}

class _WelcomeTourScreenState extends State<WelcomeTourScreen> {
  int _step = 0;

  static const _slides = [
    (
      'Week',
      'See everything due this week, carried overdue items, and swap requests at a glance.',
    ),
    (
      'Fair turns',
      'Recurring chores rotate automatically across active housemates and skip anyone on break.',
    ),
    (
      'Together',
      'Track house score, streaks, shared shopping, flat info, and multi-currency expenses.',
    ),
  ];

  @override
  Widget build(BuildContext context) {
    final slide = _slides[_step];
    return Scaffold(
      appBar: AppBar(
        title: const Text('Welcome to Rota'),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(),
            child: const Text('Skip'),
          ),
        ],
      ),
      body: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Text(slide.$1, style: Theme.of(context).textTheme.headlineMedium),
            const SizedBox(height: 16),
            Text(slide.$2, textAlign: TextAlign.center),
            const SizedBox(height: 32),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                TextButton(
                  onPressed: _step > 0
                      ? () => setState(() => _step--)
                      : null,
                  child: const Text('Back'),
                ),
                Text('${_step + 1} / ${_slides.length}'),
                FilledButton(
                  onPressed: () {
                    if (_step < _slides.length - 1) {
                      setState(() => _step++);
                    } else {
                      Navigator.of(context).pop();
                    }
                  },
                  child: Text(_step < _slides.length - 1 ? 'Next' : 'Let’s go'),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
