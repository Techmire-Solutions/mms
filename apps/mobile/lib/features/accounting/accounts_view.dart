import 'package:get/get.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/routes.dart';
import '../../core/theme/app_tokens.dart';
import '../../core/utils/format.dart';
import '../../core/widgets/app_button.dart';
import '../../core/widgets/app_choices.dart';
import '../../core/widgets/app_display.dart';
import '../../core/widgets/app_field.dart';
import '../../core/widgets/app_list.dart';
import '../../core/widgets/app_page.dart';
import '../../core/widgets/app_states.dart';
import 'account_controllers.dart';
import 'account_models.dart';
import 'books_controller.dart';

/// The chart of accounts, grouped by kind, with today's balances.
class AccountsView extends GetView<AccountsController> {
  const AccountsView({super.key});

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      Obx(
        () => AppHeader(
          root: true,
          title: 'books.accounts'.tr,
          actions: [
            if (controller.canEdit)
              AppIconButton(
                icon: LucideIcons.plus,
                label: 'books.newAccount'.tr,
                outlined: true,
                onPressed: () => Get.toNamed<void>(Routes.accountForm),
              ),
          ],
        ),
      ),
      AppSearchField(
        hint: 'books.searchAccounts'.tr,
        onChanged: (value) => controller.search.value = value,
      ),
      Obx(
        () => AppFilterChips<AccountType?>(
          choices: [
            (value: null, label: 'filter.all'.tr),
            for (final type in AccountType.values)
              (value: type, label: 'books.types.${type.name}'.tr),
          ],
          selected: controller.type.value,
          onSelected: (type) => controller.type.value = type,
        ),
      ),
      Expanded(child: Obx(() => _list(context))),
    ],
  );

  Widget _list(BuildContext context) {
    final error = controller.error.value;
    final all = controller.books.chart.value.accounts;
    final shown = controller.shown;
    if (all.isEmpty && controller.loading.value) return const AppLoadingRows();
    if (error != null && controller.balances.isEmpty) {
      return AppErrorState(error, onRetry: controller.load);
    }
    return RefreshIndicator(
      onRefresh: controller.load,
      child: shown.isEmpty
          ? AppMessage(
              icon: LucideIcons.bookOpen,
              title: all.isEmpty ? 'books.noAccounts'.tr : 'state.noMatches'.tr,
              text: all.isEmpty ? 'books.noAccountsHint'.tr : 'state.noMatchesHint'.tr,
            )
          : ListView.builder(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.only(bottom: AppSpace.xl),
              itemCount: shown.length,
              itemBuilder: (context, index) => _AccountRow(
                controller,
                shown[index],
                startsGroup: index == 0 || shown[index - 1].type != shown[index].type,
              ),
            ),
    );
  }
}

class _AccountRow extends StatelessWidget {
  const _AccountRow(this.controller, this.account, {required this.startsGroup});

  final AccountsController controller;
  final Account account;
  final bool startsGroup;

  @override
  Widget build(BuildContext context) {
    final summary = controller.books.chart.value.isSummary(account);
    final row = AppListRow(
      title: account.name,
      strong: summary,
      detail: [ltr(account.code), if (account.subtype.isNotEmpty) account.subtype].join(' · '),
      trailing: switch (account) {
        Account(isActive: false) => AppBadge('status.inactive'.tr),
        // Income and expenses have no balance on a day, only a total between two.
        Account(type: AccountType.revenue || AccountType.expense) => null,
        _ when summary => null,
        // Rows are built lazily, out of sight of the list's own Obx.
        _ => Obx(
          () => Text(
            BooksController.to.money(controller.balances[account.id] ?? 0),
            style: context.textStyle(AppText.body, weight: FontWeight.w600),
          ),
        ),
      },
      onTap: () => Get.toNamed<void>(Routes.ledger, arguments: account),
    );
    if (!startsGroup) return row;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [AppSectionTitle('books.types.${account.type.name}'.tr), row],
    );
  }
}
