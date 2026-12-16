import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:rota_probe/product/creation_recovery.dart';

void main() {
  test(
    'unfinished intent survives reopening and stays scoped to its account',
    () async {
      final dir = await Directory.systemTemp.createTemp('rota-recovery-');
      addTearDown(() => dir.delete(recursive: true));
      final first = CreationRecovery('usr_one', directory: () async => dir);
      await first.write(
        const CreationIntent('intent_1234567890', 'Home', 'UTC'),
      );
      final reopened = CreationRecovery('usr_one', directory: () async => dir);
      final restored = await reopened.read();
      expect(restored?.key, 'intent_1234567890');
      expect(restored?.name, 'Home');
      expect(
        await CreationRecovery('usr_two', directory: () async => dir).read(),
        isNull,
      );
      await reopened.clear();
      expect(await reopened.read(), isNull);
    },
  );
}
