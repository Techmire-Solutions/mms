import 'package:get/get.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/routes.dart';
import '../../core/theme/app_tokens.dart';
import '../../core/utils/format.dart';
import '../../core/utils/labels.dart';
import '../../core/widgets/app_button.dart';
import '../../core/widgets/app_display.dart';
import '../../core/widgets/app_page.dart';
import 'fee_controllers.dart';
import 'fee_models.dart';

class InvoiceView extends GetView<InvoiceController> {
  const InvoiceView({super.key});

  @override
  Widget build(BuildContext context) => Obx(() {
    final invoice = controller.invoice.value;
    return AppPage(
      title: invoice.number.isEmpty ? 'fees.invoice'.tr : ltr(invoice.number),
      footer: controller.canCollect
          ? AppButton(
              label: 'fees.collect'.tr,
              onPressed: () async {
                final paid = await Get.toNamed<bool>(Routes.payment, arguments: invoice);
                if (paid ?? false) await controller.reload();
              },
            )
          : null,
      child: RefreshIndicator(
        onRefresh: controller.reload,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(
            AppSpace.page,
            AppSpace.sm,
            AppSpace.page,
            AppSpace.xl,
          ),
          children: [
            Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('fees.balanceDue'.tr, style: context.detailStyle),
                      Text(
                        invoice.balanceText,
                        style: context.textStyle(28, weight: FontWeight.w600),
                      ),
                    ],
                  ),
                ),
                AppBadge(statusLabel(invoice.status), tone: statusTone(invoice.status)),
              ],
            ),
            const SizedBox(height: AppSpace.md),
            ...keyValueRows([
              ('fees.student'.tr, invoice.studentName),
              ('fees.class'.tr, invoice.className),
              ('fees.month'.tr, _month(invoice.period)),
              ('fees.dueDate'.tr, formatDayText(invoice.dueDate)),
            ]),
            const SizedBox(height: AppSpace.lg),
            _Breakdown(invoice),
          ],
        ),
      ),
    );
  });

  String _month(String period) =>
      period.isEmpty ? '' : formatDayText('$period-01', pattern: 'MMMM y');
}

class _Breakdown extends StatelessWidget {
  const _Breakdown(this.invoice);

  final Invoice invoice;

  @override
  Widget build(BuildContext context) {
    final rows = [
      ('fees.fee'.tr, invoice.money(invoice.baseFee)),
      if (invoice.discount > 0) ('fees.discount'.tr, invoice.money(-invoice.discount)),
      if (invoice.lateFee > 0) ('fees.lateFee'.tr, invoice.money(invoice.lateFee)),
      if (invoice.credited > 0) ('fees.credited'.tr, invoice.money(-invoice.credited)),
      ('fees.paidSoFar'.tr, invoice.money(invoice.paid)),
    ];
    return AppCard(
      padding: const EdgeInsets.symmetric(horizontal: AppSpace.lg, vertical: AppSpace.xs),
      child: Column(
        children: [
          for (final (label, value) in rows) AppKeyValue(label, value),
          AppKeyValue('fees.balanceDue'.tr, invoice.balanceText, strong: true, last: true),
        ],
      ),
    );
  }
}
