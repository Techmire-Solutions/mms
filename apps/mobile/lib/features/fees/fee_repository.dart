import '../../core/network/api_client.dart';
import '../../core/paging/paged_controller.dart';
import '../../core/utils/format.dart';
import '../../core/utils/json.dart';
import 'fee_models.dart';

enum FeeFilter {
  open('pending,partial,overdue'),
  overdue('overdue'),
  paid('paid'),
  all(null);

  const FeeFilter(this.statuses);

  final String? statuses;
}

class FeeRepository {
  const FeeRepository(this._api);

  final ApiClient _api;

  Future<FinancePreferences> preferences() async => FinancePreferences.fromJson(
    (await _api.get('/api/finance/preferences')).object('preferences'),
  );

  Future<FinanceTotals> totals() async =>
      FinanceTotals.fromJson((await _api.get('/api/finance/metrics')).object('metrics'));

  Future<PageResult<Invoice>> invoices(
    PageRequest request, {
    required FeeFilter filter,
    required String currency,
  }) async => PageResult.fromJson(
    await _api.get(
      '/api/finance/invoices',
      query: {
        'page': request.page,
        'limit': request.limit,
        'search': request.search,
        'status': filter.statuses,
      },
    ),
    'invoices',
    (json) => Invoice.fromJson(json, currency),
  );

  Future<Invoice> invoice(String id, String currency) async => Invoice.fromJson(
    (await _api.get('/api/finance/invoices/${Uri.encodeComponent(id)}')).object('invoice'),
    currency,
  );

  Future<List<Invoice>> openInvoicesFor(String studentId) async {
    final currency = (await preferences()).currency;
    final response = await _api.get(
      '/api/finance/invoices',
      query: {'page': 1, 'limit': 20, 'studentId': studentId, 'status': FeeFilter.open.statuses},
    );
    return [
      for (final json in response.list('invoices'))
        // A server without the student filter would send everyone's invoices.
        if (json.str('studentId') == studentId) Invoice.fromJson(json, currency),
    ].where((invoice) => invoice.balanceMinor > 0).toList();
  }

  /// [id] is made once per form, so a retry after a lost answer is not a second payment.
  Future<void> recordPayment({
    required String id,
    required String invoiceId,
    required int amountMinor,
    required DateTime date,
    required String method,
    required String note,
  }) => _api.post('/api/finance/payments', {
    'id': id,
    'invoiceId': invoiceId,
    'amount': fromMinorUnits(amountMinor),
    'date': isoDay(date),
    'method': method,
    'note': note,
  });
}
