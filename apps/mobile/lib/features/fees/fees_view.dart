import 'package:get/get.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/routes.dart';
import '../../core/paging/paged_list.dart';
import '../../core/theme/app_tokens.dart';
import '../../core/utils/format.dart';
import '../../core/utils/labels.dart';
import '../../core/widgets/app_choices.dart';
import '../../core/widgets/app_display.dart';
import '../../core/widgets/app_field.dart';
import '../../core/widgets/app_list.dart';
import '../../core/widgets/app_page.dart';
import 'fee_controllers.dart';
import 'fee_models.dart';
import 'fee_repository.dart';

class FeesView extends GetView<FeesController> {
  const FeesView({super.key});

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      AppHeader(root: true, title: 'fees.title'.tr),
      _Outstanding(controller),
      AppSearchField(hint: 'fees.search'.tr, onChanged: controller.searchFor),
      Obx(
        () => AppFilterChips<FeeFilter>(
          choices: [for (final f in FeeFilter.values) (value: f, label: 'fees.${f.name}'.tr)],
          selected: controller.filter.value,
          onSelected: controller.applyFilter,
        ),
      ),
      Expanded(
        child: PagedList<Invoice>(
          controller: controller,
          emptyTitle: 'fees.none'.tr,
          itemBuilder: (context, invoice) => AppListRow(
            title: invoice.studentName,
            detail: [
              if (invoice.className.isNotEmpty) invoice.className,
              if (invoice.dueDate.isNotEmpty)
                'fees.dueOn'.trParams({'date': formatDayText(invoice.dueDate, pattern: 'd MMM')}),
            ].join(' · '),
            trailing: Column(
              crossAxisAlignment: CrossAxisAlignment.end,
              spacing: AppSpace.xs,
              children: [
                Text(
                  invoice.isClosed ? invoice.money(invoice.finalAmount) : invoice.balanceText,
                  style: context.textStyle(AppText.body, weight: FontWeight.w600),
                ),
                AppBadge(statusLabel(invoice.status), tone: statusTone(invoice.status)),
              ],
            ),
            onTap: () async {
              await Get.toNamed<void>(Routes.invoice, arguments: invoice);
              await controller.refreshList();
            },
          ),
        ),
      ),
    ],
  );
}

class _Outstanding extends StatelessWidget {
  const _Outstanding(this.controller);

  final FeesController controller;

  @override
  Widget build(BuildContext context) => Obx(() {
    final totals = controller.totals.value;
    final currency = controller.preferences.value?.currency ?? '';
    if (totals == null) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.fromLTRB(AppSpace.page, 0, AppSpace.page, AppSpace.md),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('fees.outstanding'.tr, style: context.detailStyle),
          Text(
            formatMoney(totals.outstanding, currency),
            style: context.textStyle(28, weight: FontWeight.w600),
          ),
          if (totals.overdueCount > 0)
            Text(
              'fees.overdueCount'.trParams({'count': formatCount(totals.overdueCount)}),
              style: context.textStyle(AppText.detail, color: context.colors.destructive),
            ),
        ],
      ),
    );
  });
}
