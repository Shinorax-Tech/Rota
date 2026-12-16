import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:rota_probe/prototype/main.dart';

void main() {
  testWidgets('all destinations remain reachable with large text', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    tester.platformDispatcher.textScaleFactorTestValue = 2;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
    await tester.pumpWidget(const RotaPrototype());

    for (final label in ['Week', 'Calendar', 'Chores', 'Together']) {
      final button = find.widgetWithText(TextButton, label);
      expect(button, findsOneWidget);
      await tester.tap(button);
      await tester.pumpAndSettle();
      expect(find.text(label), findsNWidgets(2));
      expect(tester.takeException(), isNull);
    }
  });
}
