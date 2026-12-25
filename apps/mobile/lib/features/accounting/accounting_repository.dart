import '../../core/network/api_client.dart';
import '../../core/network/api_exception.dart';
import '../../core/paging/paged_controller.dart';
import '../../core/utils/format.dart';
import '../../core/utils/json.dart';
import 'account_models.dart';
import 'report_models.dart';
import 'voucher_models.dart';

typedef DateSpan = ({DateTime from, DateTime to});

/// `/api/accounting`, with the same calls the web app makes.
class AccountingRepository {
  const AccountingRepository(this._api);

  static const _base = '/api/accounting';

  final ApiClient _api;

  static String _id(String id) => Uri.encodeComponent(id);

  Future<BookPreferences> preferences() async =>
      BookPreferences.fromJson((await _api.get('$_base/preferences')).object('preferences'));

  Future<Chart> chart() async =>
      Chart((await _api.get('$_base/accounts')).list('accounts').map(Account.new));

  Future<void> saveAccount(Json record) => _api.put('$_base/accounts/bulk', [record]);

  Future<PageResult<Voucher>> vouchers(
    PageRequest request, {
    VoucherFilter filter = VoucherFilter.all,
  }) async => PageResult.fromJson(
    await _api.get(
      '$_base/entries',
      query: {
        'page': request.page,
        'limit': request.limit,
        'search': request.search,
        'status': filter.status,
        'sortField': 'date',
        'sortDir': 'desc',
        'includeLines': false,
      },
    ),
    'entries',
    Voucher.new,
  );

  Future<Voucher> voucher(String id) async => Voucher(await _api.get('$_base/entries/${_id(id)}'));

  /// Saves one voucher. When the answer is lost, asks whether the voucher arrived: a second
  /// save of a posted one is refused, though the first worked.
  Future<void> saveVoucher(Json record) async {
    try {
      await _api.put('$_base/entries/bulk', [record]);
    } on NetworkException {
      if (!await _arrived(record)) rethrow;
    } on ApiException catch (e) {
      if (e.body.str('code') != 'accounting.voucher.posted' || !await _arrived(record)) rethrow;
    }
  }

  Future<bool> _arrived(Json record) async {
    try {
      final saved = await voucher(record.str('id'));
      return saved.raw.str('updatedAt') != record.str('updatedAt') &&
          saved.status == record.str('status') &&
          saved.date == record.str('date') &&
          saved.description == record.str('description') &&
          saved.total == Voucher(record).total;
    } on Exception {
      return false;
    }
  }

  Future<void> deleteDraft(String id) => _api.delete('$_base/entries/${_id(id)}');

  Future<void> reverse(String id, {required DateTime date, required String reason}) =>
      _api.post('$_base/entries/${_id(id)}/reverse', {'date': isoDay(date), 'reason': reason});

  Future<BookFigures> figures(DateSpan span) async => BookFigures(
    await _api.get(
      '$_base/report-aggregates',
      query: {'dateFrom': isoDay(span.from), 'dateTo': isoDay(span.to)},
    ),
  );

  Future<Json> ledger(String accountId, PageRequest request, DateSpan? span) => _api.get(
    '$_base/ledger',
    query: {
      'accountId': accountId,
      'page': request.page,
      'limit': request.limit,
      'dateFrom': span == null ? null : isoDay(span.from),
      'dateTo': span == null ? null : isoDay(span.to),
    },
  );

  Future<Json> aging(PageRequest request, DateTime day) => _api.get(
    '$_base/receivables-aging',
    query: {'asOf': isoDay(day), 'page': request.page, 'limit': request.limit},
  );

  Future<List<FiscalYear>> fiscalYears() async =>
      (await _api.get('$_base/fiscal-years')).list('fiscalYears').map(FiscalYear.new).toList()
        ..sort((a, b) => b.startDate.compareTo(a.startDate));

  Future<List<PostingPeriod>> periods(String yearId) async => (await _api.get(
    '$_base/posting-periods',
    query: {'fiscalYearId': yearId},
  )).list('periods').map(PostingPeriod.new).toList();

  Future<void> setPeriodOpen(String id, {required bool open}) =>
      _api.post('$_base/posting-periods/${_id(id)}/${open ? 'reopen' : 'close'}');
}
