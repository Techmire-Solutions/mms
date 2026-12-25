import '../../core/utils/format.dart';
import '../../core/utils/json.dart';

class VoucherLine {
  VoucherLine(Json json)
    : id = json.str('id'),
      accountId = json.str('account_id'),
      debit = json.number('debit'),
      credit = json.number('credit'),
      description = json.str('description'),
      currency = json.str('txn_currency');

  final String id;
  final String accountId;
  final num debit;
  final num credit;
  final String description;
  final String currency;
}

class Voucher {
  Voucher(this.raw)
    : id = raw.str('id'),
      date = raw.str('date'),
      ref = raw.str('ref'),
      description = raw.str('description'),
      status = raw.str('status'),
      createdBy = raw.str('created_by'),
      sourceType = raw.str('source_type'),
      reversalId = raw.str('active_reversal_entry_id'),
      lines = raw.list('lines').map(VoucherLine.new).toList();

  /// As the server sent it, `updatedAt` included. Posting sends it back whole, and the
  /// server refuses if someone changed the voucher in between.
  final Json raw;

  final String id;
  final String date;
  final String ref;
  final String description;
  final String status;
  final String createdBy;
  final String sourceType;
  final String reversalId;
  final List<VoucherLine> lines;

  bool get isDraft => status == 'draft';
  bool get isReversed => reversalId.isNotEmpty;

  /// What the badge says.
  String get stateLabel => isReversed ? 'reversed' : status;

  num get total => raw.containsKey('debitTotal')
      ? raw.number('debitTotal')
      : fromMinorUnits(lines.fold(0, (sum, line) => sum + toMinorUnits(line.debit)));

  num get creditTotal =>
      fromMinorUnits(lines.fold(0, (sum, line) => sum + toMinorUnits(line.credit)));

  bool get isBalanced => lines.length > 1 && toMinorUnits(total) == toMinorUnits(creditTotal);

  /// Lines in another currency carry exchange rates this app has no fields for.
  bool isForeign(String currency) =>
      lines.any((line) => line.currency.isNotEmpty && line.currency != currency);

  /// Made by another part of MMS, which is also where it is undone.
  static const _undoneElsewhere = {
    'invoice',
    'payment',
    'closing',
    'fx_reval',
    'fx_reval_reversal',
    'ias29_restate',
    'ias29_reversal',
    'hedge_val',
    'hedge_val_rev',
    'hedge_settle',
    'hedge_reclass',
  };

  bool get canBeReversed =>
      status == 'posted' && !isReversed && !_undoneElsewhere.contains(sourceType);
}

/// One line being typed, in minor units. A line has a debit or a credit, never both.
class DraftLine {
  const DraftLine({
    required this.id,
    this.accountId = '',
    this.debit = 0,
    this.credit = 0,
    this.description = '',
  });

  factory DraftLine.from(VoucherLine line) => DraftLine(
    id: line.id,
    accountId: line.accountId,
    debit: toMinorUnits(line.debit),
    credit: toMinorUnits(line.credit),
    description: line.description,
  );

  final String id;
  final String accountId;
  final int debit;
  final int credit;
  final String description;

  bool get isBlank => accountId.isEmpty && debit == 0 && credit == 0;
  bool get isComplete => accountId.isNotEmpty && (debit > 0) != (credit > 0);

  Json toJson() => {
    'id': id,
    'account_id': accountId,
    'debit': fromMinorUnits(debit),
    'credit': fromMinorUnits(credit),
    'description': description,
  };
}

/// What the form asks for. The first three are a plain question each; the server still gets
/// a balanced pair of lines.
///
/// [template] is a pair of accounts the madrasa saved on the web under a name of its own.
enum VoucherKind { moneyIn, moneyOut, transfer, template, journal }

/// The two lines behind money in, money out and transfer: [into] is debited, [from] credited.
List<DraftLine> pairLines({
  required List<String> ids,
  required String into,
  required String from,
  required int amount,
}) => [
  DraftLine(id: ids.first, accountId: into, debit: amount),
  DraftLine(id: ids.last, accountId: from, credit: amount),
];

enum VoucherFilter {
  all(null),
  draft('draft'),
  posted('posted');

  const VoucherFilter(this.status);

  final String? status;
}
