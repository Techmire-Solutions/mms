import 'dart:async';

import 'package:get/get.dart';

import '../../core/network/api_exception.dart';
import '../../core/paging/paged_controller.dart';
import '../../core/utils/json.dart';
import 'account_models.dart';
import 'accounting_level.dart';
import 'accounting_repository.dart';
import 'books_controller.dart';
import 'report_controllers.dart';
import 'report_models.dart';
import 'voucher_controllers.dart';

/// The chart of accounts with today's balances.
class AccountsController extends GetxController {
  AccountsController(this.books);

  final BooksController books;

  final Rxn<AccountType> type = Rxn();
  final RxString search = ''.obs;
  final RxMap<String, num> balances = <String, num>{}.obs;
  final RxBool loading = true.obs;
  final Rxn<Object> error = Rxn();
  late final Worker _changes;

  bool get canEdit => books.access.draftsVouchers;

  List<Account> get shown => [
    for (final account in books.chart.value.accounts)
      if ((type.value == null || account.type == type.value) && account.matches(search.value))
        account,
  ];

  @override
  void onInit() {
    super.onInit();
    _changes = ever(books.changes, (_) => unawaited(load()));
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
    try {
      await books.ready(again: true);
      final today = DateTime.now();
      final figures = await books.repository.figures((from: today, to: today));
      balances.assignAll({for (final row in figures.position) row.id: row.balance});
    } on Exception catch (e) {
      error.value = e;
    }
    loading.value = false;
  }
}

class LedgerController extends PagedController<LedgerLine> {
  LedgerController(this.books, Account initial) : account = Rx(initial);

  final BooksController books;
  final Rx<Account> account;

  /// Null for every date.
  final Rxn<SpanChoice> choice = Rxn();
  final Rxn<DateSpan> span = Rxn();
  final RxNum closing = RxNum(0);
  final RxNum opening = RxNum(0);

  bool get canEdit => books.access.draftsVouchers;

  Future<void> choose(SpanChoice? value) async {
    DateSpan? found;
    if (value != null) {
      try {
        found = await SpanPicker(books.repository)
            .resolve(value, oneDay: false, current: span.value);
      } on Exception catch (e) {
        error.value = e;
      }
      if (found == null) return;
    }
    choice.value = value;
    span.value = found;
    await reload();
  }

  @override
  Future<PageResult<LedgerLine>> fetchPage(PageRequest request) async {
    await books.ready();
    account.value = books.chart.value[account.value.id] ?? account.value;
    final json = await books.repository.ledger(account.value.id, request, span.value);
    opening.value = json.number('openingBalance');
    closing.value = json.number('closingBalance');
    return PageResult.fromJson(json, 'lines', LedgerLine.new);
  }
}

class AccountFormController extends GetxController {
  AccountFormController(this.books, this.account);

  final BooksController books;

  /// Null for a new account.
  final Account? account;

  final String _newId = newRecordId('a');
  final RxBool saving = false.obs;

  Future<Object?> save({
    required String code,
    required String name,
    required AccountType type,
    required String subtype,
    required String description,
    required bool isActive,
  }) async {
    if (saving.value) return const NetworkException();
    saving.value = true;
    try {
      await books.repository.saveAccount({
        ...account?.raw ?? {'id': _newId, 'parentId': null},
        'code': code,
        'name': name,
        'type': type.wire,
        'subtype': subtype,
        'description': description,
        'isActive': isActive,
      });
    } on Exception catch (e) {
      saving.value = false;
      return e;
    }
    try {
      await books.ready(again: true);
    } on Exception {
      // The account is saved; the chart catches up when it next loads.
    }
    books.changed();
    saving.value = false;
    return null;
  }
}
