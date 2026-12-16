import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';
import 'package:rota_probe/core/api/api_client.g.dart';
import 'package:rota_probe/product/admission.dart';

void main() {
  testWidgets('an opened invitation waits for explicit submission', (
    tester,
  ) async {
    final invitation = List.filled(64, 'b').join();
    var calls = 0;
    final client = RotaApiClient(
      origin: Uri.https('example.invalid'),
      tokenProvider: () async => 'token',
      client: MockClient((request) async {
        calls++;
        return http.Response('{"status":"pending"}', 200);
      }),
    );
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: JoinHousehold(
            client: client,
            invitation: invitation,
            onBack: () {},
          ),
        ),
      ),
    );
    expect(find.text(invitation), findsOneWidget);
    expect(calls, 0);
    await tester.tap(find.text('Request access'));
    await tester.pumpAndSettle();
    expect(calls, 1);
  });

  testWidgets('applicant submits invitation and is told approval is required', (
    tester,
  ) async {
    final invitation = List.filled(64, 'a').join();
    final client = RotaApiClient(
      origin: Uri.https('example.invalid'),
      tokenProvider: () async => 'token',
      client: MockClient((request) async {
        expect(request.url.path, '/api/v1/join-requests');
        expect(jsonDecode(request.body)['token'], invitation);
        return http.Response('{"status":"pending"}', 200);
      }),
    );
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: JoinHousehold(client: client, onBack: () {}),
        ),
      ),
    );
    await tester.enterText(find.byType(TextField), invitation);
    await tester.tap(find.text('Request access'));
    await tester.pumpAndSettle();
    expect(find.textContaining('must approve'), findsOneWidget);
  });

  testWidgets('owner sets duration and capacity before issuing', (
    tester,
  ) async {
    Map<String, dynamic>? sent;
    final client = RotaApiClient(
      origin: Uri.https('example.invalid'),
      tokenProvider: () async => 'token',
      client: MockClient((request) async {
        if (request.url.path.endsWith('/list'))
          return http.Response('{"requests":[]}', 200);
        sent = jsonDecode(request.body) as Map<String, dynamic>;
        return http.Response('{"status":"issued"}', 200);
      }),
    );
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: SingleChildScrollView(
            child: HouseholdAdmission(
              client: client,
              householdId: 'h',
              role: 'owner',
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField).at(0), '3');
    await tester.enterText(find.byType(TextField).at(1), '5');
    await tester.tap(find.text('Create invitation'));
    await tester.pumpAndSettle();
    expect(sent?['memberLimit'], 5);
    expect((sent?['token'] as String).length, 64);
    expect(find.textContaining('Approval is required'), findsOneWidget);
  });
}
