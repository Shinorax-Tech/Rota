import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:rota_probe/product/invitation_link.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  test(
    'pending invitations survive restart and are isolated by origin',
    () async {
      FlutterSecureStorage.setMockInitialValues({});
      final origin = Uri.parse('https://invite.example.invalid');
      final token = List.filled(64, 'b').join();
      await PendingInvitationStore(origin).write(token);
      expect(await PendingInvitationStore(origin).read(), token);
      expect(
        await PendingInvitationStore(Uri.parse('https://other.invalid')).read(),
        isNull,
      );
      await PendingInvitationStore(origin).clear();
      expect(await PendingInvitationStore(origin).read(), isNull);
    },
  );
  test(
    'accepts only the configured HTTPS origin and a valid invitation route',
    () {
      final token = List.filled(64, 'a').join();
      final origin = invitationOrigin('https://invite.example.invalid')!;
      final link = invitationUrl(origin, token);
      expect(invitationFromRoute(link, origin), token);
      expect(invitationFromRoute(Uri.parse('/invite/$token'), origin), token);
      expect(
        invitationFromRoute(
          Uri.parse('https://wrong.invalid/invite/$token'),
          origin,
        ),
        isNull,
      );
      expect(
        invitationFromRoute(
          Uri.parse('https://invite.example.invalid/invite/$token?extra=1'),
          origin,
        ),
        isNull,
      );
      expect(invitationFromRoute(Uri.parse('/invite/short'), origin), isNull);
      expect(invitationOrigin('http://invite.example.invalid'), isNull);
    },
  );
}
