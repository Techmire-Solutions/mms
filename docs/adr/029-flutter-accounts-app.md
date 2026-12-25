# ADR-029: A second Flutter app for accounting and finance

- **Status:** Accepted
- **Date:** 2026-12-25
- **Deciders:** Product owner, frontend/platform maintainers
- **Amends:** [ADR-028](./028-flutter-mobile-app.md), points 1 ("one app") and 4 ("accounting stays in the web console")

## Context

The product owner asked for a phone app "especially for the accounts" that covers its features and handles user
levels. The people who keep the books are not the people who mark attendance, and an accountant's tabs would crowd
the staff app. Most of what an app needs already exists in `apps/mobile`: sign-in, session, theme, widgets, paging,
translations and the fee screens.

## Decision

1. **Two apps, one Flutter project.** `lib/main.dart` starts the staff app and `lib/main_accounts.dart` the accounts
   app. Android product flavors `staff` (default) and `accounts` give each its own id, name and icon, so both can be
   on one phone. `scripts/check-topology.mjs` still sees one Flutter app folder.
2. **Everyday bookkeeping on the phone.** Vouchers (draft, post, reverse), the chart of accounts, ledgers, the five
   main reports, closing and reopening months, and the fee screens of the staff app.
3. **The rest stays on the web.** Year-end close, opening balances, bank reconciliation, foreign-currency vouchers,
   revaluation and hedges, obligations, setup, import, export and printing.
4. **User levels are the permissions MMS already has.** `accounting.read`, `.write`, `.post`, `.delete` and
   `.manage` add up to view only, prepares drafts, posts vouchers and full control. Each button follows its own
   right, because a madrasa can mix them in a role of its own. There is no separate level setting to keep in step.
5. **`GET /api/module-access` also returns the caller's own permissions.** Reading the role table needs the right to
   manage users, so nobody else's phone could know what a custom role allows. The field is optional and covers only
   the caller. The server checks every request as before.

## Consequences

- A change to a shared widget or to the session shows up in both apps. `flutter test` covers both.
- With an older API that sends no permissions, both apps fall back to the built-in role table, as before. A custom
  role then shows no accounts until the API is updated.
- The iOS project has no second scheme yet. Adding one needs a Mac.
- Nothing is saved offline here. A voucher that could not be sent stays on the form, and keeps its id, so sending it
  again cannot enter it twice.

## Enforcement

- `apps/mobile/test/accounting_test.dart` and `apps/mobile/test/accounts_app_test.dart` (levels, vouchers; local)
- `apps/api/src/__tests__/moduleAccessGuard.integration.test.ts` (permissions of the caller only)
