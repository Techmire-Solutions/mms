import 'package:get/get.dart';
import 'package:http/http.dart' as http;
import 'package:intl/date_symbol_data_local.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../core/i18n/translations.dart';
import '../core/network/api_client.dart';
import '../core/session/session_controller.dart';
import '../core/storage/key_value_store.dart';
import '../features/attendance/attendance_outbox.dart';
import '../features/attendance/attendance_repository.dart';
import '../features/more/settings_controller.dart';
import 'pages.dart';

/// Registers what lives as long as the staff app and reads what the phone remembers.
Future<void> bootstrap({
  required KeyValueStore store,
  required SharedPreferencesWithCache preferences,
  http.Client? client,
}) async {
  final session = await bootstrapCore(
    store: store,
    preferences: preferences,
    client: client,
    pages: appPages,
  );
  final outbox = Get.put(
    AttendanceOutbox(repository: AttendanceRepository(session.api), store: store, session: session),
    permanent: true,
  );
  await outbox.restore();
}

/// The part of start-up both apps share.
Future<SessionController> bootstrapCore({
  required KeyValueStore store,
  required SharedPreferencesWithCache preferences,
  required List<GetPage<dynamic>> pages,
  http.Client? client,
}) async {
  await initializeDateFormatting();
  Get
    ..addTranslations(appTranslations)
    ..fallbackLocale = appFallbackLocale
    ..addPages(pages);
  final api = ApiClient(store: store, client: client);
  final session = Get.put(SessionController(api: api, store: store), permanent: true);
  Get.put(SettingsController(preferences), permanent: true).restore();
  await session.restore();
  return session;
}
