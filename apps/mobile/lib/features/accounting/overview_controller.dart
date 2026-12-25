import 'dart:async';

import 'package:get/get.dart';

import '../../core/utils/both.dart';
import '../fees/fee_models.dart';
import '../fees/fee_repository.dart';
import 'accounting_level.dart';
import 'accounting_repository.dart';
import 'books_controller.dart';
import 'report_models.dart';
import 'voucher_models.dart';

/// This month at a glance. Each part follows the person's own permissions.
class OverviewController extends GetxController {
  OverviewController(this._books, this._fees);

  final BooksController _books;
  final FeeRepository _fees;

  final Rxn<BookFigures> figures = Rxn();
  final RxInt drafts = 0.obs;
  final Rxn<FinanceTotals> fees = Rxn();
  final RxString feeCurrency = ''.obs;
  final RxBool loading = true.obs;
  final Rxn<Object> error = Rxn();

  late final Worker _changes;

  /// Money in hand and in the bank today.
  num get cash => (figures.value?.position ?? const <ReportRow>[])
      .where((row) => _books.chart.value[row.id]?.isMoney ?? false)
      .fold(0, (sum, row) => sum + row.balance);

  @override
  void onInit() {
    super.onInit();
    _changes = ever(_books.changes, (_) => unawaited(load()));
    unawaited(load());
  }

  @override
  void onClose() {
    _changes.dispose();
    super.onClose();
  }

  Future<void> load() async {
    loading.value = true;
    error.value = null;
    final access = _books.access;
    await Future.wait([
      if (access.seesBooks) ...[
        _part(() async {
          await _books.ready(again: true);
          figures.value = await _books.repository.figures(thisMonth());
        }),
        _part(() async {
          const one = (page: 1, limit: 1, search: '');
          drafts.value = (await _books.repository.vouchers(one, filter: VoucherFilter.draft)).total;
        }),
      ],
      if (access.seesFees)
        _part(() async {
          final (totals, preferences) = await both(_fees.totals(), _fees.preferences());
          feeCurrency.value = preferences.currency;
          fees.value = totals;
        }),
    ]);
    loading.value = false;
  }

  Future<void> _part(Future<void> Function() load) async {
    try {
      await load();
    } on Exception catch (e) {
      error.value = e;
    }
  }
}

DateSpan thisMonth([DateTime? today]) {
  final day = today ?? DateTime.now();
  return (from: DateTime(day.year, day.month), to: DateTime(day.year, day.month, day.day));
}
