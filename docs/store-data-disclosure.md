# Store data disclosure inventory

Source audit date: 2026-09-19. This inventory describes current source behavior, not a final native-store declaration.

## Local data

Browser `localStorage` holds the active pay period (dates, cadence, income, rollover), bills (including names, amounts, due/paid dates, categories and notes), expenses (names, amounts, dates, categories), Repeating item templates (recurring bills and planned items), pay-period History snapshots, category targets and custom/order settings, sort mode, preferences, active tab, setup draft, operational backup/recovery timestamps, and a one-time flag (`leftly.offlineReadyNoticeSeen`) recording that the web app's "works offline" note was shown. Local reset clears these keys.

## Durable copy in the Android app (LFT-008)

In the Android app, Leftly also keeps one snapshot of its `leftly.*` keys (except screen position and one-time notices) in Capacitor Preferences under `leftly.durableSnapshot.v1`. This is on-device app storage that the OS does not reclaim the way it can reclaim WebView storage. If WebView storage has lost the budget at launch, the snapshot is copied back. Like all app data, it is deleted when the app is uninstalled or its data is cleared. Reset clears it immediately. Nothing is sent off the device.

The Overview backup reminder stores `leftly.backupReminderSnoozedUntil` when the person taps Later.

## Account and authentication data

**Android 1.0:** cloud backup and sign-in are hidden in the Android app (LFT-007), so the app itself sends no budget or account data anywhere. The sections below describe the website, where cloud backup is still optional.

Optional cloud backup uses Supabase Auth magic-link sign-in. Source passes an email address to `signInWithOtp`, receives a session, and identifies the signed-in user by Supabase user ID; the UI can display the signed-in email or phone value supplied by the session. Core budgeting does not require an account or password.

## Optional cloud data

When configured and chosen by the user, Supabase receives a full JSON backup snapshot, a summary, a SHA-256 content hash, backup version, signed-in user ID, and timestamps. The `cloud_backups` row is upserted by user ID, so one latest snapshot is retained and a new upload replaces the prior snapshot. This is manual upload/restore, not live sync. Cloud restore replaces local Leftly data but retains the cloud copy. Local reset/demo actions do not delete cloud data; source contains no cloud-delete operation.

## Exports and imports

JSON export serializes backup format v1 in the browser; JSON import reads a user-selected file and restores supported local data. CSV exports are browser-created, user-initiated files for current period, History snapshot, or all History records and are not imported for restore. Exported files can include financial information and should be treated as private.

## Network and third-party services

- **Supabase:** optional Auth and `cloud_backups` database access when cloud configuration is enabled and used.
- **Service worker fetch:** requests the built service-worker script as part of PWA/offline lifecycle handling.
- **No other application API endpoints:** found in source.

## Analytics, ads, crash reporting, and bank connections

- Analytics/telemetry SDK: none found.
- Advertising SDK: none found.
- Crash-reporting SDK: none found.
- Bank connection or financial credential integration: none found.

## Permissions

The browser app uses browser storage, browser download/file-selection mechanisms for export/import, clipboard write for the optional feedback-template copy action, and optional PWA installation. The Capacitor native projects use WebView storage and user-initiated temporary cache files plus the native share sheet for JSON/CSV exports. The generated Android manifest declares only `android.permission.INTERNET`. In the Android 1.0 build cloud sign-in is hidden, so the app makes no network requests of its own; the permission comes from the Capacitor template and is kept for the optional cloud feature that may return later (opening an external https link hands off to the system browser and does not use it). The manifest also keeps a `com.leftly.app://auth/callback` deep-link filter that is unused while cloud is hidden; it declares no location, camera, microphone, contacts, notification, or storage permission. Final store declarations still require final native-build verification.

## Native storage and auth notes

Capacitor's WebView keeps `localStorage` in the app's local WebView data container; it persists across normal app restarts but is removed if the app is uninstalled or its app data is cleared. No storage migration or new Leftly storage key was added. Native JSON/CSV exports are written to cache only for the share/save operation and then deletion is attempted. Native magic-link auth uses the callback `com.leftly.app://auth/callback` with PKCE; the Supabase dashboard must allow-list that exact redirect URL before native cloud sign-in can complete in production.

Android Auto Backup is disabled (`allowBackup=false`). The legacy full-backup rules explicitly exclude the `root`, `file`, `database`, `sharedpref`, and `external` domains. Android 12+ data-extraction rules explicitly exclude those same five domains from both cloud backup and the configured device-transfer path. Android and OEM behavior can vary, so this documents the explicit platform configuration without claiming that every possible device-transfer mechanism is universally impossible. Leftly's explicit JSON export and optional Supabase flow remain the only documented backup channels.

## Apple App Privacy draft

**DRAFT — MUST BE REVERIFIED AGAINST FINAL NATIVE 1.0 BUILD.**

Likely disclosures only if optional cloud backup ships enabled: Contact Info (email address) for app functionality/account management; User Content or Financial Info may be implicated by user-entered budget records in the cloud backup; Identifiers (Supabase account user ID); and Diagnostics only if added later (none found now). Data is user-entered and used to provide optional cloud backup. Whether Apple considers each backup field a listed data type, whether it is linked to identity, and whether it is used for tracking must be completed in App Store Connect against the final implementation. No tracking behavior was found.

## Google Data safety draft

**Which build Play uses:** the signed release AAB from the "Build Android release AAB" workflow, built with `npm run build:native` (Vite `--mode native`). It does NOT set `VITE_LEFTLY_CLOUD_NATIVE_ENABLED`, so cloud sign-in and cloud backup are off in the Android app (see `src/lib/cloudConfig.ts`: native needs both `VITE_LEFTLY_CLOUD_ENABLED` and `VITE_LEFTLY_CLOUD_NATIVE_ENABLED`). The website build can have cloud on; that is a separate build and is not what Play receives.

**Answers for that build (cloud off):**
- Does the app collect or share any of the required user data types? No. Budget data never leaves the device. Share-sheet exports are user-initiated hand-offs to an app the person picks, not collection by Leftly.
- No ads, analytics, crash reporting, bank connection, or data sale/sharing. No account.
- Data deletion: all data is removed by uninstalling or clearing app data; there is no account to delete.
- Encryption in transit: not applicable (no data in transit). Do not tick it unless Play requires an answer; it is not claimed anywhere else.

**DECISION FOR DONAVAN:** if cloud backup is ever turned on in the Android app, this section is wrong. Then declare email address and user ID (account management, app functionality), plus user-entered financial info transferred to Supabase, provide an account/data deletion path and URL, and update the privacy page (its Android section currently says there is no account or cloud backup). Do not answer "no data collected" for a build with cloud enabled.

**TODO (billing):** when Play Billing for Leftly Plus ships, revisit this form. Google Play handles payment details itself, but the billing library and purchase tokens need to be reviewed against the Data safety questions (purchase history/financial info) before that release, and the privacy page needs a matching line. Not needed for 1.0.

## Store asset inventory

- `public/favicon.svg` can potentially serve as the clean source for native icon rendering.
- `public/icons/leftly-icon-192.png` and `public/icons/leftly-icon-512.png` are current web/PWA raster assets; the 512 asset may be reusable where platform specifications permit.
- Final native/store icons still require platform-specific verification. Native 1024-class Apple icon work remains for Phase 16/asset preparation.
- No logo redesign or raster upscaling claim is made by this phase.
