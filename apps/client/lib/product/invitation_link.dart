import 'dart:convert';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';

/// Only HTTPS invitation origins without credentials, paths or query strings
/// are usable for creating or accepting absolute invitation links.
Uri? invitationOrigin(String value) {
  final uri = Uri.tryParse(value);
  if (uri == null ||
      uri.scheme != 'https' ||
      uri.host.isEmpty ||
      uri.userInfo.isNotEmpty ||
      (uri.path.isNotEmpty && uri.path != '/') ||
      uri.hasQuery ||
      uri.hasFragment)
    return null;
  return uri;
}

String? invitationFromRoute(Uri route, Uri? origin) {
  if (route.hasQuery || route.hasFragment || route.userInfo.isNotEmpty)
    return null;
  if (route.hasScheme || route.hasAuthority) {
    if (origin == null ||
        route.scheme != 'https' ||
        route.host != origin.host ||
        route.port != origin.port)
      return null;
  }
  final parts = route.pathSegments;
  if (parts.length != 2 ||
      parts.first != 'invite' ||
      !RegExp(r'^[0-9a-f]{64}$').hasMatch(parts.last))
    return null;
  return parts.last;
}

Uri invitationUrl(Uri origin, String token) =>
    origin.replace(pathSegments: ['invite', token]);

class PendingInvitationStore {
  PendingInvitationStore(Uri origin, {FlutterSecureStorage? storage})
    : _storage = storage ?? const FlutterSecureStorage(),
      _key = 'rota.invitation.${base64Url.encode(utf8.encode(origin.origin))}';
  final FlutterSecureStorage _storage;
  final String _key;

  Future<String?> read() async {
    final value = await _storage.read(key: _key);
    return value != null && RegExp(r'^[0-9a-f]{64}$').hasMatch(value)
        ? value
        : null;
  }

  Future<void> write(String token) => _storage.write(key: _key, value: token);
  Future<void> clear() => _storage.delete(key: _key);
}
