import 'package:get/get.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/utils/format.dart';
import 'account_models.dart';
import 'voucher_controllers.dart';
import 'voucher_models.dart';

/// The accounts and amounts of a voucher being written, and whether they add up.
class VoucherDraft {
  VoucherDraft({
    required this.kind,
    required Chart chart,
    required String currency,
    Voucher? saved,
    JournalTemplate? template,
  }) : accounts = chart.postable(currency),
       lines = saved == null ? [] : saved.lines.map(DraftLine.from).toList() {
    String known(String? id) => accounts.any((a) => a.id == id) ? id! : '';
    final money = accounts.firstWhereOrNull((a) => a.isMoney)?.id ?? '';
    switch (kind) {
      case VoucherKind.moneyIn:
        into = money;
      case VoucherKind.moneyOut || VoucherKind.transfer:
        from = money;
      case VoucherKind.template:
        into = known(template?.debitId);
        from = known(template?.creditId);
      case VoucherKind.journal:
        break;
    }
  }

  final VoucherKind kind;
  final List<Account> accounts;
  final TextEditingController amount = TextEditingController();

  /// Debited and credited accounts of a simple voucher.
  String into = '';
  String from = '';

  /// Lines of a journal voucher.
  List<DraftLine> lines;

  final List<String> _pairIds = [newUuid(), newUuid()];

  List<Account> get moneyAccounts => accounts.where((a) => a.isMoney).toList();

  /// Everything that is not cash or bank, with the likeliest kind first.
  List<Account> otherAccounts(AccountType likely) {
    final others = accounts.where((a) => !a.isMoney);
    return [...others.where((a) => a.type == likely), ...others.where((a) => a.type != likely)];
  }

  int get debit => lines.fold(0, (sum, line) => sum + line.debit);
  int get credit => lines.fold(0, (sum, line) => sum + line.credit);
  int get difference => debit - credit;

  /// Field name → what is wrong with it. A draft may still be out of balance.
  Map<String, String> problems({required bool post}) {
    if (kind == VoucherKind.journal) {
      final problem = _lineProblem(post: post);
      return {'lines': ?problem};
    }
    return {
      if (parseMinorUnits(amount.text) == null) 'amount': 'fees.amountInvalid'.tr,
      if (into.isEmpty) 'into': 'books.chooseAccount'.tr,
      if (from.isEmpty)
        'from': 'books.chooseAccount'.tr
      else if (into == from)
        'from': 'books.sameAccount'.tr,
    };
  }

  String? _lineProblem({required bool post}) {
    if (lines.isEmpty || (post && lines.length < 2)) return 'books.needTwoLines'.tr;
    if (lines.any((line) => !line.isComplete)) return 'books.lineIncomplete'.tr;
    return post && difference != 0 ? 'error.accounting.voucher.unbalanced'.tr : null;
  }

  List<DraftLine> toLines() => kind == VoucherKind.journal
      ? lines
      : pairLines(ids: _pairIds, into: into, from: from, amount: parseMinorUnits(amount.text)!);

  void dispose() => amount.dispose();
}
