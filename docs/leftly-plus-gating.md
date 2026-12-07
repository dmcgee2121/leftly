# Leftly Plus — free vs Plus split and gating design

Approved by Donavan. Leftly Plus is a one-time, Android-only in-app purchase. The website and installed PWA are always fully unlocked. Testers get Plus free.

## Free

- Overview paycheck sheet and all Money In / Money Out / Money Left Over math
- Money Out, Repeating items, Start new paycheck, Start from History
- Subscriptions, Savings goals, basic categories
- All saved History
- Backups and restore, JSON and CSV export, backup reminder
- Upcoming list, Accounts, setup and first run, Help
- Smart-insight overdue and due-soon warnings

## Plus

- Forecast hero and paycheck planner on Plans, planning horizon, 4-week cash flow, calendar view (inside Plans details)
- Trends and habits
- Debt payoff
- Bank CSV import
- Creating custom categories, and adding or editing category targets
- History search and History insights
- Forecast and target smart insights
- Bill reminders (future feature, not built yet)

## Data rules

- Gating hides creation and look-ahead only. It never deletes, hides or blocks export of user data.
- A lapsed user keeps existing debts, custom categories and targets readable and counted in the math.
- Renaming or deleting custom categories stays allowed. Undo import stays allowed.
- Entitlement is never stored in the JSON backup, emergency backup, cloud snapshot or the saved phone copy, and restoring a backup never changes it.

## Design (PR-B foundation)

- `src/lib/entitlement.ts`: `resolveEntitlement({ isNative, buildUnlocked, debugOverride, purchased })` is a pure function. Order: web/PWA (always Plus, source `web`), then the tester build flag `VITE_LEFTLY_PLUS_UNLOCKED=true` (`tester`), then the debug toggle (`tester`), then a purchase (`purchase`), otherwise locked (`none`).
- `PLUS_GATING_ENABLED` in that file is the master switch. It is `false`, which forces `isPlus` true everywhere, so nothing is locked. Gating PRs flip it to `true` only when the upgrade sheet and purchase flow exist.
- `src/hooks/useEntitlement.tsx`: `EntitlementProvider` (mounted once in `src/main.tsx`) and `useEntitlement()` returning `{ isPlus, source, openUpgrade }`. `openUpgrade` is a no-op until the upgrade sheet PR.
- Tester toggle: tap the version line in Help 7 times to turn "Plus test mode" on or off (`leftly.plusDebug`). It only matters once gating is enabled.
- Device-only keys `leftly.plusDebug` and `leftly.plusCache` are excluded from backups, the emergency backup and the durable phone copy.

## Gated screens (PR-D)

`PLUS_GATING_ENABLED` is still `false`, so nobody sees a locked screen yet. The wiring is in place for the four standalone Plus screens, wrapped in `PlusGate` where they render in `App.tsx` (this also covers deep links, the restored last screen on launch, "Back to Plans" bars and Plans cards that call `setActiveTab`):

- Debt payoff (`debt`): locked card plus a read-only list of saved debts (`DebtReadOnlyList`: name, balance, minimum). `leftly.debts` is never touched; add, edit and delete are not shown.
- Trends & habits (`trends`) and 4-week cash flow (`cashflow`): locked card only (derived look-ahead, nothing user-entered). `forecast` and the other derived values are still computed, because the free Upcoming list uses them.
- Import transactions (`import`): the import tool is hidden, but "Undo last import" stays (`ImportUndoOnly`). Already-imported expenses stay in Money Out and merchant rules stay stored.
- More > More tools: the Debt payoff, Trends & habits and Import rows show a Plus badge when locked. They are never hidden, and tapping one opens the locked card.
- Plans cards and overlays are gated in PR-E, below.

## Gated Plans cards (PR-E)

`PLUS_GATING_ENABLED` is still `false`, so nobody sees these locked. When locked, each look-ahead card is replaced by a compact locked card (`PlusLockedCard` / `PlusCompactGate` in `PlusGate.tsx`: title, one-line benefit, Plus badge, "See Leftly Plus" button that calls `openUpgrade()`). Gating only hides UI: forecast, horizon, insights and totals are still computed exactly as before, nothing is written to storage, and Money left over, the paycheck sheet, backups and exports are untouched.

