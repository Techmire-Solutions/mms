# ADR-028: Flutter mobile app for madrasa staff

- **Status:** Accepted, amended by [ADR-029](./029-flutter-accounts-app.md)
- **Date:** 2026-12-24
- **Deciders:** Product owner, frontend/platform maintainers

## Context

Teachers and office staff do a few jobs standing up: marking a class, looking up a family's phone number, taking
a fee payment. The tenant console is built for a desk. The product owner asked for a phone app in Flutter with
GetX. The repository is a pnpm workspace whose gates assume that every folder under `apps/` is a Node package.

## Decision

1. **One app, `apps/mobile`, outside the pnpm workspace.** It has a `pubspec.yaml` and no `package.json`, so
   Turborepo and the JavaScript gates never see it. `check:topology` declares it in `FLUTTER_APPS`.
2. **Same API, same session.** The app signs in through `/api/auth/*` and carries the same cookies as the browser.
   They are kept in the platform keystore. There is no mobile-only endpoint and no second token format.
3. **The server decides.** Module access and role permissions are read from the API to choose what to show. They
   are not a security boundary; the API still refuses what a role may not do.
4. **Phone jobs only.** Attendance, people, fees, tasks, notifications, sessions, exams and messages. Setup,
   reports, imports, accounting and printing stay in the web console.
5. **Attendance works offline.** A submitted class is saved on the phone and sent later. If somebody else saved
   that class in the meantime, the app asks instead of overwriting.
6. **One widget set.** Screens use `lib/core/widgets` and `lib/core/theme/app_tokens.dart`, which mirror the
   shared web theme tokens.

## Consequences

- Contract changes in `@mms/contracts` are not type-checked against the app. A field the app reads must stay
  additive, as for any API client that is already installed.
- Flutter is a second toolchain. Nobody needs it to work on the web apps or the API.
- GitHub Actions does not run the Flutter tests yet. Run them locally before changing the app.
- iOS builds need a Mac, and store releases need signing keys that are not in the repository.

## Enforcement

- `scripts/check-topology.mjs` and `scripts/ci/topology.test.mjs` (declared app, no `package.json`)
- `apps/mobile/analysis_options.yaml` with `flutter analyze` and `flutter test` (local)
