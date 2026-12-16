import 'dart:convert';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:rota_probe/core/api/api_client.g.dart';
import 'package:rota_probe/core/auth/session_persistor.dart';

void main() {
  test(
    'generated RotaApiClient decodes health and preserves ApiException requestId',
    () async {
      final client = MockClient((request) async {
        if (request.url.path == '/api/v1/health') {
          expect(request.headers.containsKey('Authorization'), isFalse);
          return http.Response(
            jsonEncode({
              'ok': true,
              'environment': 'staging',
              'registrationOpen': false,
            }),
            200,
          );
        }
        if (request.url.path == '/api/v1/admin/summary') {
          expect(request.headers['Authorization'], 'Bearer tok_123');
          return http.Response(
            jsonEncode({
              'error': {
                'code': 'FORBIDDEN',
                'message': 'Operator capability required.',
                'requestId': 'req-403-test',
              },
            }),
            403,
          );
        }
        if (request.url.path == '/api/v1/me/bootstrap') {
          expect(request.headers['Authorization'], 'Bearer tok_123');
          return http.Response(
            jsonEncode({'userId': 'usr_test', 'households': []}),
            200,
          );
        }
        return http.Response('{}', 404);
      });

      final api = RotaApiClient(
        origin: Uri.https('api.staging.rota.invalid'),
        tokenProvider: () async => 'tok_123',
        client: client,
      );

      final health = await api.getHealth();
      expect(health.ok, isTrue);
      expect(health.environment, 'staging');
      expect(health.registrationOpen, isFalse);
      expect((await api.getMyBootstrap()).userId, 'usr_test');

      await expectLater(
        api.getOperatorSummary(),
        throwsA(
          isA<ApiException>()
              .having((e) => e.statusCode, 'statusCode', 403)
              .having((e) => e.code, 'code', 'FORBIDDEN')
              .having((e) => e.requestId, 'requestId', 'req-403-test'),
        ),
      );
    },
  );

  test(
    'RotaSessionPersistor purges state and ContextGenerationGuard drops stale responses',
    () async {
      final storage = InMemorySessionStorage();
      final persistor = RotaSessionPersistor(storage);
      await persistor.initialize();
      await persistor.write<String>('clerk_session', 'secret_ref');
      expect(persistor.read<String>('clerk_session'), 'secret_ref');

      final guard = ContextGenerationGuard();
      final genAlpha = guard.switchContext(
        accountId: 'usr_C',
        flatId: 'flat_alpha',
      );
      expect(guard.isCurrent(genAlpha), isTrue);

      final genBeta = guard.switchContext(
        accountId: 'usr_C',
        flatId: 'flat_beta',
      );
      expect(guard.isCurrent(genAlpha), isFalse);
      expect(guard.isCurrent(genBeta), isTrue);

      await persistor.purgeOnSignOut();
      guard.resetOnRevocationOrSignOut();
      expect(persistor.read<String>('clerk_session'), isNull);
      expect(guard.isCurrent(genBeta), isFalse);
      expect(guard.accountId, isNull);
      expect(guard.flatId, isNull);
    },
  );
}
