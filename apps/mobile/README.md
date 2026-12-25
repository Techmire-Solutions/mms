# MMS mobile

Two Flutter and GetX apps from one project: **MMS** for madrasa staff and **MMS Accounts** for the people who keep the
books. Why they are built this way: [ADR-028](../../docs/adr/028-flutter-mobile-app.md) and
[ADR-029](../../docs/adr/029-flutter-accounts-app.md).

## Run it

Needs Flutter 3.50 or newer.

```bash
flutter pub get
flutter run                                                # MMS
flutter run --flavor accounts -t lib/main_accounts.dart    # MMS Accounts
```

Always give the accounts app both its flavor (id, name, icon) and its `-t` file (screens).

The app asks for the workspace name and opens `https://<name>.<domain>`. The domain is set when the app is built and
defaults to `mmsv2.aabtaab.com`:

```bash
flutter run --dart-define=MMS_APP_DOMAIN=example.org
```

Debug builds also accept a full address such as `http://demo.localhost:3000`, for a local API.

## Check it

```bash
dart format lib test
flutter analyze
flutter test
```

## Build it

```bash
flutter build apk --release
flutter build apk --release --flavor accounts -t lib/main_accounts.dart
```

Use `appbundle` in place of `apk` for the Play Store.

Without `android/key.properties` the release is signed with the debug key. That is fine for trying it on a phone, but
the Play Store refuses it. For a store release, create that file (it is ignored by git) with `storeFile`,
`storePassword`, `keyAlias` and `keyPassword`. iOS builds need a Mac with Xcode, and the
accounts app has no iOS scheme yet.

## Where things are

| Folder             | Holds                                                                     |
| ------------------ | ------------------------------------------------------------------------- |
| `lib/app`          | Start-up, routes and the root widget of both apps                         |
| `lib/core/theme`   | Colours, spacing and text sizes. Nothing else may set them                |
| `lib/core/widgets` | The shared widgets every screen is made of                                |
| `lib/core/network` | API client, session cookies, error messages                               |
| `lib/core/session` | Who is signed in and what they may open                                   |
| `lib/core/i18n`    | English, Arabic, Urdu and Persian text. All four files have the same keys |
| `lib/features`     | One folder per area: repository, controller, views                        |

`lib/features/accounting` belongs to the accounts app. `auth`, `fees`, `notifications` and `more` serve both.
