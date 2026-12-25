import 'package:get/get.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme/app_tokens.dart';
import '../../core/utils/format.dart';
import '../../core/utils/labels.dart';
import '../../core/widgets/app_button.dart';
import '../../core/widgets/app_choices.dart';
import '../../core/widgets/app_display.dart';
import '../../core/widgets/app_list.dart';
import '../../core/widgets/app_overlays.dart';
import '../../core/widgets/app_page.dart';
import '../../core/widgets/app_states.dart';
import 'report_controllers.dart';
import 'report_models.dart';

class PeriodsView extends GetView<PeriodsController> {
  const PeriodsView({super.key});

  Future<void> _toggle(PostingPeriod period) async {
    final close = period.isOpen;
    final month = _month(period);
    final sure = await confirmAction(
      title: (close ? 'books.closeTitle' : 'books.reopenTitle').trParams({'month': month}),
      text: close ? 'books.closeText'.tr : 'books.reopenText'.tr,
      action: close ? 'books.close'.tr : 'books.reopen'.tr,
    );
    if (!sure) return;
    final failure = await controller.setOpen(period, open: !close);
    showToast(
      failure == null
          ? (close ? 'books.closedToast' : 'books.reopenedToast').trParams({'month': month})
          : errorText(failure),
    );
  }

  static String _month(PostingPeriod period) => formatDayText(period.startDate, pattern: 'MMMM y');

  @override
  Widget build(BuildContext context) => Obx(() {
    final year = controller.year.value;
    return AppPage(
      title: 'books.periods'.tr,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (controller.years.length > 1)
            AppFilterChips<String?>(
              choices: [for (final y in controller.years) (value: y.id, label: y.label)],
              selected: year?.id,
              onSelected: (id) => controller.show(controller.years.firstWhere((y) => y.id == id)),
            ),
          Expanded(child: _list(context, year)),
        ],
      ),
    );
  });

  Widget _list(BuildContext context, FiscalYear? year) {
    final error = controller.error.value;
    if (controller.periods.isEmpty) {
      if (controller.loading.value) return const AppLoadingRows();
      if (error != null) return AppErrorState(error, onRetry: controller.load);
      return AppMessage(
        icon: LucideIcons.calendarDays,
        title: 'books.noYears'.tr,
        text: 'books.noYearsHint'.tr,
      );
    }
    return RefreshIndicator(
      onRefresh: controller.load,
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.only(bottom: AppSpace.xl),
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(
              AppSpace.page,
              AppSpace.xs,
              AppSpace.page,
              AppSpace.md,
            ),
            child: Text(
              year?.isClosed ?? false ? 'books.yearClosed'.tr : 'books.periodsHint'.tr,
              style: context.detailStyle,
            ),
          ),
          for (final period in controller.periods)
            AppListRow(
              title: _month(period),
              detail: period.isOpen || period.closedAt.isEmpty
                  ? null
                  : 'books.closedOn'.trParams({'date': formatDayText(period.closedAt)}),
              leading: AppBadge(statusLabel(period.status), tone: statusTone(period.status)),
              trailing: controller.canChange
                  ? AppButton(
                      label: period.isOpen ? 'books.close'.tr : 'books.reopen'.tr,
                      variant: AppButtonVariant.outline,
                      compact: true,
                      expand: false,
                      busy: controller.changing.value == period.id,
                      onPressed: () => _toggle(period),
                    )
                  : null,
            ),
        ],
      ),
    );
  }
}
