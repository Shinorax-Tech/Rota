import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:rota_probe/core/auth/secure_persistor.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test(
    'persists Clerk values across instances and clears only its namespace',
    () async {
      FlutterSecureStorage.setMockInitialValues({});
      final first = SecureClerkPersistor(publishableKey: 'pk_test_one');
      final other = SecureClerkPersistor(publishableKey: 'pk_test_two');
      await first.initialize();
      await first.write('session', {'token': 'synthetic'});
      await other.write('session', 'other');
      final reopened = SecureClerkPersistor(publishableKey: 'pk_test_one');
      await reopened.initialize();
      expect(await reopened.read<Map<String, dynamic>>('session'), {
        'token': 'synthetic',
      });
      await reopened.clear();
      expect(await reopened.read<Object>('session'), isNull);
      expect(await other.read<String>('session'), 'other');
    },
  );

  test('queued write and delete preserve invocation order', () async {
    FlutterSecureStorage.setMockInitialValues({});
    final persistor = SecureClerkPersistor(publishableKey: 'pk_test_one');
    final write = persistor.write('session', 'synthetic');
    final delete = persistor.delete('session');
    await Future.wait([write, delete]);
    expect(await persistor.read<String>('session'), isNull);
  });
}
