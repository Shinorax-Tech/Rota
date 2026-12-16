import 'package:material_ui/material_ui.dart';

import '../core/api/api_client.g.dart';
import 'calendar_tab.dart';
import 'chores_tab.dart';
import 'flat_menu_sheet.dart';
import 'together_tab.dart';
import 'week_tab.dart';

/// Four-destination product shell for an active selected household (PRD §5).
class HouseholdShell extends StatefulWidget {
  const HouseholdShell({
    super.key,
    required this.client,
    required this.userId,
    required this.householdId,
    required this.householdName,
    required this.role,
    this.invitationOrigin,
    required this.onSwitchHousehold,
    required this.onAccessEnded,
    required this.onOverviewChanged,
  });

  final RotaApiClient client;
  final String userId;
  final String householdId;
  final String householdName;
  final String role;
  final Uri? invitationOrigin;
  final VoidCallback onSwitchHousehold;
  final VoidCallback onAccessEnded;
  final VoidCallback onOverviewChanged;

  @override
  State<HouseholdShell> createState() => _HouseholdShellState();
}

class _HouseholdShellState extends State<HouseholdShell> {
  int _tab = 0;

  static const _destinations = <(String, IconData)>[
    ('Week', Icons.view_week_outlined),
    ('Calendar', Icons.calendar_month_outlined),
    ('Chores', Icons.checklist_outlined),
    ('Together', Icons.people_outline),
  ];

  void _openFlatMenu() {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => FlatMenuScreen(
          client: widget.client,
          householdId: widget.householdId,
          householdName: widget.householdName,
          role: widget.role,
          userId: widget.userId,
          invitationOrigin: widget.invitationOrigin,
          onSwitchHousehold: widget.onSwitchHousehold,
          onAccessEnded: widget.onAccessEnded,
          onOverviewChanged: widget.onOverviewChanged,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 4),
          child: Row(
            children: [
              ActionChip(
                avatar: const Icon(Icons.home_outlined, size: 18),
                label: Text(widget.householdName),
                onPressed: _openFlatMenu,
              ),
              const Spacer(),
              TextButton(
                onPressed: widget.onSwitchHousehold,
                child: const Text('Switch household'),
              ),
            ],
          ),
        ),
        Expanded(
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 576),
              child: switch (_tab) {
                0 => WeekTab(
                  client: widget.client,
                  householdId: widget.householdId,
                  userId: widget.userId,
                  onAccessEnded: widget.onAccessEnded,
                  onOpenInbox: _openFlatMenu,
                ),
                1 => CalendarTab(
                  client: widget.client,
                  householdId: widget.householdId,
                  userId: widget.userId,
                  onAccessEnded: widget.onAccessEnded,
                ),
                2 => ChoresTab(
                  client: widget.client,
                  householdId: widget.householdId,
                  userId: widget.userId,
                  onAccessEnded: widget.onAccessEnded,
                ),
                _ => TogetherTab(
                  client: widget.client,
                  householdId: widget.householdId,
                  userId: widget.userId,
                  onAccessEnded: widget.onAccessEnded,
                ),
              },
            ),
          ),
        ),
        SafeArea(
          top: false,
          child: Center(
            heightFactor: 1,
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 460),
              child: Wrap(
                alignment: WrapAlignment.spaceEvenly,
                children: [
                  for (var i = 0; i < _destinations.length; i++)
                    Semantics(
                      selected: _tab == i,
                      child: TextButton.icon(
                        onPressed: () => setState(() => _tab = i),
                        icon: Icon(_destinations[i].$2),
                        label: Text(_destinations[i].$1),
                      ),
                    ),
                ],
              ),
            ),
          ),
        ),
      ],
    );
  }
}
