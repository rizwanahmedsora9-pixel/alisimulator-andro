# Android APK builds

The **Build Android APK** GitHub Actions workflow runs on pushes, pull requests,
and manual dispatch. Download `AliSim-debug-apk` from the workflow run's
Artifacts section and extract the APK to install it. This is a debug-signed APK
for testing, not a production release.

The workflow builds the Vite frontend and generates a Capacitor Android project
for each run. It does **not** package the Express server or Python/Unicorn
worker. Features that call `/api/` (including live Unicorn emulation and
server-side firmware extraction) therefore will not work in this APK without a
separately deployed backend and corresponding app integration. Client-side
features can still be used.
