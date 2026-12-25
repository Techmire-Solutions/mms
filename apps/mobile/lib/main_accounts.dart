import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'app/accounts_app.dart';
import 'core/storage/key_value_store.dart';

/// Starts the accounts app (`--flavor accounts`). `main.dart` starts the staff app.
Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await bootstrapAccounts(
    store: const SecureStore(),
    preferences: await SharedPreferencesWithCache.create(
      cacheOptions: const SharedPreferencesWithCacheOptions(),
    ),
  );
  runApp(const MmsAccountsApp());
}
