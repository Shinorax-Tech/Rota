import 'dart:convert';
import 'dart:io';

import 'package:path_provider/path_provider.dart';

class CreationIntent {
  const CreationIntent(this.key, this.name, this.timeZone);
  final String key;
  final String name;
  final String timeZone;
}

/// Stores only this account's unfinished creation request in app-private storage.
class CreationRecovery {
  CreationRecovery(this.accountId, {Future<Directory> Function()? directory})
    : _directory = directory ?? getApplicationSupportDirectory;
  final String accountId;
  final Future<Directory> Function() _directory;

  Future<File> _file() async {
    if (!RegExp(r'^usr_[a-zA-Z0-9-]+$').hasMatch(accountId)) {
      throw StateError('Invalid account');
    }
    final directory = await _directory();
    return File('${directory.path}/creation-$accountId.json');
  }

  Future<CreationIntent?> read() async {
    final file = await _file();
    if (!await file.exists()) return null;
    final value = jsonDecode(await file.readAsString()) as Map<String, dynamic>;
    return CreationIntent(
      value['key'] as String,
      value['name'] as String,
      value['timeZone'] as String,
    );
  }

  Future<void> write(CreationIntent intent) async {
    final file = await _file();
    await file.writeAsString(
      jsonEncode({
        'key': intent.key,
        'name': intent.name,
        'timeZone': intent.timeZone,
      }),
      flush: true,
    );
  }

  Future<void> clear() async {
    final file = await _file();
    if (await file.exists()) await file.delete();
  }
}
