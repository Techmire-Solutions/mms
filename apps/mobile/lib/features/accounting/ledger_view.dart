import 'package:get/get.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/routes.dart';
import '../../core/paging/paged_list.dart';
import '../../core/theme/app_tokens.dart';
import '../../core/utils/format.dart';
import '../../core/widgets/app_button.dart';
import '../../core/widgets/app_list.dart';
import '../../core/widgets/app_page.dart';
import 'account_controllers.dart';
import 'books_controller.dart';
import 'report_models.dart';
import 'span_chips.dart';

/// Everything that moved one account, with its balance after each line.
class LedgerView extends GetView<LedgerController> {
  const LedgerView({super.key});

  @override
  Widget build(BuildContext context) => Obx(() {
    final account = controller.account.value;
    final money = BooksController.to.money;
    return AppPage(
      title: account.name,
      subtitle: [ltr(account.code), 'books.type.${account.type.name}'.tr].join(' · '),
      actions: [
        if (controller.canEdit)
          AppIconButton(
            icon: LucideIcons.pencil,
            label: 'books.editAccount'.tr,
            onPressed: () async {
              await Get.toNamed<void>(Routes.accountForm, arguments: account);
              await controller.refreshList();
            },
          ),
      ],
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(AppSpace.page, 0, AppSpace.page, AppSpace.md),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('books.balance'.tr, style: context.detailStyle),
                Text(
                  money(account.type.natural(controller.closing.value)),
                  style: context.textStyle(28, weight: FontWeight.w600),
                ),
                if (controller.span.value != null)
                  Text(
                    'books.openingBalance'.trParams({
                      'amount': money(account.type.natural(controller.opening.value)),
                    }),
                    style: context.detailStyle,
                  ),
              ],
            ),
          ),
          SpanChips(
            withAll: true,
            selected: controller.choice.value,
            span: controller.span.value,
            onSelected: controller.choose,
          ),
          Expanded(
            child: PagedList<LedgerLine>(
              controller: controller,
              emptyTitle: 'books.noMovement'.tr,
              emptyText: 'books.noMovementHint'.tr,
              itemBuilder: (context, line) => _row(context, line, money),
            ),
          ),
        ],
      ),
    );
  });

  Widget _row(BuildContext context, LedgerLine line, String Function(num) money) {
    final type = controller.account.value.type;
    final isDebit = line.debit > 0;
    return AppListRow(
      title: line.description.isEmpty ? 'books.noDescription'.tr : line.description,
      detail: [formatDayText(line.date), if (line.ref.isNotEmpty) ltr(line.ref)].join(' · '),
      trailing: Column(
        crossAxisAlignment: CrossAxisAlignment.end,
        children: [
          Text(
            '${isDebit ? 'books.debit'.tr : 'books.credit'.tr} '
            '${money(isDebit ? line.debit : line.credit)}',
            style: context.textStyle(AppText.body, weight: FontWeight.w600),
          ),
          Text(money(type.natural(line.running)), style: context.detailStyle),
        ],
      ),
      onTap: () => Get.toNamed<void>(Routes.voucher, arguments: line.entryId),
    );
  }
}
