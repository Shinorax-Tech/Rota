// Generated from packages/api-contract/probe.yaml. Do not edit.
import 'dart:convert';
import 'package:http/http.dart' as http;

typedef Note = ({String id, String body});
Note _read(Map<String, dynamic> data) =>
    (id: data['id'] as String, body: data['body'] as String);

class Probe {
  final Uri origin;
  final String flat;
  final Future<String> Function() token;
  Probe(this.origin, this.flat, this.token);

  Uri get _uri => origin.resolve('/api/v1/flats/${Uri.encodeComponent(flat)}/notes');

  Future<Map<String, dynamic>> _call(String method, [String? key, String? body]) async {
    final request = http.Request(method, _uri)..followRedirects = false;
    request.headers['Authorization'] = 'Bearer ${await token()}';
    if (key != null) {
      request.headers['Idempotency-Key'] = key;
      request.headers['Content-Type'] = 'application/json';
      request.bodyBytes = utf8.encode(jsonEncode({'body': body}));
    }
    final response = await request.send().timeout(const Duration(seconds: 12));
    final bytes = await response.stream.toBytes().timeout(const Duration(seconds: 12));
    if (response.statusCode != 200) throw StateError('Probe request failed');
    return jsonDecode(utf8.decode(bytes)) as Map<String, dynamic>;
  }

  Future<List<Note>> listNotes() async {
    final data = await _call('GET');
    return (data['notes'] as List).cast<Map<String, dynamic>>().map(_read).toList();
  }

  Future<Note> createNote(String key, String body) async =>
      _read(await _call('POST', key, body));
}
