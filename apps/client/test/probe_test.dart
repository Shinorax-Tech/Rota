import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:rota_probe/main.dart';
import 'package:rota_probe/probe.g.dart';

class RetryProbe extends Probe {
  RetryProbe() : super(Uri.https('example.invalid'), 'test', () async => '');
  final keys = <String>[];
  late Note note;

  @override
  Future<Note> createNote(String key, String body) async {
    keys.add(key);
    note = (id: 'saved', body: body);
    if (keys.length == 1) throw StateError('Lost response');
    return note;
  }

  @override
  Future<List<Note>> listNotes() async => [note];
}

void main() {
  testWidgets('missing configuration never starts sign-in', (tester) async {
    await tester.pumpWidget(const RotaProbe());
    expect(
      find.textContaining('Configure a test Clerk instance'),
      findsOneWidget,
    );
    expect(find.text('Run connection test'), findsNothing);
  });

  testWidgets('a lost response reuses the key until the note is read back', (
    tester,
  ) async {
    final probe = RetryProbe();
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(body: CheckPanel(probe: probe)),
      ),
    );
    Future<void> run() async {
      await tester.tap(find.text('Run connection test'));
      await tester.pumpAndSettle();
    }

    await run();
    expect(find.textContaining('then retry'), findsOneWidget);
    await run();
    expect(find.textContaining('Verified the write'), findsOneWidget);
    expect(probe.keys[1], probe.keys.first);
    await run();
    expect(probe.keys.last, isNot(probe.keys.first));
  });
}
