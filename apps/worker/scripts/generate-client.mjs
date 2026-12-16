// Deliberately narrow generator for the two probe methods.
import { readFileSync, writeFileSync } from 'node:fs'
import { parse } from 'yaml'
import assert from 'node:assert/strict'
const source = readFileSync('../../packages/api-contract/probe.yaml','utf8')
const spec = parse(source)
const [path] = Object.keys(spec.paths)
const route = spec.paths[path]
const fields = Object.keys(spec.components.schemas.Note.properties)
assert.deepEqual(fields,['id','body'])
assert.deepEqual(route.post.requestBody.content['application/json'].schema.required,['body'])
const target = '../client/lib/probe.g.dart'
const output = `// Generated from packages/api-contract/probe.yaml. Do not edit.
import 'dart:convert';
import 'package:http/http.dart' as http;

typedef Note = ({${fields.map(f=>'String '+f).join(', ')}});
Note _read(Map<String, dynamic> data) =>
    (${fields.map(f=>f+": data['"+f+"'] as String").join(', ')});

class Probe {
  final Uri origin;
  final String flat;
  final Future<String> Function() token;
  Probe(this.origin, this.flat, this.token);

  Uri get _uri => origin.resolve('${path.replace('{flat}', '${Uri.encodeComponent(flat)}')}');

  Future<Map<String, dynamic>> _call(String method, [String? key, String? body]) async {
    final request = http.Request(method, _uri)..followRedirects = false;
    request.headers['Authorization'] = 'Bearer \${await token()}';
    if (key != null) {
      request.headers['${route.post.parameters[0].name}'] = key;
      request.headers['Content-Type'] = 'application/json';
      request.bodyBytes = utf8.encode(jsonEncode({'body': body}));
    }
    final response = await request.send().timeout(const Duration(seconds: 12));
    final bytes = await response.stream.toBytes().timeout(const Duration(seconds: 12));
    if (response.statusCode != 200) throw StateError('Probe request failed');
    return jsonDecode(utf8.decode(bytes)) as Map<String, dynamic>;
  }

  Future<List<Note>> ${route.get.operationId}() async {
    final data = await _call('GET');
    return (data['notes'] as List).cast<Map<String, dynamic>>().map(_read).toList();
  }

  Future<Note> ${route.post.operationId}(String key, String body) async =>
      _read(await _call('POST', key, body));
}
`
if (process.argv.includes('--check')) assert.equal(readFileSync(target,'utf8').replaceAll('\r\n','\n'),output)
else writeFileSync(target,output)
