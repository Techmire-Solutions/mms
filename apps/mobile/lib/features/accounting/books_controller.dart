import 'package:get/get.dart';

import '../../core/session/access_policy.dart';
import '../../core/session/session_controller.dart';
import '../../core/utils/both.dart';
import '../../core/utils/format.dart';
import 'account_models.dart';
import 'accounting_level.dart';
import 'accounting_repository.dart';

/// The chart and preferences that nearly every accounts screen needs, loaded once.
class BooksController extends GetxController {
  BooksController(this.repository);

  static BooksController get to => Get.find();

  final AccountingRepository repository;

  final Rxn<BookPreferences> preferences = Rxn();
  final Rx<Chart> chart = Rx(Chart.empty);

  Future<void>? _loading;

  /// Counts changes to the books, so a screen left open behind a form can load again.
  final RxInt changes = 0.obs;

  AccessPolicy get access => SessionController.to.access.value;

  String get currency => preferences.value?.currency ?? '';

  String money(num amount) => formatMoney(amount, currency);

  String accountName(String id) => chart.value[id]?.name ?? '';

  /// Loads both unless they are here already. Two callers share one request.
  Future<void> ready({bool again = false}) {
    if (!again && preferences.value != null) return Future.value();
    return _loading ??= _load().whenComplete(() => _loading = null);
  }

  Future<void> _load() async {
    if (!access.seesBooks) return;
    final (loadedChart, loadedPreferences) = await both(
      repository.chart(),
      repository.preferences(),
    );
    chart.value = loadedChart;
    preferences.value = loadedPreferences;
  }

  void changed() => changes.value++;
}
