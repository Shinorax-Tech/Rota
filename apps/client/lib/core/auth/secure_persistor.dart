import 'dart:convert';

import 'package:clerk_auth/clerk_auth.dart' show Persistor;
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

/// Serializes Clerk values into platform-protected storage, scoped to an issuer.
class SecureClerkPersistor implements Persistor {
  SecureClerkPersistor({
    required String publishableKey,
    FlutterSecureStorage? storage,
  }) : _storage = storage ?? const FlutterSecureStorage(),
       _prefix = 'rota.clerk.${base64Url.encode(utf8.encode(publishableKey))}.';

  final FlutterSecureStorage _storage;
  final String _prefix;
  Future<void> _pending = Future.value();

  Future<void> _enqueue(Future<void> Function() operation) {
    final next = _pending.then((_) => operation());
    // A failed operation must not prevent a later explicit deletion.
    _pending = next.catchError((Object _) {});
    return next;
  }

  @override
  Future<void> initialize() async {}

  @override
  void terminate() {}

  @override
  Future<T?> read<T>(String key) async {
    await _pending;
    final data = await _storage.read(key: '$_prefix$key');
    return data == null ? null : jsonDecode(data) as T?;
  }

  @override
  Future<void> write<T>(String key, T value) => _enqueue(
    () => _storage.write(key: '$_prefix$key', value: jsonEncode(value)),
  );

  @override
  Future<void> delete(String key) =>
      _enqueue(() => _storage.delete(key: '$_prefix$key'));

  /// Delete only this Clerk instance's values, never other app secrets.
  Future<void> clear() => _enqueue(() async {
    final entries = await _storage.readAll();
    for (final key
        in entries.keys.where((key) => key.startsWith(_prefix)).toList()) {
      await _storage.delete(key: key);
    }
  });
}
