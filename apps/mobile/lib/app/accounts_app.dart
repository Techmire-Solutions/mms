import 'package:http/http.dart' as http;
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../core/storage/key_value_store.dart';
import '../features/notifications/notifications.dart';
import 'accounts_pages.dart';
import 'app_root.dart';
import 'bootstrap.dart';

/// The accounts app: the books, fees and reports, for the people who keep or check them.
class MmsAccountsApp extends StatelessWidget {
  const MmsAccountsApp({super.key});

  @override
  Widget build(BuildContext context) =>
      const AppRoot(title: 'MMS Accounts', catchUp: refreshNotifications);
}

Future<void> bootstrapAccounts({
  required KeyValueStore store,
  required SharedPreferencesWithCache preferences,
  http.Client? client,
}) => bootstrapCore(store: store, preferences: preferences, client: client, pages: accountsPages);
