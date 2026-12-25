import 'package:get/get.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme/app_tokens.dart';
import '../../core/utils/format.dart';
import '../../core/widgets/app_field.dart';
import 'account_models.dart';
import 'account_picker.dart';
import 'books_controller.dart';
import 'voucher_draft.dart';
import 'voucher_models.dart';

/// Amount and two accounts, asked in everyday words instead of debit and credit.
class PairFields extends StatelessWidget {
  const PairFields({
    required this.draft,
    required this.problems,
    required this.onChanged,
    super.key,
  });

  final VoucherDraft draft;
  final Map<String, String> problems;
  final void Function(VoidCallback change) onChanged;

  @override
  Widget build(BuildContext context) {
    final currency = BooksController.to.currency;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: AppSpace.lg,
      children: [
        AppTextField(
          label: currency.isEmpty ? 'fees.amount'.tr : '${'fees.amount'.tr} (${ltr(currency)})',
          controller: draft.amount,
          forceLtr: true,
          keyboardType: const TextInputType.numberWithOptions(decimal: true),
          error: problems['amount'],
        ),
        ...switch (draft.kind) {
          VoucherKind.moneyIn => [
            _from('books.incomeFrom', draft.otherAccounts(AccountType.revenue)),
            _into('books.receivedInto', draft.moneyAccounts),
          ],
          VoucherKind.moneyOut => [
            _into('books.spentOn', draft.otherAccounts(AccountType.expense)),
            _from('books.paidFrom', draft.moneyAccounts),
          ],
          VoucherKind.transfer => [
            _from('books.moveFrom', draft.moneyAccounts),
            _into('books.moveTo', draft.moneyAccounts),
          ],
          _ => [
            _into('books.debitAccount', draft.accounts),
            _from('books.creditAccount', draft.accounts),
          ],
        },
      ],
    );
  }

  Widget _into(String label, List<Account> accounts) => AccountField(
    label: label.tr,
    accountId: draft.into,
    accounts: accounts,
    error: problems['into'],
    onPicked: (id) => onChanged(() => draft.into = id),
  );

  Widget _from(String label, List<Account> accounts) => AccountField(
    label: label.tr,
    accountId: draft.from,
    accounts: accounts,
    error: problems['from'],
    onPicked: (id) => onChanged(() => draft.from = id),
  );
}
