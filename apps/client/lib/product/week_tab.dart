import 'package:material_ui/material_ui.dart';

import '../core/api/api_client.g.dart';

class WeekTab extends StatefulWidget {
  const WeekTab({
    super.key,
    required this.client,
    required this.householdId,
    required this.userId,
    required this.onAccessEnded,
    required this.onOpenInbox,
  });

  final RotaApiClient client;
  final String householdId;
  final String userId;
  final VoidCallback onAccessEnded;
  final VoidCallback onOpenInbox;

  @override
  State<WeekTab> createState() => _WeekTabState();
}

class _WeekTabState extends State<WeekTab> {
  WeekViewResponse? _data;
  String? _weekStart;
  bool _loading = true;
  bool _busy = false;
  String? _message;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void didUpdateWidget(covariant WeekTab oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.householdId != widget.householdId) {
      _weekStart = null;
      _load();
    }
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _message = null;
    });
    try {
      final res = await widget.client.getWeekView(
        WeekViewInput(householdId: widget.householdId, weekStart: _weekStart),
      );
      if (!mounted) return;
      setState(() {
        _data = res;
        _weekStart = res.weekStart;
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
      if (!mounted) return;
      setState(() {
        _loading = false;
        _message = 'Could not load week.';
      });
    }
  }

  String _shiftDate(String ymd, int days) {
    final dt = DateTime.parse('${ymd}T00:00:00Z').add(Duration(days: days));
    final y = dt.year.toString().padLeft(4, '0');
    final m = dt.month.toString().padLeft(2, '0');
    final d = dt.day.toString().padLeft(2, '0');
    return '$y-$m-$d';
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
      await _load();
    } catch (_) {
      if (mounted) setState(() => _message = 'Action failed.');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _addTaskDialog(List<Map<String, dynamic>> members) async {
    final titleCtrl = TextEditingController();
    final dueCtrl = TextEditingController(text: _data?.today ?? '');
    var assignee = members.isNotEmpty
        ? members.first['userId'] as String
        : widget.userId;

    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setLocal) => AlertDialog(
          title: const Text('Add one-off task'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(
                controller: titleCtrl,
                decoration: const InputDecoration(labelText: 'Title'),
              ),
              TextField(
                controller: dueCtrl,
                decoration: const InputDecoration(
                  labelText: 'Due date (YYYY-MM-DD)',
                ),
              ),
              DropdownButtonFormField<String>(
                initialValue: assignee,
                decoration: const InputDecoration(labelText: 'Assign to'),
                items: [
                  for (final m in members)
                    DropdownMenuItem(
                      value: m['userId'] as String,
                      child: Text(m['userId'] as String),
                    ),
                ],
                onChanged: (v) {
                  if (v != null) setLocal(() => assignee = v);
                },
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
              child: const Text('Save'),
            ),
          ],
        ),
      ),
    );
    if (confirmed == true) {
      await _run(
        () => widget.client.createTask(
          CreateTaskInput(
            householdId: widget.householdId,
            title: titleCtrl.text.trim(),
            dueLocal: dueCtrl.text.trim(),
            assigneeUserId: assignee,
          ),
        ),
      );
    }
    titleCtrl.dispose();
    dueCtrl.dispose();
  }

  Future<void> _swapDialog(
    Map<String, dynamic> job,
    List<Map<String, dynamic>> members,
  ) async {
    final others = members
        .map((m) => m['userId'] as String)
        .where((id) => id != widget.userId)
        .toList();
    if (others.isEmpty) {
      setState(() => _message = 'No eligible housemates available for swap.');
      return;
    }
    var recipient = others.first;
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setLocal) => AlertDialog(
          title: Text('Swap ${job['title']}'),
          content: DropdownButtonFormField<String>(
            initialValue: recipient,
            decoration: const InputDecoration(labelText: 'Ask housemate'),
            items: [
              for (final id in others)
                DropdownMenuItem(value: id, child: Text(id)),
            ],
            onChanged: (v) {
              if (v != null) setLocal(() => recipient = v);
            },
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(ctx).pop(false),
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed: () => Navigator.of(ctx).pop(true),
              child: const Text('Ask'),
            ),
          ],
        ),
      ),
    );
    if (ok == true) {
      await _run(
        () => widget.client.requestSwap(
          RequestSwapInput(
            householdId: widget.householdId,
            jobId: job['id'] as String,
            recipientUserId: recipient,
          ),
        ),
      );
    }
  }

  Widget _jobTile(
    Map<String, dynamic> job,
    List<Map<String, dynamic>> members,
  ) {
    final status = job['status'] as String;
    final isDone = status == 'completed';
    final effective = job['effectiveUserId'] as String?;
    final version = job['version'] as int;
    final id = job['id'] as String;
    final subtitleParts = <String>[
      job['dueLocal'] as String,
      effective == null ? 'Unassigned' : 'Assigned: $effective',
      if (isDone && job['completedBy'] != null) 'Done by ${job['completedBy']}',
    ];

    return Card(
      child: ListTile(
        leading: IconButton(
          icon: Icon(
            isDone ? Icons.check_circle : Icons.radio_button_unchecked,
          ),
          tooltip: isDone ? 'Reopen job' : 'Mark done',
          onPressed: _busy
              ? null
              : () => _run(
                  () => isDone
                      ? widget.client.reopenJob(
                          JobActionInput(
                            householdId: widget.householdId,
                            jobId: id,
                            expectedVersion: version,
                          ),
                        )
                      : widget.client.completeJob(
                          JobActionInput(
                            householdId: widget.householdId,
                            jobId: id,
                            expectedVersion: version,
                          ),
                        ),
                ),
        ),
        title: Text(
          job['title'] as String,
          style: TextStyle(
            decoration: isDone ? TextDecoration.lineThrough : null,
          ),
        ),
        subtitle: Text(subtitleParts.join(' · ')),
        trailing: Wrap(
          spacing: 4,
          children: [
            if (!isDone && effective == null)
              TextButton(
                onPressed: _busy
                    ? null
                    : () => _run(
                        () => widget.client.claimJob(
                          JobActionInput(
                            householdId: widget.householdId,
                            jobId: id,
                            expectedVersion: version,
                          ),
                        ),
                      ),
                child: const Text('Claim'),
              ),
            if (!isDone &&
                job['kind'] == 'chore' &&
                effective == widget.userId)
              TextButton(
                onPressed: _busy ? null : () => _swapDialog(job, members),
                child: const Text('Swap'),
              ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) return const Center(child: CircularProgressIndicator());
    final data = _data;
    if (data == null) {
      return Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(_message ?? 'Could not load week.'),
            TextButton(onPressed: _load, child: const Text('Try again')),
          ],
        ),
      );
    }

    final members = data.members
        .map((m) => Map<String, dynamic>.from(m as Map))
        .toList();
    final weekJobs = data.weekJobs
        .map((j) => Map<String, dynamic>.from(j as Map))
        .toList();
    final overdueJobs = data.overdueJobs
        .map((j) => Map<String, dynamic>.from(j as Map))
        .toList();
    final pendingSwaps = data.pendingSwaps
        .map((s) => Map<String, dynamic>.from(s as Map))
        .toList();

    final myJobs = weekJobs
        .where((j) => j['effectiveUserId'] == widget.userId)
        .toList();
    final otherJobs = weekJobs
        .where((j) => j['effectiveUserId'] != widget.userId)
        .toList();

    return RefreshIndicator(
      onRefresh: _load,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Row(
            children: [
              IconButton(
                onPressed: _busy
                    ? null
                    : () {
                        _weekStart = _shiftDate(data.weekStart, -7);
                        _load();
                      },
                icon: const Icon(Icons.chevron_left),
                tooltip: 'Previous week',
              ),
              Expanded(
                child: Text(
                  '${data.weekStart} – ${data.weekEnd}',
                  textAlign: TextAlign.center,
                  style: Theme.of(context).textTheme.titleMedium,
                ),
              ),
              TextButton(
                onPressed: _busy
                    ? null
                    : () {
                        _weekStart = null;
                        _load();
                      },
                child: const Text('This week'),
              ),
              IconButton(
                onPressed: _busy
                    ? null
                    : () {
                        _weekStart = _shiftDate(data.weekStart, 7);
                        _load();
                      },
                icon: const Icon(Icons.chevron_right),
                tooltip: 'Next week',
              ),
            ],
          ),
          if (data.pendingJoinRequests > 0)
            Card(
              color: Theme.of(context).colorScheme.tertiaryContainer,
              child: ListTile(
                title: Text(
                  '${data.pendingJoinRequests} pending join request(s)',
                ),
                trailing: TextButton(
                  onPressed: widget.onOpenInbox,
                  child: const Text('Review'),
                ),
              ),
            ),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'House progress: ${data.houseDone}/${data.houseTotal}',
                        style: Theme.of(context).textTheme.titleMedium,
                      ),
                      Text(
                        '${data.scoreLabel} · Your tasks: ${data.myDone}/${data.myTotal}',
                      ),
                    ],
                  ),
                  FilledButton.icon(
                    onPressed: _busy ? null : () => _addTaskDialog(members),
                    icon: const Icon(Icons.add),
                    label: const Text('Task'),
                  ),
                ],
              ),
            ),
          ),
          if (_message != null)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 8),
              child: Text(_message!),
            ),
          if (pendingSwaps.isNotEmpty) ...[
            const SizedBox(height: 12),
            Text('Swaps', style: Theme.of(context).textTheme.titleMedium),
            for (final swap in pendingSwaps)
              Card(
                child: ListTile(
                  title: Text('${swap['jobTitle']} (${swap['dueLocal']})'),
                  subtitle: Text(
                    'From ${swap['requesterUserId']} to ${swap['recipientUserId']}',
                  ),
                  trailing: Wrap(
                    spacing: 4,
                    children: [
                      if (swap['recipientUserId'] == widget.userId) ...[
                        TextButton(
                          onPressed: _busy
                              ? null
                              : () => _run(
                                  () => widget.client.resolveSwap(
                                    ResolveSwapInput(
                                      householdId: widget.householdId,
                                      swapId: swap['id'] as String,
                                      action: 'accept',
                                    ),
                                  ),
                                ),
                          child: const Text('Accept'),
                        ),
                        TextButton(
                          onPressed: _busy
                              ? null
                              : () => _run(
                                  () => widget.client.resolveSwap(
                                    ResolveSwapInput(
                                      householdId: widget.householdId,
                                      swapId: swap['id'] as String,
                                      action: 'decline',
                                    ),
                                  ),
                                ),
                          child: const Text('Decline'),
                        ),
                      ],
                      if (swap['requesterUserId'] == widget.userId)
                        TextButton(
                          onPressed: _busy
                              ? null
                              : () => _run(
                                  () => widget.client.resolveSwap(
                                    ResolveSwapInput(
                                      householdId: widget.householdId,
                                      swapId: swap['id'] as String,
                                      action: 'cancel',
                                    ),
                                  ),
                                ),
                          child: const Text('Cancel'),
                        ),
                    ],
                  ),
                ),
              ),
          ],
          if (overdueJobs.isNotEmpty) ...[
            const SizedBox(height: 12),
            Text(
              'Carried overdue',
              style: Theme.of(context).textTheme.titleMedium,
            ),
            for (final job in overdueJobs) _jobTile(job, members),
          ],
          const SizedBox(height: 12),
          Text('Your tasks', style: Theme.of(context).textTheme.titleMedium),
          if (myJobs.isEmpty)
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 8),
              child: Text('No jobs assigned to you this week.'),
            ),
          for (final job in myJobs) _jobTile(job, members),
          const SizedBox(height: 12),
          Text('Housemates', style: Theme.of(context).textTheme.titleMedium),
          if (otherJobs.isEmpty)
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 8),
              child: Text('No other household jobs this week.'),
            ),
          for (final job in otherJobs) _jobTile(job, members),
        ],
      ),
    );
  }
}
