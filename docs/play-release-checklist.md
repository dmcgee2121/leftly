# Play release checklist (for Donavan)

Plain-language steps to get Leftly onto Google Play. Everything here is designed to work from an Android phone. Steps that truly need a computer are marked **[NEEDS A COMPUTER]**. As of writing there are none that are strictly required.

Never paste passwords, keystores or secrets into chat, issues, pull requests or the repository.

## 0. What is automated already

- A GitHub workflow called **Build Android release AAB** builds the file Play wants (an `.aab`). It never uploads to Play. You do the upload.
- The version number goes up by itself on every run (see "How to bump the version").
- The release build is shrunk with R8. The debug "Build Android APK" workflow for tester APKs is unchanged.
- Target API is 36 (Android 16), which meets Google's rule for new apps and updates from August 31, 2026. Source: <https://support.google.com/googleplay/android-developer/answer/11926878>. Google raises this yearly; expect API 37 to be needed in 2027.

## 1. One-time steps only you can do (in this order)

### 1.1 Check whether an upload key already exists
An older note in `docs/store-submission-checklist.md` said an upload key was already made and backed up. If you have that key file and its passwords somewhere safe, skip Option A in 1.2 and add its values as the four secrets by hand (table under Option B; adding them by hand from a phone browser works, but it needs the base64 text, which usually means a computer). If you are not sure, use 1.2: a new upload key is fine as long as Play does not know an old one yet.

### 1.2 Create the upload keystore and the 4 secrets (phone-friendly, RECOMMENDED: Option A)

Important: the Leftly repository is PUBLIC. Anyone on the internet can download files that a workflow attaches to a run (artifacts), so this process never attaches a plaintext key or password. Instead, a workflow creates the key on GitHub's machine and writes it straight into the repository secrets, so you never copy long values by hand.

**Option A (recommended): GitHub creates the key and sets the secrets for you.** All steps work in a phone browser (use **Desktop site** if a menu is missing).
1. Create a short-lived access token. GitHub, tap your profile picture, **Settings**, **Developer settings**, **Personal access tokens**, **Fine-grained tokens**, **Generate new token**.
   - Name: leftly-keystore-setup. Expiration: 7 days.
   - Repository access: **Only select repositories**, choose `leftly` only.
   - Permissions, Repository permissions: **Secrets: Read and write**. Nothing else.
   - Generate and copy the token (it starts with `github_pat_`). It is shown only once.
2. In the repo, **Settings**, **Secrets and variables**, **Actions**, **New repository secret**:
   - `ANDROID_SECRETS_ADMIN_TOKEN` = the token from step 1.
   - `ANDROID_KEYSTORE_BACKUP_PASSPHRASE` = a long passphrase you invent (for example four unrelated words plus numbers). Save it in your password manager first.
3. Repo, **Actions**, **Generate Android upload keystore (one time)**, **Run workflow**, type `CREATE`, run. It sets `ANDROID_UPLOAD_KEYSTORE_BASE64`, `ANDROID_UPLOAD_KEYSTORE_PASSWORD`, `ANDROID_UPLOAD_KEY_ALIAS` and `ANDROID_UPLOAD_KEY_PASSWORD` and prints only the secret names, never values.
4. Check **Settings**, **Secrets and variables**, **Actions** lists all four ANDROID_UPLOAD_* secrets.
5. Clean up: delete the secret `ANDROID_SECRETS_ADMIN_TOKEN`, and revoke the token (Developer settings, Fine-grained tokens, Delete). Do not run the workflow a second time; it would replace the key.
6. The run also attaches `leftly-upload-key-ENCRYPTED-backup`, a copy encrypted with your passphrase and deleted after 1 day. See 1.4.

