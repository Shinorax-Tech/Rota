import 'package:flutter_test/flutter_test.dart';
import 'package:rota_probe/core/config/dev_origin.dart';

void main() {
  test('isAllowedApiOrigin allows HTTPS always and local HTTP only with pk_test_', () {
    expect(
      isAllowedApiOrigin(
        Uri.parse('https://api.rotatogether.com'),
        publishableKey: 'pk_live_abc',
      ),
      isTrue,
    );
    expect(
      isAllowedApiOrigin(
        Uri.parse('http://localhost:8787'),
        publishableKey: 'pk_test_abc',
      ),
      isTrue,
    );
    expect(
      isAllowedApiOrigin(
        Uri.parse('http://10.0.2.2:8787'),
        publishableKey: 'pk_test_abc',
      ),
      isTrue,
    );
    expect(
      isAllowedApiOrigin(
        Uri.parse('http://localhost:8787'),
        publishableKey: 'pk_live_abc',
      ),
      isFalse,
    );
    expect(
      isAllowedApiOrigin(
        Uri.parse('http://example.invalid:8787'),
        publishableKey: 'pk_test_abc',
      ),
      isFalse,
    );
  });
}
