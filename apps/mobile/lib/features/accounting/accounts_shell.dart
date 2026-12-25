import 'package:get/get.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/session/access_policy.dart';
import '../../core/widgets/app_tab_shell.dart';
import '../fees/fees_view.dart';
import 'accounting_level.dart';
import 'accounts_more_view.dart';
import 'accounts_view.dart';
import 'overview_view.dart';
import 'vouchers_view.dart';

enum AccountsTab implements AppTab {
  overview(LucideIcons.house, 'books.overview', OverviewView()),
  vouchers(LucideIcons.receiptText, 'books.vouchers', VouchersView()),
  chart(LucideIcons.bookOpen, 'books.accounts', AccountsView()),
  fees(LucideIcons.wallet, 'fees.title', FeesView()),
  more(LucideIcons.ellipsis, 'more.title', AccountsMoreView());

  const AccountsTab(this.icon, this.labelKey, this.page);

  @override
  final IconData icon;
  @override
  final String labelKey;
  @override
  final Widget page;

  @override
  bool allowedBy(AccessPolicy access) => switch (this) {
    AccountsTab.overview || AccountsTab.more => true,
    AccountsTab.vouchers || AccountsTab.chart => access.seesBooks,
    AccountsTab.fees => access.seesFees,
  };
}

class AccountsShellController extends AppTabController<AccountsTab> {
  AccountsShellController() : super(AccountsTab.values);
}

class AccountsShellView extends GetView<AccountsShellController> {
  const AccountsShellView({super.key});

  @override
  Widget build(BuildContext context) => AppTabShell(controller: controller);
}
