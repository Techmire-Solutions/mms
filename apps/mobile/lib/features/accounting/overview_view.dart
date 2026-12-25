import 'package:get/get.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/routes.dart';
import '../../core/session/session_controller.dart';
import '../../core/theme/app_tokens.dart';
import '../../core/utils/format.dart';
import '../../core/widgets/app_button.dart';
import '../../core/widgets/app_display.dart';
import '../../core/widgets/app_list.dart';
import '../../core/widgets/app_page.dart';
import '../../core/widgets/app_states.dart';
import '../home/greeting.dart';
import '../notifications/notifications.dart';
import 'account_models.dart';
import 'accounting_level.dart';
import 'accounts_shell.dart';
import 'books_controller.dart';
import 'overview_controller.dart';
import 'report_controllers.dart';
import 'voucher_controllers.dart';
import 'voucher_models.dart';

class OverviewView extends GetView<OverviewController> {
  const OverviewView({super.key});

  @override
  Widget build(BuildContext context) => Obx(() {
    final access = SessionController.to.access.value;
    final error = controller.error.value;
    final figures = controller.figures.value;
    if (!access.seesBooks && !access.seesFees) return const _NoAccess();
    return RefreshIndicator(
      onRefresh: () => Future.wait([controller.load(), refreshNotifications()]),
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.only(bottom: AppSpace.xl),
        children: [
          const HomeGreeting(),
          if (error != null)
            Padding(
              padding: const EdgeInsets.fromLTRB(AppSpace.page, 0, AppSpace.page, AppSpace.md),
              child: AppNotice(
                icon: LucideIcons.triangleAlert,
                title: 'home.partFailed'.tr,
                text: errorText(error),
              ),
            ),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: AppSpace.page),
            child: Column(
              spacing: AppSpace.md,
              children: [
                if (figures != null)
                  _MonthCard(controller)
                else if (controller.loading.value)
                  const AppSkeleton(height: 170, width: double.infinity, radius: AppRadius.lg),
                _Tiles(controller),
                if (access.draftsVouchers) const _QuickActions(),
              ],
            ),
          ),
          if (access.seesBooks) ...[
            if (controller.drafts.value > 0) _DraftsRow(controller.drafts.value),
            AppSectionTitle('books.reports'.tr),
            for (final kind in ReportKind.values)
              AppMenuRow(
                kind.icon,
                kind.title,
                () => Get.toNamed<void>(Routes.report, arguments: kind),
              ),
          ],
        ],
      ),
    );
  });
}

class _MonthCard extends StatelessWidget {
  const _MonthCard(this.controller);

  final OverviewController controller;

  @override
  Widget build(BuildContext context) {
    final money = BooksController.to.money;
    final figures = controller.figures.value!;
    return AppCard(
      onTap: () => Get.toNamed<void>(Routes.report, arguments: ReportKind.income),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            figures.surplus < 0 ? 'books.monthDeficit'.tr : 'books.monthSurplus'.tr,
            style: context.detailStyle,
          ),
          FittedBox(
            fit: BoxFit.scaleDown,
            alignment: AlignmentDirectional.centerStart,
            child: Text(
              money(figures.surplus.abs()),
              style: context.textStyle(
                AppText.figure,
                weight: FontWeight.w600,
                color: figures.surplus < 0 ? context.colors.destructive : null,
              ),
            ),
          ),
          const SizedBox(height: AppSpace.xs),
          AppKeyValue('books.income'.tr, money(figures.revenue)),
          AppKeyValue('books.expenses'.tr, money(figures.expenses), last: true),
        ],
      ),
    );
  }
}

class _Tiles extends StatelessWidget {
  const _Tiles(this.controller);

  final OverviewController controller;

  @override
  Widget build(BuildContext context) {
    final fees = controller.fees.value;
    final shell = Get.find<AccountsShellController>();
    final tiles = [
      if (controller.figures.value != null)
        AppFigureTile(
          'books.cashAndBank'.tr,
          BooksController.to.money(controller.cash),
          () => shell.open(AccountsTab.chart),
        ),
      if (fees != null)
        AppFigureTile(
          'books.feesOwed'.tr,
          formatMoney(fees.outstanding, controller.feeCurrency.value),
          () => shell.open(AccountsTab.fees),
        ),
    ];
    if (tiles.isEmpty) return const SizedBox.shrink();
    return IntrinsicHeight(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: AppSpace.md,
        children: [for (final tile in tiles) Expanded(child: tile)],
      ),
    );
  }
}

class _QuickActions extends StatelessWidget {
  const _QuickActions();

  @override
  Widget build(BuildContext context) => Row(
    spacing: AppSpace.md,
    children: [
      for (final (kind, icon) in [
        (VoucherKind.moneyIn, LucideIcons.arrowDownLeft),
        (VoucherKind.moneyOut, LucideIcons.arrowUpRight),
      ])
        Expanded(
          child: AppButton(
            label: 'books.kind.${kind.name}'.tr,
            icon: icon,
            variant: AppButtonVariant.outline,
            onPressed: () => openVoucherForm(kind),
          ),
        ),
    ],
  );
}

class _DraftsRow extends StatelessWidget {
  const _DraftsRow(this.count);

  final int count;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: AppSpace.md),
    child: AppMenuRow(
      LucideIcons.filePen,
      'books.draftsWaiting'.trParams({'count': formatCount(count)}),
      () {
        Get.find<VouchersController>().applyFilter(VoucherFilter.draft);
        Get.find<AccountsShellController>().open(AccountsTab.vouchers);
      },
      detail: SessionController.to.access.value.postsVouchers
          ? 'books.draftsToPost'.tr
          : 'books.draftsForOthers'.tr,
    ),
  );
}

class _NoAccess extends StatelessWidget {
  const _NoAccess();

  @override
  Widget build(BuildContext context) => AppMessage(
    icon: LucideIcons.lock,
    title: 'books.noAccess'.tr,
    text: 'books.noAccessHint'.tr,
    action: AppButton(
      label: 'action.checkAgain'.tr,
      variant: AppButtonVariant.outline,
      expand: false,
      onPressed: () async {
        try {
          await SessionController.to.loadAccess();
          await Get.find<OverviewController>().load();
        } on Exception {
          // The message on screen still holds.
        }
      },
    ),
  );
}

Future<void> openVoucherForm(VoucherKind kind, {Voucher? draft, JournalTemplate? template}) async =>
    Get.toNamed<void>(
      Routes.voucherForm,
      arguments: (kind: kind, draft: draft, template: template),
    );