Honest tradeoffs:
- The key and passwords exist on a GitHub machine for a few minutes and are masked in logs. They are stored only as encrypted GitHub secrets. Repo admins and the workflow itself can use them (that is how signing works) but nobody can read them back.
- The setup token is powerful for a short time (it can change this repo's secrets). That is why it is limited to one repo, one permission, 7 days, and you delete it afterwards.
- Because of Play App Signing (1.5), Google holds the real app signing key. If this upload key is lost or leaked, Play support can reset the upload key; your app and users are not lost.

**Option B: [NEEDS A COMPUTER or a trusted friend's PC] make it yourself with Java's `keytool`.** Create a `.jks` outside the repo, back it up, base64 it, and add the four secrets by hand (names in the table below). Keeps the key off GitHub's runner entirely. Only choose it if you have a computer handy. Never send the file or passwords to anyone.

Secret names for Option B:

| Secret name | Value |
|---|---|
| `ANDROID_UPLOAD_KEYSTORE_BASE64` | base64 of the keystore file |
| `ANDROID_UPLOAD_KEYSTORE_PASSWORD` | the keystore password |
| `ANDROID_UPLOAD_KEY_ALIAS` | the key alias |
| `ANDROID_UPLOAD_KEY_PASSWORD` | the key password |

### 1.3 Confirm the build is signed
After 1.2, run **Build Android release AAB**. Its run summary must say "Signed with the upload key". If it says **NOT FOR PLAY**, the secrets are missing or wrong.

### 1.4 Back up the key (do not skip, but know the limits)
GitHub secrets cannot be read back, so the only copy of the key is the encrypted backup artifact from 1.2 step 6, and it disappears after 1 day.
- On your phone, download the artifact zip (run page, **Artifacts**) and save it to a private place (password manager attachment, private cloud folder). Also keep the passphrase there, in a different place from the file.
- Opening the backup needs OpenSSL: `openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -in leftly-upload-key-backup.tar.enc -out bundle.tar`. That is **[NEEDS A COMPUTER]** or an Android terminal app such as Termux; a plain phone file manager cannot decrypt it. You only need to do this if you must rebuild the secrets, which is rare.
- If the backup is lost, nothing breaks while the secrets stay in GitHub. If GitHub secrets are ever lost and you have no backup, Play support can reset your upload key (takes days) and you create a new one by repeating 1.2.

### 1.5 Play Console: create the app and turn on Play App Signing
Use a phone browser in **Desktop site** mode at <https://play.google.com/console>. I could not verify in Google's official docs what the Play Console mobile app can do, so use the website rather than the app.
1. **Home** or **All apps**, then **Create app**. Name: Leftly. Language, App, Free, accept declarations.
2. Play App Signing is the default for new apps. On your first upload Play uses the key you sign with as the **upload key** and manages the app signing key itself.

Phone awkwardness: Play Console is a dense desktop site. Expect sideways scrolling, tiny buttons and long forms. Rotate to landscape, pinch to zoom, and expect to retry some taps. A tablet or any computer (even borrowed, or a library one) makes this easier, but it is not required.

### 1.6 Check which versionCodes already exist in Play Console
Open the app, then **Test and release** then **App bundle explorer** (or the release details). Write down the highest versionCode ever uploaded for any track. Every upload must be higher than all of them. The release workflow produces `versionCodeCiBase + run number` (currently 100 + run). If Play already has something above that, tell Claude the number so the base is raised. For a brand-new app with nothing uploaded, nothing to do.

### 1.7 Complete the App content forms
In **Policy** then **App content** (also shown as **Monitor and improve** then **Policy and programs** then **App content**, depending on the layout). Use the answers in `docs/play-store-listing.md` and `docs/store-data-disclosure.md`: Privacy policy URL (<https://leftly.netlify.app/privacy/>), Ads (No), App access (no login needed), Content rating questionnaire, Target audience, Data safety (no data collected for the Play build, cloud off), Financial features declaration, Government apps (No), News (No). Phone UI is long and form-heavy here; do one form at a time.

### 1.8 Store listing
**Grow users** then **Store presence** then **Main store listing**. Paste text from `docs/play-store-listing.md`. Upload icon (512x512), feature graphic (1024x500) and phone screenshots. Screenshots in `docs/store-assets/android` may show the old "Bill Plan" wording; retake them from the android-17 or newer debug APK before submitting.

### 1.9 Upload to Internal testing first
1. Run the workflow **Build Android release AAB** (Claude can do this for you, or: GitHub repo, **Actions**, that workflow, **Run workflow**).
2. When the run finishes, open it and check the summary says "Signed with the upload key". If it says **NOT FOR PLAY**, the four secrets are missing or wrong. Do not upload that file.
3. Under **Artifacts**, tap **leftly-release-<number>** to download a zip. Your phone saves it to Downloads. Open it in a file manager (Files by Google works) and tap **Extract** to get `leftly-1.0.0-<code>-<sha>.aab`. If the browser refuses to open the zip, long-press, choose **Extract** or use any zip app.
4. In Play Console: **Test and release** then **Testing** then **Internal testing** then **Create new release**. (Play Console labels move around; use the left menu search if you cannot find it.)
5. Tap **Upload**, pick the `.aab` from Downloads in the Android file picker. If the picker is greyed out, tap the three-line menu and choose Downloads.
6. Name the release, add short release notes, tap **Next**, then **Save and publish** (this publishes only to internal testers).
7. **Testers** tab: create an email list and add your own Google account. Open the opt-in link on your phone and install from Play.

Reminder: Play will reject the same versionCode twice. Always run a fresh workflow run for a new upload.

### 1.10 Closed testing (required before production for new personal accounts)
If your personal developer account was created after November 13, 2023, Google requires a closed test with at least 12 testers opted in continuously for 14 days before you can apply for production access. Internal testing does not count. Source: <https://support.google.com/googleplay/android-developer/answer/14151465>. Steps: **Test and release** then **Testing** then **Closed testing** then create a track, add a testers list or Google Group, upload the same `.aab`, and share the opt-in link with 12 or more people. After 14 days, **Dashboard** then **Apply for production access** and answer the questions. Organization accounts are exempt.

### 1.11 Later, when Leftly Plus billing ships (not for 1.0)
Per Google's docs, you need an app in Play Console, an uploaded build in a testing or production track that declares the `com.android.vending.BILLING` permission, then you create products. Sources: <https://support.google.com/googleplay/android-developer/answer/1153481>, <https://support.google.com/googleplay/android-developer/answer/16430488>.
1. Ship a build that includes the billing library and permission to Internal testing first.
2. **Monetize with Play** then **Products** then **One-time products** then **Create one-time product**. Enter a Product ID, name and description.
3. Add at least one **purchase option** (a product cannot exist without one), set prices, and **Activate** it. Purchase options are what the app queries.
4. Add license testers (**Settings** then **License testing**) and test on a real phone from the internal track.
5. Redo the Data safety form and privacy page (see `docs/store-data-disclosure.md` TODO).
Do not mention Plus in the store listing until this is live.

## 2. What Claude does (nothing here needs you)
- Keeps the app building: target API, R8 rules, signing code.
- Runs the **Build Android release AAB** workflow on request and checks the log and artifact (version, R8 mapping check, Capacitor classes kept).
- Raises the version code base if you report a higher number in Play.
- Updates store text, screenshots instructions, privacy page and Data safety notes when behavior changes.
- Does not publish to Play and never sees the keystore or passwords.

## 3. Order of operations through production
1. Create the upload key and secrets (1.2), confirm a signed build (1.3), back up (1.4).
2. Create the Play app (1.5), check version codes (1.6), fill forms (1.7) and listing (1.8).
3. Claude runs the release workflow. You upload the `.aab` to Internal testing (1.9) and install it.
4. Pre-launch checks (section 5) on your real phone.
5. Closed test with 12+ testers for 14 days (1.10), fix issues, upload new builds with higher codes.
6. Apply for production access, then create the production release and submit for review.
7. After launch: billing (1.11) as a later update.

## 4. How to bump the version
- `versionName` (what people see, Help screen shows the web version from `package.json`): edit `android/version.properties` and `package.json` together. Currently 1.0.0.
- `versionCode` for CI release builds is automatic: `versionCodeCiBase` in `android/version.properties` plus the release workflow run number. Do nothing for a normal new build.
- To make sure a new upload beats everything in Play, raise `versionCodeCiBase` (only ever up) above the highest code you saw in 1.6.
- Local builds and the debug APK workflow use `versionCode` in the same file (currently 2). Leave it unless a local release build must beat Play.

## 5. Pre-launch checklist (real phone)
- Install from the Internal testing link, not a sideloaded debug APK.
- Create a small budget, export JSON backup, copy the file out of the phone (Drive, email to yourself).
- Test restore: clear the app's data (Settings, Apps, Leftly, Storage, Clear data), reopen, import the JSON, confirm everything returns.
- Warning: Leftly has Android auto-backup OFF (`allowBackup=false`). Uninstalling or clearing data erases the budget, and Google's automatic backup will not bring it back. Always export a JSON backup before uninstalling, reinstalling, or moving to a new phone.
- Rotate the phone, press Back at the end of each screen, and test offline (airplane mode).
- Check Help shows version 1.0.0 and the Privacy and Support links open.
- The shipped build has cloud sign-in hidden; confirm there is no sign-in screen.
- Check store listing preview, screenshots and the app icon on the Play listing page.

## 6. Things for you to decide
- Keep cloud OFF in the Play build (current default) or turn it on later. Turning it on changes Data safety and the privacy page.
- Remove the unused `com.leftly.app://auth/callback` link filter from the Android manifest while cloud stays hidden (small, optional cleanup).
- Account type: personal (needs the 12-tester rule) or organization.
