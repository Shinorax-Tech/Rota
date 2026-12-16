import 'package:material_ui/material_ui.dart';

import '../core/api/api_client.g.dart';

class TogetherTab extends StatefulWidget {
  const TogetherTab({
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
  State<TogetherTab> createState() => _TogetherTabState();
}

class _TogetherTabState extends State<TogetherTab> {
  int _segment = 0; // 0=Feed, 1=Shopping, 2=Money
  TogetherFeedResponse? _feed;
  List<Map<String, dynamic>> _shopping = [];
  MoneySummaryResponse? _money;
  bool _loading = true;
  bool _busy = false;
  String? _message;
  final _shopInput = TextEditingController();

  static const _commonChips = [
    'Milk',
    'Eggs',
    'Bread',
    'Coffee',
    'Dish soap',
    'Bin bags',
  ];
  static const _emojis = ['👍', '❤️', '🎉', '👏', '✨', '🙌'];

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void didUpdateWidget(covariant TogetherTab oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.householdId != widget.householdId) _load();
  }

  @override
  void dispose() {
    _shopInput.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _message = null;
    });
    try {
      final input = HouseholdInput(householdId: widget.householdId);
      if (_segment == 0) {
        final res = await widget.client.getTogetherFeed(input);
        if (mounted) setState(() => _feed = res);
      } else if (_segment == 1) {
        final res = await widget.client.listShopping(input);
        if (mounted) {
          setState(
            () => _shopping = res.items
                .map((i) => Map<String, dynamic>.from(i as Map))
                .toList(),
          );
        }
      } else {
        final res = await widget.client.getMoneySummary(input);
        if (mounted) setState(() => _money = res);
      }
      if (mounted) setState(() => _loading = false);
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
          _message = 'Could not load Together section.';
        });
      }
    }
  }

  Future<void> _run(Future<void> Function() action) async {
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      await action();
      await _load();
    } on ApiException catch (e) {
      if (!mounted) return;
      if (e.statusCode == 403 || e.statusCode == 404) {
        widget.onAccessEnded();
        return;
      }
      setState(() => _message = e.message);
    } catch (_) {
      if (mounted) setState(() => _message = 'Action failed.');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _addExpenseDialog(MoneySummaryResponse money) async {
    final descCtrl = TextEditingController();
    final amountCtrl = TextEditingController();
    var currency = 'USD';
    var splitMode = 'equal';
    final participants = money.participants
        .map((p) => Map<String, dynamic>.from(p as Map))
        .toList();
    var payerUserId = participants.isNotEmpty
        ? participants.first['userId'] as String
        : widget.userId;
    final selectedUsers = participants
        .map((p) => p['userId'] as String)
        .toSet();
    final customCtrls = {
      for (final p in participants)
        p['userId'] as String: TextEditingController(),
    };

    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setLocal) => AlertDialog(
          title: const Text('Add expense'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(
                  controller: descCtrl,
                  decoration: const InputDecoration(labelText: 'Description'),
                ),
                TextField(
                  controller: amountCtrl,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(
                    labelText: 'Total in minor units (e.g. 1000 = 10.00)',
                  ),
                ),
                DropdownButtonFormField<String>(
                  initialValue: currency,
                  decoration: const InputDecoration(labelText: 'Currency'),
                  items: [
                    for (final c in ['USD', 'EUR', 'GBP', 'INR', 'JPY', 'KWD'])
                      DropdownMenuItem(value: c, child: Text(c)),
                  ],
                  onChanged: (v) {
                    if (v != null) setLocal(() => currency = v);
                  },
                ),
                DropdownButtonFormField<String>(
                  initialValue: payerUserId,
                  decoration: const InputDecoration(labelText: 'Paid by'),
                  items: [
                    for (final p in participants)
                      DropdownMenuItem(
                        value: p['userId'] as String,
                        child: Text(p['label'] as String),
                      ),
                  ],
                  onChanged: (v) {
                    if (v != null) setLocal(() => payerUserId = v);
                  },
                ),
                DropdownButtonFormField<String>(
                  initialValue: splitMode,
                  decoration: const InputDecoration(labelText: 'Split'),
                  items: const [
                    DropdownMenuItem(value: 'equal', child: Text('Equal')),
                    DropdownMenuItem(
                      value: 'fixed',
                      child: Text('Fixed minor units'),
                    ),
                    DropdownMenuItem(
                      value: 'percentage',
                      child: Text('Percentage (basis points, 10000=100%)'),
                    ),
                  ],
                  onChanged: (v) {
                    if (v != null) setLocal(() => splitMode = v);
                  },
                ),
                for (final p in participants)
                  Row(
                    children: [
                      Expanded(
                        child: CheckboxListTile(
                          dense: true,
                          value: selectedUsers.contains(p['userId'] as String),
                          title: Text(p['label'] as String),
                          onChanged: (checked) => setLocal(() {
                            final uid = p['userId'] as String;
                            if (checked == true) {
                              selectedUsers.add(uid);
                            } else {
                              selectedUsers.remove(uid);
                            }
                          }),
                        ),
                      ),
                      if (splitMode != 'equal' &&
                          selectedUsers.contains(p['userId'] as String))
                        SizedBox(
                          width: 90,
                          child: TextField(
                            controller: customCtrls[p['userId'] as String],
                            keyboardType: TextInputType.number,
                            decoration: InputDecoration(
                              hintText: splitMode == 'fixed' ? 'minor' : 'bp',
                            ),
                          ),
                        ),
                    ],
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

    if (ok == true) {
      final totalMinor = int.tryParse(amountCtrl.text.trim()) ?? 0;
      final shares = [
        for (final uid in selectedUsers)
          {
            'userId': uid,
            if (splitMode == 'fixed')
              'shareMinor': int.tryParse(customCtrls[uid]?.text.trim() ?? '') ?? 0,
            if (splitMode == 'percentage')
              'basisPoints':
                  int.tryParse(customCtrls[uid]?.text.trim() ?? '') ?? 0,
          },
      ];
      await _run(
        () => widget.client.createExpense(
          CreateExpenseInput(
            householdId: widget.householdId,
            description: descCtrl.text.trim(),
            currency: currency,
            totalMinor: totalMinor,
            splitMode: splitMode,
            payerUserId: payerUserId,
            shares: shares,
          ),
        ),
      );
    }
    descCtrl.dispose();
    amountCtrl.dispose();
    for (final c in customCtrls.values) {
      c.dispose();
    }
  }

  Widget _buildFeed() {
    final feed = _feed;
    if (feed == null) return const SizedBox.shrink();
    final events = feed.events
        .map((e) => Map<String, dynamic>.from(e as Map))
        .toList();
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Card(
          child: ListTile(
            title: Text(
              'House score: ${feed.scoreLabel} (${feed.houseDone}/${feed.houseTotal})',
            ),
            subtitle: Text('Your streak: ${feed.streakWeeks} week(s)'),
          ),
        ),
        if (events.isEmpty)
          const Padding(
            padding: EdgeInsets.symmetric(vertical: 16),
            child: Text('No activity yet.'),
          ),
        for (final ev in events)
          Card(
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    ev['summary'] as String,
                    style: Theme.of(context).textTheme.titleSmall,
                  ),
                  Text(
                    'By ${ev['actorUserId']}',
                    style: Theme.of(context).textTheme.bodySmall,
                  ),
                  const SizedBox(height: 6),
                  Wrap(
                    spacing: 6,
                    children: [
                      for (final emoji in _emojis)
                        Builder(
                          builder: (context) {
                            final reactions = (ev['reactions'] as List? ?? [])
                                .map((r) => Map<String, dynamic>.from(r as Map))
                                .where((r) => r['emoji'] == emoji)
                                .toList();
                            final count = reactions.isEmpty
                                ? 0
                                : reactions.first['count'] as int;
                            final mine = reactions.isNotEmpty &&
                                reactions.first['mine'] == true;
                            return FilterChip(
                              label: Text(
                                count > 0 ? '$emoji $count' : emoji,
                              ),
                              selected: mine,
                              onSelected: _busy
                                  ? null
                                  : (_) => _run(
                                      () => widget.client.toggleReaction(
                                        ToggleReactionInput(
                                          householdId: widget.householdId,
                                          eventId: ev['id'] as String,
                                          emoji: emoji,
                                        ),
                                      ),
                                    ),
                            );
                          },
                        ),
                    ],
                  ),
                ],
              ),
            ),
          ),
      ],
    );
  }

  Widget _buildShopping() {
    final boughtIds = _shopping
        .where((i) => i['boughtBy'] != null)
        .map((i) => i['id'] as String)
        .toList();
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Row(
          children: [
            Expanded(
              child: TextField(
                controller: _shopInput,
                enabled: !_busy,
                decoration: const InputDecoration(labelText: 'Add item'),
              ),
            ),
            const SizedBox(width: 8),
            FilledButton(
              onPressed: _busy
                  ? null
                  : () async {
                      final label = _shopInput.text.trim();
                      if (label.isEmpty) return;
                      _shopInput.clear();
                      await _run(
                        () => widget.client.addShoppingItem(
                          AddShoppingInput(
                            householdId: widget.householdId,
                            label: label,
                          ),
                        ),
                      );
                    },
              child: const Text('Add'),
            ),
          ],
        ),
        const SizedBox(height: 8),
        Wrap(
          spacing: 6,
          children: [
            for (final chip in _commonChips)
              ActionChip(
                label: Text(chip),
                onPressed: _busy
                    ? null
                    : () => _run(
                        () => widget.client.addShoppingItem(
                          AddShoppingInput(
                            householdId: widget.householdId,
                            label: chip,
                          ),
                        ),
                      ),
              ),
          ],
        ),
        if (boughtIds.isNotEmpty)
          Align(
            alignment: Alignment.centerRight,
            child: TextButton(
              onPressed: _busy
                  ? null
                  : () => _run(
                      () => widget.client.clearPurchasedShopping(
                        ClearShoppingInput(
                          householdId: widget.householdId,
                          itemIds: boughtIds,
                        ),
                      ),
                    ),
              child: Text('Clear purchased (${boughtIds.length})'),
            ),
          ),
        for (final item in _shopping)
          CheckboxListTile(
            value: item['boughtBy'] != null,
            title: Text(item['label'] as String),
            subtitle: Text(
              item['boughtBy'] == null
                  ? 'Added by ${item['addedBy']}'
                  : 'Bought by ${item['boughtBy']}',
            ),
            onChanged: item['boughtBy'] != null || _busy
                ? null
                : (_) => _run(
                    () => widget.client.buyShoppingItem(
                      ShoppingItemActionInput(
                        householdId: widget.householdId,
                        itemId: item['id'] as String,
                      ),
                    ),
                  ),
          ),
      ],
    );
  }

  Widget _buildMoney() {
    final money = _money;
    if (money == null) return const SizedBox.shrink();
    final balances = money.balances
        .map((b) => Map<String, dynamic>.from(b as Map))
        .toList();
    final suggestions = money.suggestions
        .map((s) => Map<String, dynamic>.from(s as Map))
        .toList();
    final expenses = money.expenses
        .map((e) => Map<String, dynamic>.from(e as Map))
        .toList();
    final settlements = money.settlements
        .map((s) => Map<String, dynamic>.from(s as Map))
        .toList();

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text('Balances', style: Theme.of(context).textTheme.titleMedium),
            FilledButton.icon(
              onPressed: _busy ? null : () => _addExpenseDialog(money),
              icon: const Icon(Icons.add),
              label: const Text('Expense'),
            ),
          ],
        ),
        if (balances.isEmpty) const Text('All square.'),
        for (final b in balances)
          ListTile(
            dense: true,
            title: Text('${b['userId']} (${b['currency']})'),
            trailing: Text('${b['amountMinor']} minor'),
          ),
        const Divider(),
        Text('Settle up', style: Theme.of(context).textTheme.titleMedium),
        if (suggestions.isEmpty) const Text('No pending settlements suggested.'),
        for (final s in suggestions)
          Card(
            child: ListTile(
              title: Text(
                '${s['fromParticipantId']} → ${s['toParticipantId']} (${s['currency']} ${s['amountMinor']})',
              ),
              trailing: s['fromParticipantId'] == money.myParticipantId
                  ? TextButton(
                      onPressed: _busy
                          ? null
                          : () => _run(
                              () => widget.client.reportSettlement(
                                ReportSettlementInput(
                                  householdId: widget.householdId,
                                  currency: s['currency'] as String,
                                  toParticipantId:
                                      s['toParticipantId'] as String,
                                  amountMinor: s['amountMinor'] as int,
                                ),
                              ),
                            ),
                      child: const Text('Report paid'),
                    )
                  : null,
            ),
          ),
        if (settlements.isNotEmpty) ...[
          const Divider(),
          Text('Payments', style: Theme.of(context).textTheme.titleMedium),
          for (final st in settlements)
            Card(
              child: ListTile(
                title: Text(
                  '${st['currency']} ${st['amountMinor']} · ${st['state']}',
                ),
                subtitle: Text(
                  '${st['fromParticipantId']} → ${st['toParticipantId']}',
                ),
                trailing: Wrap(
                  spacing: 4,
                  children: [
                    if (st['state'] == 'pending' &&
                        st['fromParticipantId'] == money.myParticipantId)
                      TextButton(
                        onPressed: _busy
                            ? null
                            : () => _run(
                                () => widget.client.resolveSettlement(
                                  ResolveSettlementInput(
                                    householdId: widget.householdId,
                                    settlementId: st['id'] as String,
                                    action: 'withdraw',
                                  ),
                                ),
                              ),
                        child: const Text('Withdraw'),
                      ),
                    if (st['state'] == 'pending' &&
                        st['toParticipantId'] == money.myParticipantId) ...[
                      TextButton(
                        onPressed: _busy
                            ? null
                            : () => _run(
                                () => widget.client.resolveSettlement(
                                  ResolveSettlementInput(
                                    householdId: widget.householdId,
                                    settlementId: st['id'] as String,
                                    action: 'confirm',
                                  ),
                                ),
                              ),
                        child: const Text('Confirm'),
                      ),
                      TextButton(
                        onPressed: _busy
                            ? null
                            : () => _run(
                                () => widget.client.resolveSettlement(
                                  ResolveSettlementInput(
                                    householdId: widget.householdId,
                                    settlementId: st['id'] as String,
                                    action: 'reject',
                                  ),
                                ),
                              ),
                        child: const Text('Reject'),
                      ),
                    ],
                  ],
                ),
              ),
            ),
        ],
        const Divider(),
        Text('Expenses', style: Theme.of(context).textTheme.titleMedium),
        for (final exp in expenses)
          Card(
            child: ListTile(
              title: Text(
                '${exp['description']} (${exp['currency']} ${exp['totalMinor']})',
              ),
              subtitle: Text(
                exp['voidedAt'] != null
                    ? 'Voided · v${exp['version']}'
                    : '${exp['splitMode']} · v${exp['version']}',
              ),
              trailing: exp['voidedAt'] == null &&
                      (exp['creatorParticipantId'] == money.myParticipantId ||
                          exp['payerParticipantId'] == money.myParticipantId)
                  ? TextButton(
                      onPressed: _busy
                          ? null
                          : () => _run(
                              () => widget.client.updateOrVoidExpense(
                                UpdateExpenseInput(
                                  householdId: widget.householdId,
                                  expenseId: exp['id'] as String,
                                  expectedVersion: exp['version'] as int,
                                  reason: 'Voided by member',
                                  voidExpense: true,
                                ),
                              ),
                            ),
                      child: const Text('Void'),
                    )
                  : null,
            ),
          ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
          child: SegmentedButton<int>(
            segments: const [
              ButtonSegment(value: 0, label: Text('Feed')),
              ButtonSegment(value: 1, label: Text('Shopping')),
              ButtonSegment(value: 2, label: Text('Money')),
            ],
            selected: {_segment},
            onSelectionChanged: (sel) {
              setState(() => _segment = sel.first);
              _load();
            },
          ),
        ),
        if (_message != null)
          Padding(padding: const EdgeInsets.all(8), child: Text(_message!)),
        Expanded(
          child: _loading
              ? const Center(child: CircularProgressIndicator())
              : _segment == 0
              ? _buildFeed()
              : _segment == 1
              ? _buildShopping()
              : _buildMoney(),
        ),
      ],
    );
  }
}
