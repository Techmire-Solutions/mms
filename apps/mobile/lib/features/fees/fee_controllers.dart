import 'dart:async';
import 'dart:math';

import 'package:get/get.dart';

import '../../core/network/api_exception.dart';
import '../../core/paging/paged_controller.dart';
import '../../core/session/access_policy.dart';
import '../../core/session/session_controller.dart';
import 'fee_models.dart';
import 'fee_repository.dart';

class FeesController extends PagedController<Invoice> {
  FeesController(this._repository);

  final FeeRepository _repository;

  final Rx<FeeFilter> filter = Rx(FeeFilter.open);
  final Rxn<FinanceTotals> totals = Rxn();
  final Rxn<FinancePreferences> preferences = Rxn();

  void applyFilter(FeeFilter value) {
    if (value == filter.value) return;
    filter.value = value;
    unawaited(reload());
  }

  @override
  Future<PageResult<Invoice>> fetchPage(PageRequest request) async {
    if (request.page == 1) unawaited(_loadTotals());
    final loaded = preferences.value ??= await _repository.preferences();
    return _repository.invoices(request, filter: filter.value, currency: loaded.currency);
  }

  Future<void> _loadTotals() async {
    try {
      totals.value = await _repository.totals();
    } on Exception {
      // The list below reports the problem; the figure just stays as it was.
    }
  }
}

class InvoiceController extends GetxController {
  InvoiceController(this._repository, Invoice initial) : invoice = Rx(initial);

  final FeeRepository _repository;
  final Rx<Invoice> invoice;

  bool get canCollect =>
      SessionController.to.access.value.canWrite(AppModule.finance) &&
      invoice.value.balanceMinor > 0;

  Future<void> reload() async {
    try {
      invoice.value = await _repository.invoice(invoice.value.id, invoice.value.currency);
    } on Exception {
      // Keep showing the copy already on screen.
    }
  }
}

class PaymentController extends GetxController {
  PaymentController(this._repository, this.invoice);

  final FeeRepository _repository;
  final Invoice invoice;

  /// Fixed for the life of this form; see [FeeRepository.recordPayment].
  final String _paymentId = newPaymentId();

  final RxBool saving = false.obs;
  final RxBool loading = true.obs;
  final Rxn<FinancePreferences> preferences = Rxn();
  final Rxn<Object> error = Rxn();

  @override
  void onInit() {
    super.onInit();
    unawaited(load());
  }

  Future<void> load() async {
    loading.value = true;
    error.value = null;
    try {
      preferences.value = await _repository.preferences();
    } on Exception catch (e) {
      error.value = e;
    }
    loading.value = false;
  }

  /// Returns the failure, or null once the server has the payment.
  Future<Object?> save({
    required int amountMinor,
    required DateTime date,
    required String method,
    required String note,
  }) async {
    if (saving.value) return const NetworkException();
    saving.value = true;
    try {
      await _repository.recordPayment(
        id: _paymentId,
        invoiceId: invoice.id,
        amountMinor: amountMinor,
        date: date,
        method: method,
        note: note,
      );
      return null;
    } on Exception catch (e) {
      return e;
    } finally {
      saving.value = false;
    }
  }
}

String newPaymentId([Random? source]) {
  final random = source ?? Random.secure();
  final hex = [for (var i = 0; i < 16; i++) random.nextInt(256).toRadixString(16).padLeft(2, '0')]
      .join();
  return 'pay-$hex';
}
