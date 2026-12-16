/// Returns true when [origin] is valid for the configured [publishableKey].
///
/// HTTPS origins are always accepted. Plain HTTP is permitted only for local
/// loopback/emulator development hosts alongside a Clerk test publishable key.
bool isAllowedApiOrigin(Uri? origin, {required String publishableKey}) {
  if (origin == null || origin.host.isEmpty || origin.userInfo.isNotEmpty) {
    return false;
  }
  if (origin.scheme == 'https') return true;
  if (origin.scheme == 'http' && publishableKey.startsWith('pk_test_')) {
    const localHosts = {'localhost', '127.0.0.1', '10.0.2.2', '::1'};
    return localHosts.contains(origin.host);
  }
  return false;
}
