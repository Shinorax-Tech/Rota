import 'package:material_ui/material_ui.dart';

import '../core/api/api_client.g.dart';
import 'account_screens.dart';
import 'admission.dart';
import 'household_governance.dart';

/// Flat menu combining admission, governance, flat info (with Wi-Fi reveal), presence, and notifications.
class FlatMenuScreen extends StatefulWidget {
  const FlatMenuScreen({
    super.key,
    required this.client,
    required this.householdId,
    required this.householdName,
    required this.role,
    required this.userId,
    this.invitationOrigin,
    required this.onSwitchHousehold,
    required this.onAccessEnded,
    required this.onOverviewChanged,
  });

  final RotaApiClient client;
  final String householdId;
  final String householdName;
  final String role;
  final String userId;
  final Uri? invitationOrigin;
  final VoidCallback onSwitchHousehold;
  final VoidCallback onAccessEnded;
  final VoidCallback onOverviewChanged;

  @override
  State<FlatMenuScreen> createState() => _FlatMenuScreenState();
}

class _FlatMenuScreenState extends State<FlatMenuScreen> {
  final Map<String, String> _revealedSecrets = {};
  List<Map<String, dynamic>> _infoItems = [];
  List<Map<String, dynamic>> _presence = [];
  bool _pushEnabled = true;
  bool _emailEnabled = false;
  Set<String> _categories = {
    'chores',
    'swaps',
    'joins',
    'reactions',
    'shopping',
    'money',
    'members',
    'completion',
  };
  String? _message;

  @override
  void initState() {
    super.initState();
    _loadExtras();
  }

  Future<void> _loadExtras() async {
    try {
      final input = HouseholdInput(householdId: widget.householdId);
      final info = await widget.client.listFlatInfo(input);
      final pres = await widget.client.listPresence(input);
      final prefs = await widget.client.getNotificationPreferences(input);
      if (!mounted) return;
      setState(() {
        _infoItems = info.items
            .map((i) => Map<String, dynamic>.from(i as Map))
            .toList();
        _presence = pres.members
            .map((m) => Map<String, dynamic>.from(m as Map))
            .toList();
        _pushEnabled = prefs.pushEnabled;
        _emailEnabled = prefs.emailEnabled;
        _categories = prefs.categories.toSet();
      });
    } on ApiException catch (e) {
      if (e.statusCode == 403 || e.statusCode == 404) {
        widget.onAccessEnded();
        return;
      }
      if (mounted) setState(() => _message = e.message);
    } catch (_) {
      // Optional menu subsections.
    }
  }

