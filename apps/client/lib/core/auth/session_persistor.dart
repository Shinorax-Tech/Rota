import 'package:clerk_auth/clerk_auth.dart' show Persistor;

abstract interface class SessionStorageBackend {
  Future<void> initialize();
  void terminate();
  Object? readValue(String key);
  Future<void> writeValue(String key, Object? value);
  Future<void> deleteValue(String key);
  Future<void> clearAll();
}

class InMemorySessionStorage implements SessionStorageBackend {
  final Map<String, Object?> _store = <String, Object?>{};

  @override
  Future<void> initialize() async {}

  @override
  void terminate() => _store.clear();

  @override
  Object? readValue(String key) => _store[key];

  @override
  Future<void> writeValue(String key, Object? value) async {
    _store[key] = value;
  }

  @override
  Future<void> deleteValue(String key) async {
    _store.remove(key);
  }

  @override
  Future<void> clearAll() async {
    _store.clear();
  }
}

class RotaSessionPersistor implements Persistor {
  final SessionStorageBackend backend;

  RotaSessionPersistor(this.backend);

  @override
  Future<void> initialize() => backend.initialize();

  @override
  void terminate() => backend.terminate();

  @override
  T? read<T>(String key) => backend.readValue(key) as T?;

  @override
  Future<void> write<T>(String key, T value) => backend.writeValue(key, value);

  @override
  Future<void> delete(String key) => backend.deleteValue(key);

  Future<void> purgeOnSignOut() => backend.clearAll();
}

class ContextGenerationGuard {
  int _generation = 0;
  String? _accountId;
  String? _flatId;

  int get generation => _generation;
  String? get accountId => _accountId;
  String? get flatId => _flatId;

  int switchContext({String? accountId, String? flatId}) {
    _generation += 1;
    _accountId = accountId;
    _flatId = flatId;
    return _generation;
  }

  int resetOnRevocationOrSignOut() {
    _generation += 1;
    _accountId = null;
    _flatId = null;
    return _generation;
  }

  bool isCurrent(int capturedGeneration) => _generation == capturedGeneration;
}
