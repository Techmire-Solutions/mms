# MMS mobile

Flutter and GetX app for madrasa staff. Why it is built this way: [ADR-028](../../docs/adr/028-flutter-mobile-app.md).

## Run it

Needs Flutter 3.50 or newer.

```bash
flutter pub get
flutter run
```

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
flutter build appbundle --release
```

Without `android/key.properties` the release is signed with the debug key. That is fine for trying it on a phone, but
the Play Store refuses it. For a store release, create that file (it is ignored by git) with `storeFile`,
`storePassword`, `keyAlias` and `keyPassword`. iOS builds need a Mac with Xcode.

## Where things are

| Folder             | Holds                                                                     |
| ------------------ | ------------------------------------------------------------------------- |
| `lib/app`          | Start-up, routes, the root widget                                         |
| `lib/core/theme`   | Colours, spacing and text sizes. Nothing else may set them                |
| `lib/core/widgets` | The shared widgets every screen is made of                                |
| `lib/core/network` | API client, session cookies, error messages                               |
| `lib/core/session` | Who is signed in and what they may open                                   |
| `lib/core/i18n`    | English, Arabic, Urdu and Persian text. All four files have the same keys |
| `lib/features`     | One folder per area: repository, controller, views                        |
