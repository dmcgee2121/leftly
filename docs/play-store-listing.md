# Google Play store listing draft (Leftly 1.0)

Draft only. Nothing here claims Leftly Plus or purchases: billing is not live. Do not add Plus wording until it ships.

## App details
- App name: Leftly
- Category: Finance
- Privacy policy URL: https://leftly.netlify.app/privacy/
- Support URL: https://leftly.netlify.app/support/
- Contact email: OWNER DECISION (a dedicated public support email is needed in Play Console)

## Short description (80 characters max)
```
Plan each paycheck: bills, spending and what is left. No bank link needed.
```
(73 characters)

## Full description (4000 characters max)
```
Leftly is a simple, manual budgeting tracker that helps you plan one paycheck at a time.

Add your paycheck, list your bills, log what you spend, and see what is left before your next payday. You type in the numbers yourself, so you stay in control.

WHAT YOU CAN DO
- Set up a pay period with your income and payday schedule
- Track bills with due dates and mark them paid
- Log spending by category and watch your category targets
- Use Repeating items for bills and planned spending that come back every period
- Review saved pay periods in History
- Export a JSON backup you can restore later, or CSV files for spreadsheets
- Works offline, no sign-in needed

PRIVATE BY DESIGN
- Your budget stays on your phone
- No account, no sign-up
- No ads
- No bank connection: Leftly never asks for your bank login and cannot see your accounts
- No analytics or tracking

IMPORTANT TO KNOW
- Leftly is a budgeting tracker, not financial, tax, legal or investment advice.
- Because your data lives only on your device, export a JSON backup from time to time. Uninstalling the app or clearing its data removes your budget, and Android's automatic backup is turned off for Leftly to keep your data private.

Questions or ideas? See the Support link on this page.
```

## Feature bullets (for promo text or the listing graphics)
- Plan one paycheck at a time
- Bills, spending and what is left in one view
- Repeating items for recurring bills
- History of past pay periods
- JSON backup and CSV export
- Works offline, no account, no ads, no bank link

## Graphics
- App icon: 512 x 512 PNG, 32-bit, max 1 MB (`docs/store-assets/android/app-icon-512.png`)
- Feature graphic: 1024 x 500 PNG or JPEG (`docs/store-assets/android/feature-graphic-1024x500.png`)
- Phone screenshots: 2 to 8 images, PNG or JPEG, each side between 320 and 3840 px, long side no more than twice the short side. Current set is 1080 x 1920 (9:16).
- Screenshot shot-list (synthetic data only, no real names or numbers):
  1. Setup: paycheck and pay period
  2. Overview: what is left
  3. Bills with due dates and paid state
  4. Spending by category with targets
  5. Repeating items
  6. History of past periods
  7. Data: JSON backup and CSV export
- Existing screenshots in `docs/store-assets/android/screenshots` may still show the old "Bill Plan" wording. Retake them from the android-17 or newer debug APK before upload.
- Tablet screenshots (7 and 10 inch) are optional unless tablet distribution is chosen.

## Declarations (Play Console, Policy > App content)
- Ads: No, the app does not contain ads.
- App access: all functionality available without login or special access.
- Content rating (IARC questionnaire): Finance utility. Answer No to violence, sexual content, profanity, controlled substances, gambling, user-generated content shared with others, and location sharing. Expected rating: Everyone / PEGI 3 (confirm in the questionnaire).
- Target audience: 18 and over. Not designed for children, not directed at children under 13. Do not enrol in the Families program.
- Data safety: no data collected or shared for the Play build (cloud sign-in is off in Android 1.0). See `docs/store-data-disclosure.md`. This changes if cloud is enabled.
- Financial features: the app is a manual budgeting tracker. It offers no loans, banking, payments, investing, crypto or advice, and does not connect to accounts. Answer the financial-features form accordingly.
- Government app: No. News app: No. Health apps: No.
- Advertising ID: not used (the app declares no AD_ID permission and has no ad SDKs). Answer No if asked.
- Permissions declared in the manifest: INTERNET only. No sensitive permission declarations needed.
