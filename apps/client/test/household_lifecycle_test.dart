import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';
import 'package:rota_probe/core/api/api_client.g.dart';
import 'package:rota_probe/product/admission.dart';
import 'package:rota_probe/product/household_governance.dart';

void main() {
  testWidgets('applicant can view and cancel own pending join request', (
    tester,
  ) async {
    var cancelled = false;
    final client = RotaApiClient(
      origin: Uri.https('example.invalid'),
      tokenProvider: () async => 'token',
      client: MockClient((request) async {
        if (request.url.path == '/api/v1/me/join-requests') {
          return http.Response(
            jsonEncode({
              'requests': [
                {
                  'id': 'req_1',
                  'householdId': 'house_1',
                  'state': cancelled ? 'cancelled' : 'pending',
                  'createdAt': 100,
                },
              ],
            }),
            200,
          );
        }
        if (request.url.path == '/api/v1/join-requests/cancel') {
          expect(jsonDecode(request.body)['requestId'], 'req_1');
          cancelled = true;
          return http.Response(jsonEncode({'status': 'cancelled'}), 200);
        }
        return http.Response('{}', 404);
      }),
    );

    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: JoinHousehold(
            client: client,
            onBack: () {},
            loadRequestsOnInit: true,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Status: pending'), findsOneWidget);
    await tester.tap(find.text('Cancel request'));
    await tester.pumpAndSettle();

    expect(cancelled, isTrue);
    expect(find.text('Status: cancelled'), findsOneWidget);
  });

  testWidgets('reviewer can decline request and revoke active invitation', (
    tester,
  ) async {
    var declined = false;
    var revoked = false;
    final client = RotaApiClient(
      origin: Uri.https('example.invalid'),
      tokenProvider: () async => 'token',
      client: MockClient((request) async {
        if (request.url.path == '/api/v1/join-requests/list') {
          return http.Response(
            jsonEncode({
              'requests': declined
                  ? []
                  : [
                      {'id': 'req_1', 'applicantId': 'usr_e'},
                    ],
            }),
            200,
          );
        }
        if (request.url.path == '/api/v1/join-requests/decline') {
          declined = true;
          return http.Response(jsonEncode({'status': 'declined'}), 200);
        }
        if (request.url.path == '/api/v1/invitations/list') {
          return http.Response(
            jsonEncode({
              'invitations': revoked
                  ? []
                  : [
                      {'id': 'inv_1', 'kind': 'link', 'createdAt': 10},
                    ],
            }),
            200,
          );
        }
        if (request.url.path == '/api/v1/invitations/revoke') {
          revoked = true;
          return http.Response(jsonEncode({'status': 'revoked'}), 200);
        }
        if (request.url.path == '/api/v1/blocks/list') {
          return http.Response(jsonEncode({'blocks': []}), 200);
        }
        return http.Response('{}', 404);
      }),
    );

    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: SingleChildScrollView(
            child: HouseholdAdmission(
              client: client,
              householdId: 'h_1',
              role: 'owner',
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.text('Decline'));
    await tester.pumpAndSettle();
    expect(declined, isTrue);
    expect(find.text('Applicant usr_e'), findsNothing);

    await tester.tap(find.text('Revoke'));
    await tester.pumpAndSettle();
    expect(revoked, isTrue);
    expect(find.text('Invitation inv_1'), findsNothing);
  });

  testWidgets('governance supports settings update and immediate access loss', (
    tester,
  ) async {
    var accessEnded = false;
    var removed = false;
    var savedVersion = 1;
    final client = RotaApiClient(
      origin: Uri.https('example.invalid'),
      tokenProvider: () async => 'token',
      client: MockClient((request) async {
        if (request.url.path == '/api/v1/households/overview') {
          if (removed) {
            return http.Response(
              jsonEncode({
                'error': {
                  'code': 'FORBIDDEN',
                  'message': 'Household access unavailable.',
                  'requestId': 'req-1',
                },
              }),
              403,
            );
          }
          return http.Response(
            jsonEncode({
              'id': 'h_1',
              'name': 'Home',
              'timeZone': 'UTC',
              'version': savedVersion,
              'role': 'owner',
              'membershipId': 'm_a',
              'members': [
                {
                  'membershipId': 'm_a',
                  'userId': 'usr_a',
                  'role': 'owner',
                  'joinedAt': 1,
                },
                {
                  'membershipId': 'm_e',
                  'userId': 'usr_e',
                  'role': 'member',
                  'joinedAt': 2,
                },
              ],
              'ownershipOffers': [],
            }),
            200,
          );
        }
        if (request.url.path == '/api/v1/households/settings') {
          final body = jsonDecode(request.body) as Map<String, dynamic>;
          expect(body['expectedVersion'], 1);
          savedVersion = 2;
          return http.Response(
            jsonEncode({
              'householdId': 'h_1',
              'name': body['name'],
              'timeZone': body['timeZone'],
              'version': savedVersion,
            }),
            200,
          );
        }
        if (request.url.path == '/api/v1/households/members/remove') {
          removed = true;
          return http.Response(jsonEncode({'status': 'removed'}), 200);
        }
        return http.Response('{}', 404);
      }),
    );

    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: SingleChildScrollView(
            child: HouseholdGovernance(
              client: client,
              householdId: 'h_1',
              onAccessEnded: () => accessEnded = true,
              onOverviewChanged: () {},
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    await tester.enterText(find.byType(TextField).at(0), 'Flat 9');
    await tester.tap(find.text('Save settings'));
    await tester.pumpAndSettle();
    expect(savedVersion, 2);

    await tester.tap(find.text('Remove'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Remove').last);
    await tester.pumpAndSettle();
    expect(removed, isTrue);
    expect(accessEnded, isTrue);
  });
}
