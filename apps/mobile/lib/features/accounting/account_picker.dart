import 'package:get/get.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/utils/format.dart';
import '../../core/widgets/app_field.dart';
import '../../core/widgets/app_overlays.dart';
import 'account_models.dart';
import 'books_controller.dart';

/// Chooses one account by name or code.
class AccountField extends StatelessWidget {
  const AccountField({
    required this.label,
    required this.accountId,
    required this.accounts,
    required this.onPicked,
    this.error,
    super.key,
  });

  final String label;
  final String accountId;
  final List<Account> accounts;
  final ValueChanged<String> onPicked;
  final String? error;

  @override
  Widget build(BuildContext context) => AppPickerField(
    label: label,
    value: BooksController.to.accountName(accountId),
    placeholder: 'books.chooseAccount'.tr,
    icon: LucideIcons.chevronDown,
    error: error,
    onTap: () async {
      final picked = await showAppSearchPicker<Account>(
        title: label,
        hint: 'books.searchAccounts'.tr,
        items: accounts,
        matches: (account, search) => account.matches(search),
        choice: (account) => (value: account, label: account.name),
        detail: (account) => [ltr(account.code), 'books.type.${account.type.name}'.tr].join(' · '),
      );
      if (picked != null) onPicked(picked.id);
    },
  );
}
