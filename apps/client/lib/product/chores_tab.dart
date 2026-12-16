import 'package:material_ui/material_ui.dart';

import '../core/api/api_client.g.dart';

class ChoresTab extends StatefulWidget {
  const ChoresTab({
    super.key,
    required this.client,
    required this.householdId,
    required this.userId,
    required this.onAccessEnded,
  });

  final RotaApiClient client;
  final String householdId;
  final String userId;
  final VoidCallback onAccessEnded;

  @override
  State<ChoresTab> createState() => _ChoresTabState();
}

class _ChoresTabState extends State<ChoresTab> {
  List<Map<String, dynamic>> _chores = [];
  List<Map<String, dynamic>> _breaks = [];
  List<String> _members = [];
  bool _loading = true;
  bool _busy = false;
  String? _message;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void didUpdateWidget(covariant ChoresTab oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.householdId != widget.householdId) _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _message = null;
    });
    try {
      final choresRes = await widget.client.listChores(
        HouseholdInput(householdId: widget.householdId),
      );
      final overview = await widget.client.getHouseholdOverview(
        HouseholdInput(householdId: widget.householdId),
      );
      if (!mounted) return;
      setState(() {
        _chores = choresRes.chores
            .map((c) => Map<String, dynamic>.from(c as Map))
            .toList();
        _breaks = choresRes.breaks
            .map((b) => Map<String, dynamic>.from(b as Map))
            .toList();
        _members = overview.members
            .map((m) => (m as Map)['userId'] as String)
            .toList();
        _loading = false;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      if (e.statusCode == 403 || e.statusCode == 404) {
        widget.onAccessEnded();
        return;
      }
      setState(() {
        _loading = false;
        _message = e.message;
      });
    } catch (_) {
      if (mounted) {
        setState(() {
          _loading = false;
          _message = 'Could not load chores.';
        });
      }
    }
  }

  Future<void> _createChoreDialog() async {
    final titleCtrl = TextEditingController();
    final intervalCtrl = TextEditingController(text: '1');
    final anchorCtrl = TextEditingController(
      text: DateTime.now().toUtc().toIso8601String().substring(0, 10),
    );
    var scheduleKind = 'weekly';
    var unit = 'week';
    final excluded = <String>{};

    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setLocal) => AlertDialog(
          title: const Text('New recurring chore'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(
                  controller: titleCtrl,
                  decoration: const InputDecoration(labelText: 'Chore title'),
                ),
                DropdownButtonFormField<String>(
                  initialValue: scheduleKind,
                  decoration: const InputDecoration(labelText: 'Repeat'),
                  items: const [
                    DropdownMenuItem(value: 'weekly', child: Text('Weekly')),
                    DropdownMenuItem(
                      value: 'fortnightly',
                      child: Text('Fortnightly'),
                    ),
                    DropdownMenuItem(value: 'monthly', child: Text('Monthly')),
                    DropdownMenuItem(value: 'custom', child: Text('Custom')),
                  ],
                  onChanged: (v) {
                    if (v == null) return;
                    setLocal(() {
                      scheduleKind = v;
                      if (v == 'monthly') unit = 'month';
                      if (v == 'weekly' || v == 'fortnightly') unit = 'week';
                    });
                  },
                ),
                if (scheduleKind == 'custom') ...[
                  TextField(
                    controller: intervalCtrl,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(labelText: 'Every N'),
                  ),
                  DropdownButtonFormField<String>(
                    initialValue: unit,
                    decoration: const InputDecoration(labelText: 'Unit'),
                    items: const [
                      DropdownMenuItem(value: 'day', child: Text('Days')),
                      DropdownMenuItem(value: 'week', child: Text('Weeks')),
                      DropdownMenuItem(value: 'month', child: Text('Months')),
                    ],
                    onChanged: (v) {
                      if (v != null) setLocal(() => unit = v);
                    },
                  ),
                ],
                TextField(
                  controller: anchorCtrl,
                  decoration: const InputDecoration(
                    labelText: 'First due date (YYYY-MM-DD)',
                  ),
                ),
                const SizedBox(height: 8),
                const Align(
                  alignment: Alignment.centerLeft,
                  child: Text('Exclude members (optional):'),
                ),
                for (final memberId in _members)
                  CheckboxListTile(
                    dense: true,
                    value: excluded.contains(memberId),
                    title: Text(memberId),
                    onChanged: (checked) => setLocal(() {
                      if (checked == true) {
                        excluded.add(memberId);
                      } else {
                        excluded.remove(memberId);
                      }
                    }),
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
              child: const Text('Create'),
            ),
          ],
        ),
      ),
    );
    if (ok == true && titleCtrl.text.trim().isNotEmpty && _members.isNotEmpty) {
      setState(() => _busy = true);
      try {
        await widget.client.createChore(
          CreateChoreInput(
            householdId: widget.householdId,
            title: titleCtrl.text.trim(),
            scheduleKind: scheduleKind,
            intervalCount: int.tryParse(intervalCtrl.text) ?? 1,
            unit: unit,
            anchorDate: anchorCtrl.text.trim(),
            roster: _members,
            excluded: excluded.toList(),
          ),
        );
        await _load();
      } on ApiException catch (e) {
        if (mounted) setState(() => _message = e.message);
      } finally {
        if (mounted) setState(() => _busy = false);
      }
    }
    titleCtrl.dispose();
    intervalCtrl.dispose();
    anchorCtrl.dispose();
  }

  Future<void> _setBreakDialog() async {
    final today = DateTime.now().toUtc().toIso8601String().substring(0, 10);
    final startCtrl = TextEditingController(text: today);
    final endCtrl = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('My break'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: startCtrl,
              decoration: const InputDecoration(
                labelText: 'Start date (YYYY-MM-DD)',
              ),
            ),
            TextField(
              controller: endCtrl,
              decoration: const InputDecoration(
                labelText: 'End date (optional, YYYY-MM-DD)',
              ),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.of(ctx).pop(true),
            child: const Text('Save break'),
          ),
        ],
      ),
    );
    if (ok == true) {
      setState(() => _busy = true);
      try {
        await widget.client.setMyBreak(
          SetBreakInput(
            householdId: widget.householdId,
            startDate: startCtrl.text.trim(),
            endDate: endCtrl.text.trim().isEmpty ? null : endCtrl.text.trim(),
          ),
        );
        await _load();
      } on ApiException catch (e) {
        if (mounted) setState(() => _message = e.message);
      } finally {
        if (mounted) setState(() => _busy = false);
      }
    }
    startCtrl.dispose();
    endCtrl.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) return const Center(child: CircularProgressIndicator());
    final myBreak = _breaks
        .where((b) => b['userId'] == widget.userId)
        .firstOrNull;
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text('Chores', style: Theme.of(context).textTheme.titleLarge),
            FilledButton.icon(
              onPressed: _busy ? null : _createChoreDialog,
              icon: const Icon(Icons.add),
              label: const Text('New chore'),
            ),
          ],
        ),
        Card(
          child: ListTile(
            title: const Text('My break'),
            subtitle: Text(
              myBreak == null
                  ? 'Not on break'
                  : 'From ${myBreak['startDate']} ${myBreak['endDate'] == null ? '(open-ended)' : 'to ${myBreak['endDate']}'}',
            ),
            trailing: Wrap(
              spacing: 4,
              children: [
                TextButton(
                  onPressed: _busy ? null : _setBreakDialog,
                  child: const Text('Set'),
                ),
                if (myBreak != null)
                  TextButton(
                    onPressed: _busy
                        ? null
                        : () async {
                            await widget.client.endMyBreak(
                              HouseholdInput(householdId: widget.householdId),
                            );
                            await _load();
                          },
                    child: const Text('Return'),
                  ),
              ],
            ),
          ),
        ),
        if (_message != null) Text(_message!),
        if (_chores.isEmpty)
          const Padding(
            padding: EdgeInsets.symmetric(vertical: 16),
            child: Text('No recurring chores yet. Tap New chore to start.'),
          ),
        for (final chore in _chores)
          Card(
            child: ListTile(
              title: Text(chore['title'] as String),
              subtitle: Text(
                '${chore['scheduleKind']} · Every ${chore['intervalCount']} ${chore['unit']}(s) · Roster: ${(chore['roster'] as List).join(', ')}',
              ),
              trailing: TextButton(
                onPressed: _busy
                    ? null
                    : () async {
                        await widget.client.archiveChore(
                          ArchiveChoreInput(
                            householdId: widget.householdId,
                            choreId: chore['id'] as String,
                          ),
                        );
                        await _load();
                      },
                child: const Text('Archive'),
              ),
            ),
          ),
      ],
    );
  }
}
