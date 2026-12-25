import 'package:get/get.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/routes.dart';
import '../../core/theme/app_tokens.dart';
import '../../core/utils/format.dart';
import '../../core/widgets/app_display.dart';
import '../../core/widgets/app_list.dart';
import '../../core/widgets/app_page.dart';
import '../../core/widgets/app_states.dart';
import 'account_models.dart';
import 'books_controller.dart';
import 'report_controllers.dart';
import 'report_models.dart';
import 'span_chips.dart';

class ReportView extends GetView<ReportController> {
  const ReportView({super.key});

  @override
  Widget build(BuildContext context) => Obx(() {
    final figures = controller.figures.value;
    final error = controller.error.value;
    return AppPage(
      title: controller.kind.title,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SpanChips(
            oneDay: controller.kind.onOneDay,
            selected: controller.choice.value,
            span: controller.span.value,
            onSelected: (choice) => controller.choose(choice ?? SpanChoice.month),
          ),
          Expanded(
            child: error != null
                ? AppErrorState(error, onRetry: controller.load)
                : figures == null || controller.loading.value
                ? const AppLoadingRows()
                : RefreshIndicator(
                    onRefresh: controller.load,
                    child: ListView(
                      physics: const AlwaysScrollableScrollPhysics(),
                      padding: const EdgeInsets.only(bottom: AppSpace.xl),
                      children: _body(figures),
                    ),
                  ),
          ),
        ],
      ),
    );
  });

  List<Widget> _body(BookFigures figures) {
    final money = BooksController.to.money;
    List<Widget> group(AccountType type, List<ReportRow> rows) => [
      if (rows.any((row) => row.type == type)) ...[
        AppSectionTitle('books.types.${type.name}'.tr),
        for (final row in rows)
          if (row.type == type) _ReportLine(row, money(row.balance)),
      ],
    ];
    final empty = AppMessage(
      icon: LucideIcons.inbox,
      title: 'books.noMovement'.tr,
      text: 'books.noMovementHint'.tr,
    );
    switch (controller.kind) {
      case ReportKind.income:
        return [
          _Totals([
            ('books.income'.tr, money(figures.revenue)),
            ('books.expenses'.tr, money(figures.expenses)),
            (
              figures.surplus < 0 ? 'books.deficit'.tr : 'books.surplus'.tr,
              money(figures.surplus.abs()),
            ),
          ]),
          if (figures.income.isEmpty) empty,
          for (final type in [AccountType.revenue, AccountType.expense])
            ...group(type, figures.income),
        ];
      case ReportKind.position:
        return [
          _Totals([
            ('books.liabilities'.tr, money(figures.liabilities)),
            ('books.equity'.tr, money(figures.equity)),
            ('books.assets'.tr, money(figures.assets)),
          ]),
          for (final type in [AccountType.asset, AccountType.liability, AccountType.equity])
            ...group(type, figures.position),
          // The year's result only moves into an equity account at year-end.
          if (figures.openResult != 0)
            AppListRow(
              title: figures.openResult < 0 ? 'books.deficitSoFar'.tr : 'books.surplusSoFar'.tr,
              trailing: _Amount(money(figures.openResult)),
            ),
        ];
      case ReportKind.trial:
        final rows = figures.trialBalance;
        return [
          _Totals([
            ('books.debit'.tr, money(_sum(rows, (row) => row.debit))),
            ('books.credit'.tr, money(_sum(rows, (row) => row.credit))),
          ]),
          if (rows.isEmpty) empty,
          for (final row in rows)
            _ReportLine(
              row,
              '${'books.debit'.tr} ${money(row.debit)}\n${'books.credit'.tr} ${money(row.credit)}',
            ),
        ];
      case ReportKind.cashFlow:
        return [
          for (final MapEntry(:key, :value) in figures.cashFlow.entries) ...[
            AppSectionTitle('books.cash.$key'.tr),
            _Totals([
              ('books.cash.in'.tr, money(value.inflow)),
              ('books.cash.out'.tr, money(value.outflow)),
              ('books.cash.net'.tr, money(value.net)),
            ]),
          ],
          AppSectionTitle('books.cash.total'.tr),
          _Totals([('books.cash.net'.tr, money(figures.netCash))]),
        ];
      case ReportKind.aging:
        return const [];
    }
  }

  /// In minor units, so a long report never drifts by a cent.
  static num _sum(List<ReportRow> rows, num Function(ReportRow row) amount) =>
      fromMinorUnits(rows.fold(0, (sum, row) => sum + toMinorUnits(amount(row))));
}

/// The headline figures. The last one is the answer the others lead to.
class _Totals extends StatelessWidget {
  const _Totals(this.rows);

  final List<(String, String)> rows;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.fromLTRB(AppSpace.page, AppSpace.xs, AppSpace.page, AppSpace.sm),
    child: AppCard(
      padding: const EdgeInsets.symmetric(horizontal: AppSpace.lg, vertical: AppSpace.xs),
      child: Column(
        children: [
          for (final (index, (label, value)) in rows.indexed)
            AppKeyValue(
              label,
              value,
              strong: index == rows.length - 1,
              last: index == rows.length - 1,
            ),
        ],
      ),
    ),
  );
}

class _ReportLine extends StatelessWidget {
  const _ReportLine(this.row, this.amount);

  final ReportRow row;
  final String amount;

  @override
  Widget build(BuildContext context) {
    final account = BooksController.to.chart.value[row.id];
    return AppListRow(
      title: row.name,
      detail: ltr(row.code),
      trailing: _Amount(amount),
      onTap: account == null ? null : () => Get.toNamed<void>(Routes.ledger, arguments: account),
    );
  }
}

class _Amount extends StatelessWidget {
  const _Amount(this.text);

  final String text;

  @override
  Widget build(BuildContext context) => Text(
    text,
    textAlign: TextAlign.end,
    style: context.textStyle(AppText.body, weight: FontWeight.w600),
  );
}
