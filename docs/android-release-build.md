# Android release build

Leftly uses an owner-controlled upload key for Android release artifacts. The upload keystore stays outside the repository, and its credentials are supplied locally through an ignored properties file or environment variables.

## Prerequisites

- Temurin JDK 21
- Android SDK Platform 36 installed (the project's `compileSdk` and `targetSdk`)
- The committed Gradle wrapper
- An owner-controlled upload keystore with a secure backup

## Configure local signing

Copy `android/keystore.properties.example` to `android/keystore.properties` and replace every placeholder locally:

```properties
storeFile=C:/secure/path/outside-the-repository/leftly-upload.jks
storePassword=YOUR_STORE_PASSWORD
keyAlias=YOUR_UPLOAD_KEY_ALIAS
keyPassword=YOUR_KEY_PASSWORD
```

`android/keystore.properties` is ignored by git. Never commit it, the upload keystore, or either password.

As an alternative, supply all four environment variables:

- `LEFTLY_UPLOAD_STORE_FILE`
- `LEFTLY_UPLOAD_STORE_PASSWORD`
- `LEFTLY_UPLOAD_KEY_ALIAS`
- `LEFTLY_UPLOAD_KEY_PASSWORD`

Release builds fail with a clear message if any required value is missing. Debug signing remains unchanged.

## Build

From the repository root:

```powershell
npm ci
npm run native:sync
cd android
.\gradlew.bat bundleRelease
```

The release bundle is written to:

`android/app/build/outputs/bundle/release/app-release.aab`

The generated AAB is ignored and must not be committed.

## Verify signing

With JDK 21 active:

```powershell
jarsigner -verify -verbose -certs android/app/build/outputs/bundle/release/app-release.aab
```

A successful result must report that the JAR is verified. Do not print passwords or private-key material during verification.

## Device testing caution

A release APK uses the owner upload key. It normally cannot replace an installed debug build with the same package ID because the signatures differ. Never uninstall the existing Samsung app without owner approval because uninstalling clears its local data. Prefer Google Play internal testing for release-mode device validation when signatures differ.

## Phone test builds from GitHub (debug APK)

For quick installs on a phone without Android Studio:

1. On GitHub open the repo's **Actions** tab, choose **Build Android APK**, press **Run workflow** and pick the branch (usually `main`).
2. When it finishes (about 5-10 minutes) open the repo's **Releases** page. The newest pre-release named "Leftly Android test build" has the `.apk` attached. It is also kept for 30 days under the workflow run's Artifacts.
3. On the phone, download the `.apk` from that page, open it and allow "install unknown apps" for your browser when asked.

Every test build is signed with the same fixed debug key (`android/app/leftly-debug.keystore`, intentionally not secret), so a new build installs over the previous one and keeps your data. If you previously installed a build made another way (for example from Android Studio on another computer), it is signed with a different key and has to be uninstalled once first. Uninstalling deletes the app's local data, so before you do: open the old app, go to More > Data & backup, export a JSON backup, and save it somewhere safe (not only inside the app). After installing the new APK, import that backup from the same screen. Do not uninstall without the owner's approval and a saved backup. These builds are for testing only and are not the Play Store release build.

## Versioning and CI release builds (LFT-089)

- `android/version.properties` holds `versionName`, the local `versionCode`, and `versionCodeCiBase`.
- The manual **Build Android release AAB** workflow builds with `-PleftlyVersionCode=<versionCodeCiBase + run number>`, runs R8 (release only), and names the file `leftly-<versionName>-<versionCode>-<sha>.aab`. Without the four `ANDROID_UPLOAD_*` secrets it signs with the public debug key (`-PleftlyUnsignedRelease=true`) and labels the file `NOT-FOR-PLAY`.
- Debug builds are not minified. See `docs/play-release-checklist.md` for the full release procedure.
