import 'dart:math';

import 'package:clerk_flutter/clerk_flutter.dart';
import 'package:flutter/material.dart' as flutter;
import 'package:material_ui/material_ui.dart';

import '../core/api/api_client.g.dart';
import '../core/auth/secure_persistor.dart';
import '../core/config/dev_origin.dart';
import 'account_screens.dart';
import 'creation_recovery.dart';
import 'admission.dart';
import 'household_shell.dart';
import 'invitation_link.dart';

const _publishableKey = String.fromEnvironment('CLERK_PUBLISHABLE_KEY');
const _base = String.fromEnvironment('API_ORIGIN');
const _invitationBase = String.fromEnvironment('INVITATION_ORIGIN');
final _persistor = SecureClerkPersistor(publishableKey: _publishableKey);

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const ProductApp());
}

class ProductApp extends StatefulWidget {
  const ProductApp({super.key});

  @override
  State<ProductApp> createState() => _ProductAppState();
}

class _ProductAppState extends State<ProductApp> with WidgetsBindingObserver {
  String? _invitation;
  final Uri? _invitationOrigin = invitationOrigin(_invitationBase);
  PendingInvitationStore? _invitationStore;
  Future<void> _invitationWrites = Future.value();
  int _invitationGeneration = 0;
  bool _invitationStorageError = false;
  bool _signingOut = false;
  bool _detachedForSignOut = false;
  bool _signOutStorageError = false;
  bool _remoteSignOutFailed = false;

  Future<void> _signOut(Future<void> Function() remoteSignOut) async {
    if (_signingOut) return;
    _invitationGeneration++;
    setState(() {
      _signingOut = true;
      _invitation = null;
      _remoteSignOutFailed = false;
    });
    try {
      await remoteSignOut();
    } catch (_) {
      _remoteSignOutFailed = true;
    }
    if (!mounted) return;
    // Dispose the old Clerk state before clearing its secure storage.
    setState(() => _detachedForSignOut = true);
    await WidgetsBinding.instance.endOfFrame;
    await _finishSignOut();
  }

