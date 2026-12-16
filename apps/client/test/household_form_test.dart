import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';
import 'package:rota_probe/core/api/api_client.g.dart';
import 'package:rota_probe/product/main.dart';

void main() {
  testWidgets('uncertain creation retries the same request key and details', (
    tester,
  ) async {
    final keys = <String?>[];
    final bodies = <String>[];
    final client = RotaApiClient(
      origin: Uri.https('example.invalid'),
      tokenProvider: () async => 'token',
      client: MockClient((request) async {
        keys.add(request.headers['Idempotency-Key']);
        bodies.add(request.body);
        if (keys.length == 1) throw Exception('lost response');
        return http.Response(
          jsonEncode({'householdId': 'h', 'name': 'Home', 'timeZone': 'UTC'}),
          200,
        );
      }),
    );
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(body: CreateHouseholdForm(client: client)),
      ),
    );
    await tester.enterText(find.byType(TextField).at(0), 'Home');
    await tester.enterText(find.byType(TextField).at(1), 'UTC');
    await tester.tap(find.text('Create household'));
    await tester.pumpAndSettle();
    expect(find.text('Retry creation'), findsOneWidget);
    await tester.tap(find.text('Retry creation'));
    await tester.pumpAndSettle();
    expect(keys[0], keys[1]);
    expect(bodies[0], bodies[1]);
    expect(find.textContaining('Created Home'), findsOneWidget);
  });
}
