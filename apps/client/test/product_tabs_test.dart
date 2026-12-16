import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';
import 'package:rota_probe/core/api/api_client.g.dart';
import 'package:rota_probe/product/account_screens.dart';
import 'package:rota_probe/product/calendar_tab.dart';
import 'package:rota_probe/product/chores_tab.dart';
import 'package:rota_probe/product/together_tab.dart';
import 'package:rota_probe/product/week_tab.dart';

void main() {
  testWidgets('WeekTab renders progress, overdue, and completes job', (
    tester,
  ) async {
    var completed = false;
    final client = RotaApiClient(
      origin: Uri.https('example.invalid'),
      tokenProvider: () async => 'tok',
      client: MockClient((req) async {
        if (req.url.path == '/api/v1/work/week') {
          return http.Response(
            jsonEncode({
              'weekStart': '2025-12-15',
              'weekEnd': '2025-12-21',
              'today': '2025-12-15',
              'timeZone': 'UTC',
              'houseDone': completed ? 1 : 0,
              'houseTotal': 1,
              'scoreLabel': completed ? 'Sparkling' : 'Getting there',
              'myDone': completed ? 1 : 0,
              'myTotal': 1,
              'weekJobs': [
                {
                  'id': 'j1',
                  'kind': 'chore',
                  'title': 'Vacuum hall',
                  'dueLocal': '2025-12-15',
                  'effectiveUserId': 'usr_a',
                  'status': completed ? 'completed' : 'open',
                  'version': completed ? 2 : 1,
                },
              ],
              'overdueJobs': [],
              'pendingSwaps': [],
              'members': [
                {'userId': 'usr_a', 'role': 'owner'},
              ],
              'pendingJoinRequests': 0,
            }),
            200,
          );
        }
        if (req.url.path == '/api/v1/jobs/complete') {
          completed = true;
          return http.Response(jsonEncode({'status': 'completed'}), 200);
        }
        return http.Response('{}', 404);
      }),
    );

    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: WeekTab(
            client: client,
            householdId: 'h1',
            userId: 'usr_a',
            onAccessEnded: () {},
            onOpenInbox: () {},
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Vacuum hall'), findsOneWidget);
    await tester.tap(find.byTooltip('Mark done'));
    await tester.pumpAndSettle();
    expect(completed, isTrue);
    expect(find.text('House progress: 1/1'), findsOneWidget);
  });

  testWidgets('CalendarTab, ChoresTab, TogetherTab, and AccountAndCasesScreen render cleanly', (
    tester,
  ) async {
    final client = RotaApiClient(
      origin: Uri.https('example.invalid'),
      tokenProvider: () async => 'tok',
      client: MockClient((req) async {
        switch (req.url.path) {
          case '/api/v1/work/calendar':
            return http.Response(
              jsonEncode({
                'month': '2025-12',
                'today': '2025-12-15',
                'timeZone': 'UTC',
                'jobs': [],
                'nextUp': [],
              }),
              200,
            );
          case '/api/v1/chores/list':
            return http.Response(
              jsonEncode({'chores': [], 'breaks': []}),
              200,
            );
          case '/api/v1/households/overview':
            return http.Response(
              jsonEncode({
                'id': 'h1',
                'name': 'Home',
                'timeZone': 'UTC',
                'version': 1,
                'role': 'owner',
                'membershipId': 'm1',
                'members': [
                  {
                    'membershipId': 'm1',
                    'userId': 'usr_a',
                    'role': 'owner',
                    'joinedAt': 1,
                  },
                ],
                'ownershipOffers': [],
              }),
              200,
            );
          case '/api/v1/together/feed':
            return http.Response(
              jsonEncode({
                'houseDone': 0,
                'houseTotal': 0,
                'scoreLabel': 'No jobs',
                'streakWeeks': 0,
                'events': [],
              }),
              200,
            );
          case '/api/v1/me/profile':
            return http.Response(
              jsonEncode({'userId': 'usr_a', 'displayName': 'Alex'}),
              200,
            );
          case '/api/v1/me/payment-cases':
          case '/api/v1/me/cases':
            return http.Response(jsonEncode({'cases': []}), 200);
          default:
            return http.Response('{}', 404);
        }
      }),
    );

    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: CalendarTab(
            client: client,
            householdId: 'h1',
            userId: 'usr_a',
            onAccessEnded: () {},
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Next up for you'), findsOneWidget);

    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: ChoresTab(
            client: client,
            householdId: 'h1',
            userId: 'usr_a',
            onAccessEnded: () {},
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('My break'), findsOneWidget);

    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: TogetherTab(
            client: client,
            householdId: 'h1',
            userId: 'usr_a',
            onAccessEnded: () {},
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.textContaining('No jobs'), findsOneWidget);

    await tester.pumpWidget(
      MaterialApp(
        home: AccountAndCasesScreen(
          client: client,
          onRefreshBootstrap: () {},
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Outstanding personal payment cases'), findsOneWidget);
  });
}