  Future<void> _addInfoDialog() async {
    var kind = 'note';
    final titleCtrl = TextEditingController();
    final bodyCtrl = TextEditingController();
    final ssidCtrl = TextEditingController();
    final secretCtrl = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setLocal) => AlertDialog(
          title: const Text('Add flat info'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                DropdownButtonFormField<String>(
                  initialValue: kind,
                  items: const [
                    DropdownMenuItem(value: 'note', child: Text('Note')),
                    DropdownMenuItem(value: 'contact', child: Text('Contact')),
                    DropdownMenuItem(value: 'wifi', child: Text('Wi-Fi')),
                  ],
                  onChanged: (v) {
                    if (v != null) setLocal(() => kind = v);
                  },
                ),
                TextField(
                  controller: titleCtrl,
                  decoration: const InputDecoration(labelText: 'Title'),
                ),
                if (kind == 'wifi') ...[
                  TextField(
                    controller: ssidCtrl,
                    decoration: const InputDecoration(
                      labelText: 'Network name (SSID)',
                    ),
                  ),
                  TextField(
                    controller: secretCtrl,
                    obscureText: true,
                    decoration: const InputDecoration(labelText: 'Password'),
                  ),
                ] else
                  TextField(
                    controller: bodyCtrl,
                    decoration: const InputDecoration(labelText: 'Details'),
                  ),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(ctx).pop(false),
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed: () => Navigator.of(ctx).pop(true),
              child: const Text('Save'),
            ),
          ],
        ),
      ),
    );
    if (ok == true && titleCtrl.text.trim().isNotEmpty) {
      await widget.client.saveFlatInfo(
        SaveFlatInfoInput(
          householdId: widget.householdId,
          kind: kind,
          title: titleCtrl.text.trim(),
          body: bodyCtrl.text.trim(),
          wifiSsid: ssidCtrl.text.trim(),
          wifiSecret: kind == 'wifi' ? secretCtrl.text : null,
        ),
      );
      await _loadExtras();
    }
    titleCtrl.dispose();
    bodyCtrl.dispose();
    ssidCtrl.dispose();
    secretCtrl.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text('${widget.householdName} · Menu'),
        actions: [
          TextButton(
            onPressed: () {
              Navigator.of(context).pop();
              widget.onSwitchHousehold();
            },
            child: const Text('Switch flat'),
          ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (_message != null) Text(_message!),
          Text('Presence', style: Theme.of(context).textTheme.titleMedium),
          Wrap(
            spacing: 8,
            children: [
              for (final s in [
                ('home', 'Home'),
                ('out', 'Out'),
                ('on_the_way', 'On the way'),
                ('hidden', 'Hidden'),
              ])
                ActionChip(
                  label: Text(s.$2),
                  onPressed: () async {
                    await widget.client.setPresence(
                      SetPresenceInput(
                        householdId: widget.householdId,
                        status: s.$1,
                        source: 'manual',
                      ),
                    );
                    await _loadExtras();
                  },
                ),
            ],
          ),
          for (final m in _presence)
            ListTile(
              dense: true,
              title: Text(m['userId'] as String),
              trailing: Text(m['status'] as String),
            ),
          const Divider(height: 24),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text('Flat info', style: Theme.of(context).textTheme.titleMedium),
              TextButton.icon(
                onPressed: _addInfoDialog,
                icon: const Icon(Icons.add),
                label: const Text('Add'),
              ),
            ],
          ),
          for (final item in _infoItems)
            Builder(
              builder: (context) {
                final id = item['id'] as String;
                final kind = item['kind'] as String;
                final revealed = _revealedSecrets[id];
                return Card(
                  child: ListTile(
                    title: Text('${item['title']} ($kind)'),
                    subtitle: Text(
                      kind == 'wifi'
                          ? 'SSID: ${item['wifiSsid']} · ${revealed ?? 'Password hidden'}'
                          : (item['body'] as String? ?? ''),
                    ),
                    trailing: Wrap(
                      spacing: 4,
                      children: [
                        if (kind == 'wifi')
                          TextButton(
                            onPressed: () async {
                              if (revealed != null) {
                                setState(() => _revealedSecrets.remove(id));
                              } else {
                                final sec = await widget.client
                                    .revealWifiSecret(
                                      InfoItemActionInput(
                                        householdId: widget.householdId,
                                        itemId: id,
                                      ),
                                    );
                                if (mounted) {
                                  setState(
                                    () =>
                                        _revealedSecrets[id] = sec.wifiSecret,
                                  );
                                }
                              }
                            },
                            child: Text(revealed != null ? 'Hide' : 'Reveal'),
                          ),
                        TextButton(
                          onPressed: () async {
                            await widget.client.deleteFlatInfo(
                              InfoItemActionInput(
                                householdId: widget.householdId,
                                itemId: id,
                              ),
                            );
                            await _loadExtras();
                          },
                          child: const Text('Delete'),
                        ),
                      ],
                    ),
                  ),
                );
              },
            ),
          const Divider(height: 24),
          Text(
            'Notification preferences',
            style: Theme.of(context).textTheme.titleMedium,
          ),
          SwitchListTile(
            title: const Text('Push notifications'),
            value: _pushEnabled,
            onChanged: (v) async {
              setState(() => _pushEnabled = v);
              await widget.client.saveNotificationPreferences(
                SaveNotificationPreferencesInput(
                  householdId: widget.householdId,
                  pushEnabled: _pushEnabled,
                  emailEnabled: _emailEnabled,
                  categories: _categories.toList(),
                ),
              );
            },
          ),
          SwitchListTile(
            title: const Text('Email notifications'),
            value: _emailEnabled,
            onChanged: (v) async {
              setState(() => _emailEnabled = v);
              await widget.client.saveNotificationPreferences(
                SaveNotificationPreferencesInput(
                  householdId: widget.householdId,
                  pushEnabled: _pushEnabled,
                  emailEnabled: _emailEnabled,
                  categories: _categories.toList(),
                ),
              );
            },
          ),
          const Divider(height: 24),
          ListTile(
            leading: const Icon(Icons.person_outline),
            title: const Text('Account, privacy & payment cases'),
            onTap: () => Navigator.of(context).push(
              MaterialPageRoute<void>(
                builder: (_) => AccountAndCasesScreen(
                  client: widget.client,
                  onRefreshBootstrap: widget.onOverviewChanged,
                ),
              ),
            ),
          ),
          ListTile(
            leading: const Icon(Icons.help_outline),
            title: const Text('Replay welcome tour'),
            onTap: () => Navigator.of(context).push(
              MaterialPageRoute<void>(builder: (_) => const WelcomeTourScreen()),
            ),
          ),
          const Divider(height: 24),
          HouseholdAdmission(
            client: widget.client,
            householdId: widget.householdId,
            role: widget.role,
            invitationOrigin: widget.invitationOrigin,
            onAccessEnded: () {
              Navigator.of(context).pop();
              widget.onAccessEnded();
            },
          ),
          HouseholdGovernance(
            client: widget.client,
            householdId: widget.householdId,
            onAccessEnded: () {
              Navigator.of(context).pop();
              widget.onAccessEnded();
            },
            onOverviewChanged: widget.onOverviewChanged,
          ),
        ],
      ),
    );
  }
}