Locked (`data-plus-feature`): Plans "Next paycheck plan" hero (`forecast-hero`), Paycheck planner (`planner`), 4-week cash flow card (`cashflow-card`), Planning horizon card (`horizon`) and the Planning horizon summary on Repeating items (`horizon-summary`), the Debt payoff card on Plans (`debt-card`), the calendar inside "View budget details" (`calendar`), and the forecast and category-target smart insights (one `insights` locked card). `openForecast()` and `openPlanningHorizon()` open the upgrade sheet instead of the overlay when locked. The unused `NextPaycheckForecastCard` ("Cash flow forecast") is gated inside the component in case it is wired in later.

Still free on Plans: Savings goals card, Spending breakdown, Bill payment progress, Category targets view, the allocation block in "View budget details", the paycheck sheet and Money Out, Upcoming, and the overdue, due-soon and top-category insights.

Choices where this doc was ambiguous: "forecast and target smart insights" means exactly `forecast-shortfall`, `forecast-cushion`, `targets-over` and `targets-close` (`PLUS_INSIGHT_IDS` in `smartInsights.ts`); "Overview forecast hero" is the Plans "Next paycheck plan" hero, because the Overview's Money left over hero is free; the Category targets progress card in "This paycheck in detail" stays free because it shows targets already set (only creating or editing targets is Plus).

## Gated categories, targets and History (PR-F)

`PLUS_GATING_ENABLED` is still `false`. When locked:

- Gated: the "Add category" button in Manage categories (shows a Plus badge, opens the upgrade sheet, the name field is hidden; `handleCreateCustomCategory` also returns early). The "Set target" / "Edit target" button on each category card (Plus badge, opens the upgrade sheet; `startEditingCategoryTarget` and `saveCategoryTarget` also return early). The History "Search History" box (replaced by a compact locked card; the query is forced empty so the full list always shows). The History "Pay period insights" summary card and `openPayPeriodInsights` (upgrade sheet instead of the overlay).
- Deliberately left open: existing custom categories and targets stay visible, counted in every total, and usable on bills, expenses, Quick Add, Repeating items and setup pickers. Rename and Delete of custom categories, and "Remove target", stay allowed. The Category targets progress card and category bars stay free. The History list, sorting, History detail, Start from History and CSV/JSON export stay free. Backup restore, JSON import, CSV import mapping, Start New Pay Period (carrying existing targets) and Start from History write categories and targets directly into state and are not gated. Built-in categories are unchanged.
- No other screen creates a category or sets a target: Quick Add, setup and import only pick existing categories.

## Data-safety tests (PR-G)

`tests/plusDataSafety.test.ts` runs the same code twice, once with `isPlus` true and once with the test-only lock (`isPlus` false, asserted each time) and a frozen clock, and requires identical results. It covers: JSON backup, cloud snapshot and restore round trip of a rich data set (bills, expenses, repeating items, History, custom categories with targets, debts, goals, subscriptions); Safe to spend, Money left over, Money Out and target progress on the paycheck-sheet fixture and on a custom-category/target/debt fixture; lapsed-user reads of debts, categories, targets and History; JSON and CSV export bytes; and that the lock, debug and cache keys never appear in a backup, cloud snapshot, emergency backup or phone copy, and are untouched by restore and re-saves. The e2e suite also waits for the launch splash to leave after every reload (`reloadAndSettle`) so width checks never measure under it.

### Test-only lock

Setting the device key `leftly.plusTestLock` to `true` makes `computeEntitlement()` return locked even when `PLUS_GATING_ENABLED` is false and even on the web. It can only lock, never unlock, and it changes no budget data. It is device-only like `plusDebug` and `plusCache`: excluded from JSON backups, the emergency backup and the phone copy, and restoring a backup leaves it alone. Playwright sets it to exercise locked screens. Nothing in the app sets it.
