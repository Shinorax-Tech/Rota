import 'package:material_ui/material_ui.dart';

void main() => runApp(const RotaPrototype());

/// A local design prototype. It intentionally contains no household data.
class RotaPrototype extends StatelessWidget {
  const RotaPrototype({super.key});

  @override
  Widget build(BuildContext context) => MaterialApp(
    title: 'Rota prototype',
    theme: ThemeData(colorSchemeSeed: const Color(0xff7651bd)),
    darkTheme: ThemeData(
      colorSchemeSeed: const Color(0xffc4b5fd),
      brightness: Brightness.dark,
      scaffoldBackgroundColor: const Color(0xff0d0a14),
    ),
    home: const PrototypeShell(),
  );
}

class PrototypeShell extends StatefulWidget {
  const PrototypeShell({super.key});

  @override
  State<PrototypeShell> createState() => _PrototypeShellState();
}

class _PrototypeShellState extends State<PrototypeShell> {
  int selected = 0;

  static const destinations = <(String, IconData)>[
    ('Week', Icons.view_week_outlined),
    ('Calendar', Icons.calendar_month_outlined),
    ('Chores', Icons.checklist_outlined),
    ('Together', Icons.people_outline),
  ];

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: const Text('Rota design prototype')),
      body: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 576),
          child: ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Text(
                destinations[selected].$1,
                style: theme.textTheme.headlineMedium,
              ),
              const SizedBox(height: 20),
              const Card(
                child: Padding(
                  padding: EdgeInsets.all(20),
                  child: Text(
                    'Design preview only. Household features are not yet connected.',
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
      bottomNavigationBar: SafeArea(
        child: Center(
          heightFactor: 1,
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 460),
            child: Wrap(
              alignment: WrapAlignment.spaceEvenly,
              children: [
                for (var i = 0; i < destinations.length; i++)
                  Semantics(
                    selected: selected == i,
                    child: TextButton.icon(
                      onPressed: () => setState(() => selected = i),
                      icon: Icon(destinations[i].$2),
                      label: Text(destinations[i].$1),
                    ),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
