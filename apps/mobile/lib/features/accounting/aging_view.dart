import 'package:get/get.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/paging/paged_list.dart';
import '../../core/theme/app_tokens.dart';
import '../../core/utils/format.dart';
import '../../core/widgets/app_button.dart';
import '../../core/widgets/app_display.dart';
import '../../core/widgets/app_list.dart';
import '../../core/widgets/app_page.dart';
import 'books_controller.dart';
import 'report_controllers.dart';
import 'report_models.dart';

/// Who owes fees and for how long.
class AgingView extends GetView<AgingController> {
  const AgingView({super.key});

  @override
  Widget build(BuildContext context) => Obx(() {
    final money = BooksController.to.money;
    return AppPage(
      title: ReportKind.aging.title,
      subtitle: 'books.asOf'.trParams({'date': formatDay(controller.day.value)}),
      actions: [
        AppIconButton(
          icon: LucideIcons.calendar,
          label: 'books.day.custom'.tr,
          onPressed: controller.pick,
        ),
      ],
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (controller.owed.value > 0)
            Padding(
              padding: const EdgeInsets.fromLTRB(AppSpace.page, 0, AppSpace.page, AppSpace.md),
              child: AppCard(
                padding: const EdgeInsets.symmetric(horizontal: AppSpace.lg, vertical: AppSpace.xs),
                child: Column(
                  children: [
                    for (final MapEntry(:key, :value) in controller.totals.entries)
                      if (value != 0) AppKeyValue('books.late.$key'.tr, money(value)),
                    AppKeyValue(
                      'books.totalOwed'.tr,
                      money(controller.owed.value),
                      strong: true,
                      last: true,
                    ),
                  ],
                ),
              ),
            ),
          Expanded(
            child: PagedList<AgingRow>(
              controller: controller,
              emptyTitle: 'books.nothingOwed'.tr,
              itemBuilder: (context, row) => AppListRow(
                title: row.studentName,
                detail: [if (row.className.isNotEmpty) row.className, _oldest(row)].join(' · '),
                trailing: Text(
                  money(row.total),
                  style: context.textStyle(AppText.body, weight: FontWeight.w600),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  });

  /// The longest wait is what decides whom to call first.
  String _oldest(AgingRow row) {
    final late = row.buckets.entries.where((bucket) => bucket.value > 0);
    return late.isEmpty ? '' : 'books.late.${late.last.key}'.tr;
  }
}
