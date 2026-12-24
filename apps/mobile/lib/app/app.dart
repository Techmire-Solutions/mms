import 'dart:async';

import 'package:get/get.dart';
import 'package:material_ui/material_ui.dart';

import '../core/session/session_controller.dart';
import '../core/theme/app_theme.dart';
import '../core/theme/app_tokens.dart';
import '../core/widgets/app_overlays.dart';
import '../features/attendance/attendance_outbox.dart';
import '../features/attendance/class_list_controller.dart';
import '../features/more/settings_controller.dart';
import '../features/notifications/notifications.dart';
import 'routes.dart';

/// The app root.
///
/// GetX still ships `GetMaterialApp` on Flutter's deprecated built-in Material library, so
/// this uses `MaterialApp` from `material_ui` and hands GetX its navigator key, observer
/// and page table instead. Named routes, bindings and `.tr` work as usual.
class MmsApp extends StatefulWidget {
  const MmsApp({super.key});

  @override
  State<MmsApp> createState() => _MmsAppState();
}

class _MmsAppState extends State<MmsApp> {
  final SessionController _session = Get.find();
  final SettingsController _settings = Get.find();
  final AttendanceOutbox _outbox = Get.find();
  late final AppLifecycleListener _lifecycle;
  late final StreamSubscription<void> _ended;
  late final Worker _signedIn;

  @override
  void initState() {
    super.initState();
    _lifecycle = AppLifecycleListener(onResume: _catchUp);
    _ended = _session.ended.listen((_) => _returnToSignIn());
    _signedIn = ever(_session.user, (user) {
      if (user != null) unawaited(_sendWaiting());
    });
    if (_session.isSignedIn) {
      unawaited(_refreshAccess());
      unawaited(_sendWaiting());
    }
  }

  @override
  void dispose() {
    _lifecycle.dispose();
    unawaited(_ended.cancel());
    _signedIn.dispose();
    super.dispose();
  }

  void _catchUp() {
    if (!_session.isSignedIn) return;
    unawaited(_sendWaiting());
    if (Get.isRegistered<NotificationsController>()) {
      unawaited(Get.find<NotificationsController>().load());
    }
  }

  Future<void> _sendWaiting() async {
    final before = _outbox.mine.length;
    await _outbox.flush();
    if (_outbox.mine.length < before && Get.isRegistered<ClassListController>()) {
      await Get.find<ClassListController>().load();
    }
  }

  /// A role or module can change while the app is closed.
  Future<void> _refreshAccess() async {
    try {
      await _session.loadAccess();
    } on Exception {
      // Offline: the last known access stays, and the server still checks every call.
    }
  }

  void _returnToSignIn() {
    // Its future waits for sign-in to close, so it must not hold up the message.
    unawaited(Get.offAllNamed<void>(Routes.signIn));
    showToast('error.sessionEnded'.tr);
  }

  String get _firstRoute {
    if (_session.workspace.value == null) return Routes.connect;
    return _session.isSignedIn ? Routes.shell : Routes.signIn;
  }

  static Route<dynamic> _route(RouteSettings settings) => PageRedirect(
    settings: settings,
    unknownRoute: Get.routeTree.matchRoute(Routes.signIn).route,
  ).page<dynamic>();

  @override
  Widget build(BuildContext context) => Obx(() {
    final language = _settings.language.value;
    final brand = parseHexColor(_session.branding.value.primaryColor);
    return MaterialApp(
      title: 'MMS',
      debugShowCheckedModeBanner: false,
      navigatorKey: Get.key,
      scaffoldMessengerKey: appMessengerKey,
      navigatorObservers: [GetObserver(null, Get.routing)],
      initialRoute: _firstRoute,
      onGenerateRoute: _route,
      onGenerateInitialRoutes: (name) => [_route(RouteSettings(name: name))],
      locale: _settings.locale,
      supportedLocales: [for (final code in SettingsController.languages.keys) Locale(code)],
      localizationsDelegates: GlobalMaterialLocalizations.delegates,
      theme: buildAppTheme(brightness: Brightness.light, languageCode: language, brand: brand),
      darkTheme: buildAppTheme(brightness: Brightness.dark, languageCode: language, brand: brand),
      themeMode: _settings.themeMode.value,
    );
  });
}
