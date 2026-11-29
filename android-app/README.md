# JalMeter Native Android App (Kotlin + Jetpack Compose)

This directory contains the native Android Kotlin + Jetpack Compose implementation targeting the same Cloud Firestore database (`ai-studio-c9aea817-767f-4acd-88d3-9b30205cf69a`) and Firebase Auth project (`plenary-groove-64cnq`) as the web app.

## Features Implemented
- **Google Sign-In + Multi-Phone Workspace Sync**: Sign in with Google (`FirebaseAuth`) and sync live across up to 4 phones (same Google account or 6-character workspace invite code).
- **Single Active Motor Lock**: `runTransaction` on `workspaces/{id}/motorState/current` ensures only one motor run can be active or paused at any time across all phones.
- **Offline Persistence & Sync Status**: `PersistentCacheSettings` caches reads/writes offline and displays `"Synced"`, `"Syncing..."`, or `"Offline - Changes queued"`.
- **Power-Cut Pause/Resume & Proportional Billing**: Excludes outage duration and calculates `Charge = (Billable Minutes / 60.0) * Hourly Rate` with snapshotted hourly rate.
- **Farmers, Multiple Farms, Manual Editing & Date-Range Reports**: Full Compose UI with large outdoor-friendly Start / Pause / Resume / Stop buttons.

## Setup in Android Studio
1. Open `android-app` in Android Studio (Meerkat or newer).
2. Download `google-services.json` from Firebase project `plenary-groove-64cnq` (register Android package `com.jalmeter.app` with your debug SHA-1) and place it in `android-app/app/google-services.json`.
3. Set `DEFAULT_WEB_CLIENT_ID` in `MainActivity.kt` to `328453539320-mh717v6o5sj5fcj2n91dd3m755p6nrhn.apps.googleusercontent.com`.
4. Sync Gradle and run on Android 8.0+ (API 26+).
