import '../../core/utils/format.dart';
import '../../core/utils/json.dart';
import 'account_models.dart';

class ReportRow {
  ReportRow(Json json)
    : id = json.str('id'),
      code = json.str('code'),
      name = json.str('name'),
      type = AccountType.parse(json.str('type')),
      debit = json.number('totalDebit'),
      credit = json.number('totalCredit'),
      balance = json.number('balance');

  final String id;
  final String code;
  final String name;
  final AccountType type;
  final num debit;
  final num credit;

  /// On the account's own side: positive is the usual direction.
  final num balance;

  bool get isEmpty => debit == 0 && credit == 0 && balance == 0;
}

typedef CashFlowSection = ({num inflow, num outflow, num net});

/// Every figure for a stretch of dates, added up by the server.
class BookFigures {
  BookFigures(Json json)
    : revenue = json.number('revenue'),
      expenses = json.number('expenses'),
      surplus = json.number('netSurplus'),
      assets = json.number('assets'),
      liabilities = json.number('liabilities'),
      equity = json.number('equity'),
      netCash = json.number('netCashFlow'),
      trialBalance = _rows(json, 'trialBalance'),
      income = _rows(json, 'incomeStatementTrialBalance'),
      position = _rows(json, 'balanceSheetTrialBalance'),
      cashFlow = {
        for (final name in ['operating', 'investing', 'financing'])
          name: _section(json.object('cashFlowSections').object(name)),
      };

  static List<ReportRow> _rows(Json json, String key) =>
      json.list(key).map(ReportRow.new).where((row) => !row.isEmpty).toList();

  static CashFlowSection _section(Json json) =>
      (inflow: json.number('inflow'), outflow: json.number('outflow'), net: json.number('net'));

  final num revenue;
  final num expenses;
  final num surplus;
  final num assets;
  final num liabilities;
  final num equity;
  final num netCash;
  final List<ReportRow> trialBalance;
  final List<ReportRow> income;

  /// Balances on the last day, not only what moved between the dates.
  final List<ReportRow> position;
  final Map<String, CashFlowSection> cashFlow;

  /// The part of the equity figure that no equity account holds yet.
  num get openResult => fromMinorUnits(
    position
        .where((row) => row.type == AccountType.equity)
        .fold(toMinorUnits(equity), (left, row) => left - toMinorUnits(row.balance)),
  );
}

class LedgerLine {
  LedgerLine(Json json)
    : entryId = json.str('entryId'),
      date = json.str('date'),
      ref = json.str('ref'),
      description = json.str('description'),
      debit = json.number('debit'),
      credit = json.number('credit'),
      running = json.number('running');

  final String entryId;
  final String date;
  final String ref;
  final String description;
  final num debit;
  final num credit;

  /// Debits minus credits so far.
  final num running;
}

class AgingRow {
  AgingRow(Json json)
    : studentName = json.str('studentName'),
      className = json.str('className'),
      buckets = agingBuckets(json),
      total = json.number('total');

  final String studentName;
  final String className;
  final Map<String, num> buckets;
  final num total;
}

/// Days late → amount, in order. The names are translation keys too.
Map<String, num> agingBuckets(Json json) => {
  for (final name in ['current', 'd1_30', 'd31_60', 'd61_90', 'd90_plus']) name: json.number(name),
};

class FiscalYear {
  FiscalYear(Json json)
    : id = json.str('id'),
      label = json.str('label'),
      startDate = json.str('startDate'),
      endDate = json.str('endDate'),
      status = json.str('status');

  final String id;
  final String label;
  final String startDate;
  final String endDate;
  final String status;

  bool get isClosed => status == 'closed';
  bool covers(String day) => startDate.compareTo(day) <= 0 && endDate.compareTo(day) >= 0;
}

class PostingPeriod {
  PostingPeriod(Json json)
    : id = json.str('id'),
      startDate = json.str('startDate'),
      endDate = json.str('endDate'),
      status = json.str('status'),
      closedAt = json.str('closedAt');

  final String id;
  final String startDate;
  final String endDate;
  final String status;
  final String closedAt;

  bool get isOpen => status == 'open';
}
