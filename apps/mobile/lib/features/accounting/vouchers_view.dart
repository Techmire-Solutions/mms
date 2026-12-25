import 'package:get/get.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/routes.dart';
import '../../core/paging/paged_list.dart';
import '../../core/session/session_controller.dart';
import '../../core/theme/app_tokens.dart';
import '../../core/utils/format.dart';
import '../../core/utils/labels.dart';
import '../../core/widgets/app_button.dart';
import '../../core/widgets/app_choices.dart';
import '../../core/widgets/app_display.dart';
import '../../core/widgets/app_field.dart';
import '../../core/widgets/app_list.dart';
import '../../core/widgets/app_overlays.dart';
import '../../core/widgets/app_page.dart';
import 'account_models.dart';
import 'accounting_level.dart';
import 'books_controller.dart';
import 'overview_view.dart';
import 'voucher_controllers.dart';
import 'voucher_models.dart';

class VouchersView extends GetView<VouchersController> {
  const VouchersView({super.key});

  Future<void> _add() async {
    final templates = BooksController.to.preferences.value?.templates ?? const [];
    final picked = await showAppPicker<(VoucherKind, JournalTemplate?)>(
      title: 'books.newVoucher'.tr,
      choices: [
        for (final kind in VoucherKind.values)
          if (kind != VoucherKind.template)
            (value: (kind, null), label: 'books.kind.${kind.name}'.tr),
        for (final template in templates)
          (value: (VoucherKind.template, template), label: template.name),
      ],
    );
    if (picked != null) await openVoucherForm(picked.$1, template: picked.$2);
  }

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      Obx(
        () => AppHeader(
          root: true,
          title: 'books.vouchers'.tr,
          actions: [
            if (SessionController.to.access.value.draftsVouchers)
              AppIconButton(
                icon: LucideIcons.plus,
                label: 'books.newVoucher'.tr,
                outlined: true,
                onPressed: _add,
              ),
          ],
        ),
      ),
      AppSearchField(hint: 'books.searchVouchers'.tr, onChanged: controller.searchFor),
      Obx(
        () => AppFilterChips<VoucherFilter>(
          choices: [
            for (final f in VoucherFilter.values)
              (value: f, label: f.status == null ? 'filter.all'.tr : 'books.filter.${f.name}'.tr),
          ],
          selected: controller.filter.value,
          onSelected: controller.applyFilter,
        ),
      ),
      Expanded(
        child: PagedList<Voucher>(
          controller: controller,
          emptyTitle: 'books.noVouchers'.tr,
          itemBuilder: (context, voucher) => _VoucherRow(voucher),
        ),
      ),
    ],
  );
}

class _VoucherRow extends StatelessWidget {
  const _VoucherRow(this.voucher);

  final Voucher voucher;

  @override
  Widget build(BuildContext context) => AppListRow(
    title: voucher.description.isEmpty ? 'books.noDescription'.tr : voucher.description,
    detail: [formatDayText(voucher.date), if (voucher.ref.isNotEmpty) ltr(voucher.ref)].join(' · '),
    trailing: Column(
      crossAxisAlignment: CrossAxisAlignment.end,
      spacing: AppSpace.xs,
      children: [
        Text(
          BooksController.to.money(voucher.total),
          style: context.textStyle(AppText.body, weight: FontWeight.w600),
        ),
        AppBadge(statusLabel(voucher.stateLabel), tone: statusTone(voucher.stateLabel)),
      ],
    ),
    onTap: () => Get.toNamed<void>(Routes.voucher, arguments: voucher.id),
  );
}
