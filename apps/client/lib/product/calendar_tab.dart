import 'package:material_ui/material_ui.dart';

import '../core/api/api_client.g.dart';

class CalendarTab extends StatefulWidget {
  const CalendarTab({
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
  State<CalendarTab> createState() => _CalendarTabState();
}

class _CalendarTabState extends State<CalendarTab> {
  CalendarViewResponse? _data;
  String? _month;
  String? _selectedDay;
  bool _loading = true;
  String? _message;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void didUpdateWidget(covariant CalendarTab oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.householdId != widget.householdId) {
      _month = null;
      _selectedDay = null;
      _load();
    }
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _message = null;
    });
    try {
      final res = await widget.client.getCalendarView(
        CalendarViewInput(householdId: widget.householdId, month: _month),
      );
      if (!mounted) return;
      setState(() {
        _data = res;
        _month = res.month;
        _selectedDay ??= res.today;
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
        _message = 'Could not load calendar.';
      });
    }
  }

  String _shiftMonth(String ym, int delta) {
    final parts = ym.split('-').map(int.parse).toList();
    final total = parts[0] * 12 + (parts[1] - 1) + delta;
    final y = total ~/ 12;
    final m = (total % 12) + 1;
    return '${y.toString().padLeft(4, '0')}-${m.toString().padLeft(2, '0')}';
  }

  Future<void> _addTaskOnDay(String day) async {
    final titleCtrl = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('Add task on $day'),
        content: TextField(
          controller: titleCtrl,
          decoration: const InputDecoration(labelText: 'Task title'),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.of(ctx).pop(true),
            child: const Text('Add'),
          ),
        ],
      ),
    );
    if (ok == true && titleCtrl.text.trim().isNotEmpty) {
      try {
        await widget.client.createTask(
          CreateTaskInput(
            householdId: widget.householdId,
            title: titleCtrl.text.trim(),
            dueLocal: day,
            assigneeUserId: widget.userId,
          ),
        );
        await _load();
      } on ApiException catch (e) {
        if (mounted) setState(() => _message = e.message);
      }
    }
    titleCtrl.dispose();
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
            Text(_message ?? 'Could not load calendar.'),
            TextButton(onPressed: _load, child: const Text('Try again')),
          ],
        ),
      );
    }

    final jobs = data.jobs
        .map((j) => Map<String, dynamic>.from(j as Map))
        .toList();
    final nextUp = data.nextUp.isEmpty
        ? null
        : Map<String, dynamic>.from(data.nextUp.first as Map);
    final parts = data.month.split('-').map(int.parse).toList();
    final daysInMonth = DateTime.utc(parts[0], parts[1] + 1, 0).day;
    final firstWeekday = DateTime.utc(parts[0], parts[1], 1).weekday; // 1=Mon
    final selectedDay = _selectedDay ?? data.today;
    final dayJobs = jobs.where((j) => j['dueLocal'] == selectedDay).toList();

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Card(
          child: ListTile(
            title: const Text('Next up for you'),
            subtitle: Text(
              nextUp == null
                  ? 'No upcoming unfinished work.'
                  : '${nextUp['title']} · ${nextUp['dueLocal']}',
            ),
            onTap: nextUp == null
                ? null
                : () => setState(() {
                    _selectedDay = nextUp['dueLocal'] as String;
                  }),
          ),
        ),
        Row(
          children: [
            IconButton(
              onPressed: () {
                _month = _shiftMonth(data.month, -1);
                _load();
              },
              icon: const Icon(Icons.chevron_left),
            ),
            Expanded(
              child: Text(
                data.month,
                textAlign: TextAlign.center,
                style: Theme.of(context).textTheme.titleMedium,
              ),
            ),
            TextButton(
              onPressed: () {
                _month = null;
                _selectedDay = data.today;
                _load();
              },
              child: const Text('Today'),
            ),
            IconButton(
              onPressed: () {
                _month = _shiftMonth(data.month, 1);
                _load();
              },
              icon: const Icon(Icons.chevron_right),
            ),
          ],
        ),
        Row(
          children: [
            for (final d in ['M', 'T', 'W', 'T', 'F', 'S', 'S'])
              Expanded(child: Center(child: Text(d))),
          ],
        ),
        const SizedBox(height: 6),
        GridView.count(
          crossAxisCount: 7,
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          children: [
            for (var i = 1; i < firstWeekday; i++) const SizedBox.shrink(),
            for (var day = 1; day <= daysInMonth; day++)
              Builder(
                builder: (context) {
                  final ymd =
                      '${data.month}-${day.toString().padLeft(2, '0')}';
                  final matching = jobs
                      .where((j) => j['dueLocal'] == ymd && j['status'] == 'open')
                      .toList();
                  final hasMine = matching.any(
                    (j) => j['effectiveUserId'] == widget.userId,
                  );
                  final isSelected = selectedDay == ymd;
                  return InkWell(
                    onTap: () => setState(() => _selectedDay = ymd),
                    child: Container(
                      margin: const EdgeInsets.all(2),
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(8),
                        border: Border.all(
                          color: isSelected
                              ? Theme.of(context).colorScheme.primary
                              : Colors.transparent,
                        ),
                        color: hasMine
                            ? Theme.of(context).colorScheme.primaryContainer
                            : matching.isNotEmpty
                            ? Theme.of(context).colorScheme.surfaceContainerHighest
                            : null,
                      ),
                      child: Center(child: Text('$day')),
                    ),
                  );
                },
              ),
          ],
        ),
        const SizedBox(height: 12),
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text(
              'Work on $selectedDay',
              style: Theme.of(context).textTheme.titleMedium,
            ),
            TextButton.icon(
              onPressed: () => _addTaskOnDay(selectedDay),
              icon: const Icon(Icons.add),
              label: const Text('Add task'),
            ),
          ],
        ),
        if (_message != null) Text(_message!),
        if (dayJobs.isEmpty)
          const Text('No jobs scheduled for this day.')
        else
          for (final job in dayJobs)
            Card(
              child: ListTile(
                title: Text(job['title'] as String),
                subtitle: Text(
                  '${job['status']} · ${job['effectiveUserId'] ?? 'Unassigned'}',
                ),
                trailing: job['status'] == 'open'
                    ? TextButton(
                        onPressed: () async {
                          await widget.client.completeJob(
                            JobActionInput(
                              householdId: widget.householdId,
                              jobId: job['id'] as String,
                              expectedVersion: job['version'] as int,
                            ),
                          );
                          await _load();
                        },
                        child: const Text('Complete'),
                      )
                    : null,
              ),
            ),
      ],
    );
  }
}