  Future<void> _finishSignOut() async {
    try {
      await _invitationWrites;
      await _invitationStore?.clear();
      await _persistor.clear();
      if (!mounted) return;
      setState(() {
        _signOutStorageError = false;
        _detachedForSignOut = false;
        _signingOut = false;
      });
    } catch (_) {
      if (mounted) setState(() => _signOutStorageError = true);
    }
  }

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    if (_invitationOrigin != null) {
      _invitationStore = PendingInvitationStore(_invitationOrigin);
    }
    final initial = Uri.tryParse(
      WidgetsBinding.instance.platformDispatcher.defaultRouteName,
    );
    if (initial != null)
      _invitation = invitationFromRoute(initial, _invitationOrigin);
    if (_invitation != null) {
      _rememberInvitation(_invitation!);
    } else {
      _restoreInvitation();
    }
  }

  void _rememberInvitation(String token) {
    _invitationGeneration++;
    final store = _invitationStore;
    if (store == null) return;
    _invitationWrites = _invitationWrites
        .then((_) => store.write(token))
        .catchError((Object _) {
          if (mounted) setState(() => _invitationStorageError = true);
        });
  }

  Future<void> _restoreInvitation() async {
    final store = _invitationStore;
    if (store == null) return;
    final generation = _invitationGeneration;
    try {
      final token = await store.read();
      if (mounted && token != null && generation == _invitationGeneration) {
        setState(() => _invitation = token);
      }
    } catch (_) {
      if (mounted) setState(() => _invitationStorageError = true);
    }
  }

  void _closeInvitation() {
    _invitationGeneration++;
    setState(() => _invitation = null);
    final store = _invitationStore;
    if (store != null) {
      _invitationWrites = _invitationWrites
          .then((_) => store.clear())
          .catchError((Object _) {
            if (mounted) setState(() => _invitationStorageError = true);
          });
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  Future<bool> didPushRouteInformation(
    RouteInformation routeInformation,
  ) async {
    final token = invitationFromRoute(routeInformation.uri, _invitationOrigin);
    if (token == null) return false;
    if (_signingOut) return false;
    _rememberInvitation(token);
    setState(() => _invitation = token);
    return true;
  }

  @override
  Widget build(BuildContext context) {
    if (_detachedForSignOut) {
      return MaterialApp(
        home: Scaffold(
          body: Center(
            child: _signOutStorageError
                ? Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Text('Could not clear this device’s session.'),
                      TextButton(
                        onPressed: _finishSignOut,
                        child: const Text('Try again'),
                      ),
                    ],
                  )
                : const CircularProgressIndicator(),
          ),
        ),
      );
    }
    final origin = Uri.tryParse(_base);
    if (!(_publishableKey.startsWith('pk_test_') ||
            _publishableKey.startsWith('pk_live_')) ||
        !isAllowedApiOrigin(origin, publishableKey: _publishableKey)) {
      return const MaterialApp(
        home: Scaffold(
          body: Center(child: Text('App configuration is missing.')),
        ),
      );
    }
    final validOrigin = origin!;
    return MaterialApp(
      title: 'Rota',
      initialRoute: '/',
      theme: ThemeData(colorSchemeSeed: const Color(0xff7651bd)),
      darkTheme: ThemeData(
        colorSchemeSeed: const Color(0xffc4b5fd),
        brightness: Brightness.dark,
        scaffoldBackgroundColor: const Color(0xff0d0a14),
      ),
      builder: (context, child) => Stack(
        children: [
          Offstage(offstage: _signingOut, child: child),
          if (_signingOut)
            const ColoredBox(
              color: Color(0xffffffff),
              child: Center(child: CircularProgressIndicator()),
            ),
        ],
      ),
      home: ClerkAuth(
        config: ClerkAuthConfig(
          publishableKey: _publishableKey,
          persistor: _persistor,
        ),
        child: Scaffold(
          appBar: AppBar(
            title: const Text('Rota'),
            actions: [
              ClerkAuthBuilder(
                signedOutBuilder: (_, auth) => const SizedBox.shrink(),
                signedInBuilder: (_, auth) => TextButton(
                  onPressed: () => _signOut(auth.signOut),
                  child: const Text('Sign out'),
                ),
              ),
            ],
          ),
          body: SafeArea(
            child: Column(
              children: [
                if (_invitationStorageError)
                  const Text(
                    'Invitation could not be saved on this device. Keep the link until your request is complete.',
                  ),
                Expanded(
                  child: ClerkAuthBuilder(
                    signedOutBuilder: (_, auth) => Column(
                      children: [
                        if (_remoteSignOutFailed)
                          const Text(
                            'Signed out on this device. The remote session could not be revoked.',
                          ),
                        Expanded(
                          child: flutter.Localizations(
                            locale: const flutter.Locale('en', 'US'),
                            delegates: const [
                              flutter.DefaultMaterialLocalizations.delegate,
                              flutter.DefaultWidgetsLocalizations.delegate,
                            ],
                            child: ClerkAuthentication(),
                          ),
                        ),
                      ],
                    ),
                    signedInBuilder: (_, auth) => BootstrapScreen(
                      client: RotaApiClient(
                        origin: validOrigin,
                        tokenProvider: () async =>
                            (await auth.sessionToken()).jwt,
                      ),
                      invitation: _invitation,
                      invitationOrigin: _invitationOrigin,
                      onInvitationClosed: _closeInvitation,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class BootstrapScreen extends StatefulWidget {
  const BootstrapScreen({
    super.key,
    required this.client,
    this.invitation,
    this.invitationOrigin,
    this.onInvitationClosed,
  });
  final RotaApiClient client;
  final String? invitation;
  final Uri? invitationOrigin;
  final VoidCallback? onInvitationClosed;

  @override
  State<BootstrapScreen> createState() => _BootstrapScreenState();
}

class _BootstrapScreenState extends State<BootstrapScreen> {
  late Future<BootstrapResponse> bootstrap;
  bool creating = false;
  bool joining = false;
  Map<String, dynamic>? selected;
  String? notice;
  Future<CreationIntent?>? recoveryFuture;

  void _handleAccessEnded() {
    setState(() {
      selected = null;
      notice = 'Access to that household ended.';
      bootstrap = widget.client.getMyBootstrap();
    });
  }

  @override
  void initState() {
    super.initState();
    bootstrap = widget.client.getMyBootstrap();
    joining = widget.invitation != null;
  }

  @override
  void didUpdateWidget(covariant BootstrapScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.invitation != null &&
        widget.invitation != oldWidget.invitation) {
      joining = true;
      selected = null;
      creating = false;
    }
  }

  @override
  Widget build(BuildContext context) => Center(
    child: Padding(
      padding: const EdgeInsets.all(24),
      child: FutureBuilder<BootstrapResponse>(
        future: bootstrap,
        builder: (context, snapshot) {
          if (snapshot.connectionState != ConnectionState.done) {
            return const CircularProgressIndicator();
          }
          if (snapshot.hasError) {
            return Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Text('Could not connect to your account.'),
                TextButton(
                  onPressed: () => setState(() {
                    bootstrap = widget.client.getMyBootstrap();
                  }),
                  child: const Text('Try again'),
                ),
              ],
            );
          }
          final recovery = CreationRecovery(snapshot.data!.userId);
          recoveryFuture ??= recovery.read();
          return FutureBuilder<CreationIntent?>(
            future: recoveryFuture,
            builder: (context, recoverySnapshot) {
              if (recoverySnapshot.connectionState != ConnectionState.done) {
                return const CircularProgressIndicator();
              }
              if (recoverySnapshot.hasError) {
                return const Text(
                  'Could not read the unfinished request. Please try again later.',
                );
              }
              final households = snapshot.data!.households
                  .map((value) => Map<String, dynamic>.from(value as Map))
                  .toList();
              if (joining && recoverySnapshot.data == null) {
                return JoinHousehold(
                  key: ValueKey(widget.invitation),
                  client: widget.client,
                  invitation: widget.invitation,
                  invitationOrigin: widget.invitationOrigin,
                  onBack: () {
                    setState(() => joining = false);
                    widget.onInvitationClosed?.call();
                  },
                );
              }
              if (creating ||
                  households.isEmpty ||
                  recoverySnapshot.data != null) {
                return Column(
                  children: [
                    Expanded(
                      child: CreateHouseholdForm(
                        client: widget.client,
                        recovery: recovery,
                        restored: recoverySnapshot.data,
                        onCreated: () => setState(() {
                          creating = false;
                          selected = null;
                          recoveryFuture = null;
                          bootstrap = widget.client.getMyBootstrap();
                        }),
                      ),
                    ),
                    if (recoverySnapshot.data == null)
                      TextButton(
                        onPressed: () => setState(() => joining = true),
                        child: const Text('Join with invitation'),
                      ),
                    if (recoverySnapshot.data == null)
                      TextButton(
                        onPressed: () => setState(
                          () => bootstrap = widget.client.getMyBootstrap(),
                        ),
                        child: const Text('Refresh households'),
                      ),
                    if (recoverySnapshot.data == null)
                      TextButton(
                        onPressed: () => Navigator.of(context).push(
                          MaterialPageRoute<void>(
                            builder: (_) => AccountAndCasesScreen(
                              client: widget.client,
                              onRefreshBootstrap: () => setState(
                                () =>
                                    bootstrap = widget.client.getMyBootstrap(),
                              ),
                            ),
                          ),
                        ),
                        child: const Text('Account & payment cases'),
                      ),
                  ],
                );
              }
              if (selected != null) {
                return HouseholdShell(
                  client: widget.client,
                  userId: snapshot.data!.userId,
                  householdId: selected!['id'] as String,
                  householdName: selected!['name'] as String,
                  role: selected!['role'] as String,
                  invitationOrigin: widget.invitationOrigin,
                  onSwitchHousehold: () => setState(() => selected = null),
                  onAccessEnded: _handleAccessEnded,
                  onOverviewChanged: () => setState(() {
                    bootstrap = widget.client.getMyBootstrap();
                  }),
                );
              }
              return ListView(
                shrinkWrap: true,
                children: [
                  if (notice != null) Text(notice!),
                  Text(
                    'Choose a household',
                    style: Theme.of(context).textTheme.headlineSmall,
                  ),
                  for (final household in households)
                    ListTile(
                      title: Text(household['name'] as String),
                      subtitle: Text(household['role'] as String),
                      onTap: () => setState(() => selected = household),
                    ),
                  TextButton(
                    onPressed: () => setState(() => creating = true),
                    child: const Text('Create another household'),
                  ),
                  TextButton(
                    onPressed: () => setState(() => joining = true),
                    child: const Text('Join with invitation'),
                  ),
                  TextButton(
                    onPressed: () => Navigator.of(context).push(
                      MaterialPageRoute<void>(
                        builder: (_) => AccountAndCasesScreen(
                          client: widget.client,
                          onRefreshBootstrap: () => setState(
                            () => bootstrap = widget.client.getMyBootstrap(),
                          ),
                        ),
                      ),
                    ),
                    child: const Text('Account & payment cases'),
                  ),
                  TextButton(
                    onPressed: () => setState(
                      () => bootstrap = widget.client.getMyBootstrap(),
                    ),
                    child: const Text('Refresh'),
                  ),
                ],
              );
            },
          );
        },
      ),
    ),
  );
}

class CreateHouseholdForm extends StatefulWidget {
  const CreateHouseholdForm({
    super.key,
    required this.client,
    this.onCreated,
    this.recovery,
    this.restored,
  });
  final RotaApiClient client;
  final VoidCallback? onCreated;
  final CreationRecovery? recovery;
  final CreationIntent? restored;

  @override
  State<CreateHouseholdForm> createState() => _CreateHouseholdFormState();
}

class _CreateHouseholdFormState extends State<CreateHouseholdForm> {
  final name = TextEditingController();
  final zone = TextEditingController();
  bool busy = false;
  String? key;
  CreateHouseholdRequest? pending;
  String? message;
  CreateHouseholdResponse? created;
  bool intentSaved = false;

  @override
  void initState() {
    super.initState();
    final restored = widget.restored;
    if (restored != null) {
      intentSaved = true;
      key = restored.key;
      name.text = restored.name;
      zone.text = restored.timeZone;
      pending = CreateHouseholdRequest(
        name: restored.name,
        timeZone: restored.timeZone,
      );
      message = 'An earlier creation request needs confirmation.';
    }
  }

  @override
  void dispose() {
    name.dispose();
    zone.dispose();
    super.dispose();
  }

  Future<void> submit() async {
    if (busy) return;
    if (pending == null &&
        (name.text.trim().isEmpty || zone.text.trim().isEmpty)) {
      setState(() => message = 'Enter a household name and time zone.');
      return;
    }
    final random = Random.secure();
    key ??= List.generate(
      16,
      (_) => random.nextInt(256).toRadixString(16).padLeft(2, '0'),
    ).join();
    pending ??= CreateHouseholdRequest(
      name: name.text.trim(),
      timeZone: zone.text.trim(),
    );
    setState(() {
      busy = true;
      message = null;
    });
    try {
      if (!intentSaved) {
        await widget.recovery?.write(
          CreationIntent(key!, pending!.name, pending!.timeZone),
        );
        intentSaved = true;
      }
      final result = await widget.client.createHousehold(pending!, key!);
      await widget.recovery?.clear();
      if (!mounted) return;
      if (widget.onCreated != null) {
        widget.onCreated!();
      } else {
        setState(() => created = result);
      }
    } on ApiException catch (error) {
      if (!mounted) return;
      if (error.statusCode == 400) {
        try {
          await widget.recovery?.clear();
        } catch (_) {
          if (mounted)
            setState(
              () => message =
                  'Could not clear the saved request. Retry when storage is available.',
            );
          return;
        }
      }
      if (!mounted) return;
      setState(() {
        if (error.statusCode == 400) {
          key = null;
          pending = null;
          intentSaved = false;
          message = 'Check the name and time zone, then try again.';
        } else {
          message = 'Could not confirm creation. Retry the same request.';
        }
      });
    } catch (_) {
      if (!mounted) return;
      setState(
        () => message = 'Could not confirm creation. Retry the same request.',
      );
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (created != null) {
      return Text(
        'Created ${created!.name}. Invitations are not yet available.',
      );
    }
    return ListView(
      shrinkWrap: true,
      children: [
        Text(
          'Create a household',
          style: Theme.of(context).textTheme.headlineSmall,
        ),
        TextField(
          controller: name,
          enabled: !busy && pending == null,
          decoration: const InputDecoration(labelText: 'Household name'),
        ),
        TextField(
          controller: zone,
          enabled: !busy && pending == null,
          decoration: const InputDecoration(
            labelText: 'Time zone',
            helperText: 'For example, Asia/Kolkata',
          ),
        ),
        if (message != null) Text(message!),
        FilledButton(
          onPressed: busy ? null : submit,
          child: Text(
            busy
                ? 'Creating…'
                : pending == null
                ? 'Create household'
                : 'Retry creation',
          ),
        ),
      ],
    );
  }
}
