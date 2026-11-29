# JalMeter Native Android App (Kotlin + Jetpack Compose)

This directory contains the native Android Kotlin + Jetpack Compose project (`com.jalmeter.app`) connected to the shared Firebase Auth & Cloud Firestore database (`plenary-groove-64cnq` / `ai-studio-c9aea817-767f-4acd-88d3-9b30205cf69a`).

## Included Features
- **Google Sign-In (Credential Manager + Firebase Auth)**: Data lives in Cloud Firestore under your account.
- **Multi-Phone Real-Time Sync**: Connect 2–3 additional Android phones via the same Google account or the 6-character Workspace Invite Code in Settings.
- **Single Active Motor Lock**: `runTransaction` on `workspaces/{id}/motorState/current` prevents overlapping runs across all phones.
- **Sync Status Badge**: Shows `"Synced"`, `"Syncing..."`, `"Offline - Changes queued"`, or `"Offline"` with persistent local offline cache.
- **Power-Cut Pause/Resume & Proportional Billing**: Excludes outage minutes and computes `Charge = (Billable Minutes / 60) * Hourly Rate` with hourly rate snapshotted per session.
- **Farmers, Multiple Farms, Manual Editing & Reports**: Add/edit/delete past sessions, filter reports by Farmer, Farm, Date, or Custom Date Range.

## How to Build the `.apk`

Because this web workspace sandbox does not have the Android SDK, JDK, or Gradle installed, build the `.apk` using either **Android Studio** or **GitHub Actions**:

### Option 1: Build in Android Studio (Local)
1. Download `google-services.json` from Firebase Console for project `plenary-groove-64cnq` (add Android app with package name `com.jalmeter.app` and your keystore SHA-1 / SHA-256).
2. Place `google-services.json` at `android-app/app/google-services.json`.
3. Open the `android-app` folder in **Android Studio**.
4. Wait for Gradle Sync, then click **Build > Build Bundle(s) / APK(s) > Build APK(s)**.
5. Install `android-app/app/build/outputs/apk/debug/app-debug.apk` on your Android phones (Android 8.0+ / API 26+).

### Option 2: Build via GitHub Actions (No Local Android Studio Needed)
1. Push this repository to GitHub (`.github/workflows/build-apk.yml` is inside `android-app/.github/workflows/build-apk.yml` — copy it to your repo root `.github/workflows/build-apk.yml`).
2. Add your `google-services.json` contents as a GitHub Repository Secret named `GOOGLE_SERVICES_JSON` (or commit `android-app/app/google-services.json`).
3. Run the **Build JalMeter Debug APK** workflow and download `app-debug.apk` from the build artifacts.
