import 'dart:math';
import 'package:clerk_auth/clerk_auth.dart' show Persistor;
import 'package:clerk_flutter/clerk_flutter.dart';
import 'package:material_ui/material_ui.dart';
import 'core/config/dev_origin.dart';
import 'probe.g.dart';

const publishableKey = String.fromEnvironment('CLERK_PUBLISHABLE_KEY');
const base = String.fromEnvironment('API_ORIGIN');
const flat = String.fromEnvironment('PROBE_FLAT');

void main() => runApp(const RotaProbe());

// The probe intentionally requires a fresh sign-in after process restart.
class SessionMemory implements Persistor {
  final _values = <String, Object?>{};
  @override
  Future<void> initialize() async {}
  @override
  void terminate() => _values.clear();
  @override
  T? read<T>(String key) => _values[key] as T?;
  @override
  Future<void> write<T>(String key, T value) async {
    _values[key] = value;
  }

  @override
  Future<void> delete(String key) async {
    _values.remove(key);
  }
}

class RotaProbe extends StatelessWidget {
  const RotaProbe({super.key});

  @override
  Widget build(BuildContext context) {
    final origin = Uri.tryParse(base);
    if (!publishableKey.startsWith('pk_test_') ||
        !isAllowedApiOrigin(origin, publishableKey: publishableKey) ||
        !RegExp(r'^[a-zA-Z0-9_-]{1,64}$').hasMatch(flat)) {
      return const MaterialApp(
        home: Scaffold(
          body: Center(
            child: Text('Configure a test Clerk instance, HTTPS API and flat.'),
          ),
        ),
      );
    }
    return ClerkAuth(
      config: ClerkAuthConfig(
        publishableKey: publishableKey,
        persistor: SessionMemory(),
      ),
      child: MaterialApp(
        theme: ThemeData(colorSchemeSeed: const Color(0xff7651bd)),
        home: Scaffold(
          appBar: AppBar(title: const Text('Rota · Connection test')),
          body: SafeArea(
            child: ClerkAuthBuilder(
              signedOutBuilder: (_, auth) => const ClerkAuthentication(),
              signedInBuilder: (_, auth) => CheckPanel(
                probe: Probe(
                  origin!,
                  flat,
                  () async => (await auth.sessionToken()).jwt,
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class CheckPanel extends StatefulWidget {
  final Probe probe;
  const CheckPanel({super.key, required this.probe});

  @override
  State<CheckPanel> createState() => _CheckPanelState();
}

class _CheckPanelState extends State<CheckPanel> {
  bool busy = false;
  String status = 'Ready to test a private write and read.';
  String? requestKey;

  Future<void> check() async {
    setState(() => busy = true);
    try {
      final random = Random.secure();
      requestKey ??= List.generate(
        16,
        (_) => random.nextInt(256).toRadixString(16).padLeft(2, '0'),
      ).join();
      final saved = await widget.probe.createNote(
        requestKey!,
        'Synthetic mobile check',
      );
      final notes = await widget.probe.listNotes();
      if (!notes.contains(saved)) throw StateError('Missing note');
      requestKey = null;
      status = 'Verified the write and read in the selected flat.';
    } catch (_) {
      status = 'Check your connection and test membership, then retry.';
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => ListView(
    padding: const EdgeInsets.all(24),
    children: [
      Text(status),
      const SizedBox(height: 16),
      FilledButton(
        onPressed: busy ? null : check,
        child: Text(busy ? 'Checking…' : 'Run connection test'),
      ),
    ],
  );
}
