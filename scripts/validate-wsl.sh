#!/usr/bin/env bash
# Invoke with bash from the repository root in the Ubuntu build account.
set -euo pipefail
root=$(pwd)
test -f "$root/apps/worker/wrangler.toml"
export ANDROID_HOME="$HOME/sdk/android"
export JAVA_HOME=/usr/lib/jvm/java-21-openjdk-amd64
export PATH="$HOME/sdk/node-v26.13.1-linux-x64/bin:$HOME/sdk/flutter/bin:$ANDROID_HOME/platform-tools:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"
export FLUTTER_SUPPRESS_ANALYTICS=true WRANGLER_SEND_METRICS=false
export GRADLE_OPTS="-Dorg.gradle.workers.max=3 -Dorg.gradle.jvmargs=-Xmx3500m"
mode=${1:-all}
case "$mode" in worker|android|all) ;; *) echo 'Choose worker, android or all' >&2; exit 2 ;; esac

# An isolated Linux copy keeps native dependencies off the Windows mount.
work=$(mktemp -d "$HOME/rota-check.XXXXXXXX")
echo "Build directory: $work"
mkdir -p "$work/apps/client" "$work/apps/worker/public/admin" "$work/packages" "$work/scripts"
cp .node-version .flutter-version "$work/"
cp -R apps/client/{lib,test,pubspec.yaml,pubspec.lock} "$work/apps/client/"
if [[ $mode != android ]]; then
  cp -R scripts/{check-env-guard.mjs,generate-api-client.mjs} "$work/scripts/"
  cp -R packages/{api-contract,test-fixtures} "$work/packages/"
  cp -R apps/worker/{package.json,package-lock.json,src,test,scripts,tsconfig.json,wrangler.toml,wrangler.product.toml,public-product} "$work/apps/worker/"
  cp apps/worker/public/admin/{index.html,check.js} "$work/apps/worker/public/admin/"
  (
    cd "$work/apps/worker"
    npm ci --no-audit --no-fund
    npm test
    npm run test:runtime
    npx --no-install wrangler deploy --dry-run
    npx --no-install wrangler deploy --config wrangler.product.toml --env staging --dry-run
    npx --no-install wrangler deploy --config wrangler.product.toml --env production --dry-run
  )
fi
if [[ $mode != worker ]]; then
  # Check the shared native toolchain before Gradle starts plugin builds.
  "$ANDROID_HOME/cmake/3.22.1/bin/cmake" --version
  "$ANDROID_HOME/cmake/3.22.1/bin/ninja" --version
  cp -R "$root/apps/client/android" "$work/apps/client/"
  cd "$work/apps/client"
  flutter pub get --enforce-lockfile
  flutter analyze
  flutter test --reporter expanded
  defines=()
  if [[ ${2:-} == --dev ]]; then
    for key in CLERK_PUBLISHABLE_KEY API_ORIGIN PROBE_FLAT; do
      value=$(grep "^$key=" "$root/apps/client/.env.local" | cut -d= -f2- | tr -d '\r')
      defines+=("--dart-define=$key=${value:?Missing $key}")
    done
  fi
  target=lib/main.dart
  if [[ ${2:-} == --product ]]; then
    target=lib/product/main.dart
  fi
  flutter build apk --debug --no-pub --target "$target" "${defines[@]}"
  apk=build/app/outputs/flutter-apk/app-debug.apk
  "$ANDROID_HOME/build-tools/36.0.0/apksigner" verify --verbose "$apk"
  mkdir -p "$root/apps/client/build/app/outputs/flutter-apk"
  output="$root/apps/client/$apk"
  if [[ ${2:-} == --product ]]; then
    output="$root/apps/client/build/app/outputs/flutter-apk/app-product-debug.apk"
  fi
  cp "$apk" "$output"
  sha256sum "$output"
fi
