import 'package:get/get.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/routes.dart';
import '../../core/theme/app_tokens.dart';
import '../../core/utils/format.dart';
import '../../core/utils/labels.dart';
import '../../core/widgets/app_button.dart';
import '../../core/widgets/app_display.dart';
import '../../core/widgets/app_list.dart';
import '../../core/widgets/app_overlays.dart';
import '../../core/widgets/app_page.dart';
import '../../core/widgets/app_states.dart';
import 'books_controller.dart';
import 'overview_view.dart';
import 'reverse_sheet.dart';
import 'voucher_controllers.dart';
import 'voucher_models.dart';

class VoucherView extends GetView<VoucherController> {
  const VoucherView({required this.id, super.key});

  final String id;

  /// Opening a reversal shows a second voucher over the first, so each has its own.
  @override
  String get tag => id;

  Future<void> _post() async {
    final sure = await confirmAction(
      title: 'books.postTitle'.tr,
      text: 'books.postText'.tr,
      action: 'books.post'.tr,
    );
    if (!sure) return;
    final failure = await controller.post();
    showToast(failure == null ? 'books.posted'.tr : errorText(failure));
  }

  Future<void> _delete(BuildContext context) async {
    final navigator = Navigator.of(context);
    final sure = await confirmAction(
      title: 'books.deleteTitle'.tr,
      text: 'books.deleteText'.tr,
      action: 'books.delete'.tr,
      destructive: true,
    );
    if (!sure) return;
    final failure = await controller.delete();
    showToast(failure == null ? 'books.deleted'.tr : errorText(failure));
    if (failure == null) navigator.pop();
  }

  Future<void> _reverse() async {
    final request = await askReversal(controller.voucher.value!);
    if (request == null) return;
    final failure = await controller.reverse(request.date, request.reason);
    showToast(failure == null ? 'books.reversed'.tr : errorText(failure));
  }

  Future<void> _edit() async {
    await openVoucherForm(VoucherKind.journal, draft: controller.voucher.value);
    await controller.load();
  }

  @override
  Widget build(BuildContext context) => Obx(() {
    final voucher = controller.voucher.value;
    final error = controller.error.value;
    if (voucher == null || !controller.loaded.value) {
      return AppPage(
        title: 'books.voucher'.tr,
        child: error == null
            ? const AppLoadingRows()
            : AppErrorState(error, onRetry: controller.load),
      );
    }
    return AppPage(
      title: voucher.ref.isEmpty ? 'books.voucher'.tr : ltr(voucher.ref),
      actions: [
        if (controller.canEdit)
          AppIconButton(icon: LucideIcons.pencil, label: 'action.edit'.tr, onPressed: _edit),
        if (controller.canDelete)
          AppIconButton(
            icon: LucideIcons.trash2,
            label: 'books.delete'.tr,
            onPressed: controller.busy.value ? null : () => _delete(context),
          ),
      ],
      footer: _action(),
      child: RefreshIndicator(onRefresh: controller.load, child: _VoucherBody(controller, voucher)),
    );
  });

  Widget? _action() {
    if (controller.canPost) {
      return AppButton(label: 'books.post'.tr, busy: controller.busy.value, onPressed: _post);
    }
    if (controller.canReverse) {
      return AppButton(
        label: 'books.reverse'.tr,
        variant: AppButtonVariant.outline,
        busy: controller.busy.value,
        onPressed: _reverse,
      );
    }
    return null;
  }
}

class _VoucherBody extends StatelessWidget {
  const _VoucherBody(this.controller, this.voucher);

  final VoucherController controller;
  final Voucher voucher;

  /// Says why a draft has no Post button when the reason is not obvious.
  String? get _hint {
    if (!voucher.isDraft) return null;
    if (!voucher.isBalanced) return 'books.unbalancedHint'.tr;
    return controller.canPost ? null : 'books.draftsForOthers'.tr;
  }

  @override
  Widget build(BuildContext context) {
    final books = BooksController.to;
    final hint = _hint;
    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.only(bottom: AppSpace.xl),
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(AppSpace.page, AppSpace.sm, AppSpace.page, 0),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(
                      books.money(voucher.total),
                      style: context.textStyle(28, weight: FontWeight.w600),
                    ),
                  ),
                  AppBadge(statusLabel(voucher.stateLabel), tone: statusTone(voucher.stateLabel)),
                ],
              ),
              if (hint != null) ...[
                const SizedBox(height: AppSpace.md),
                AppNotice(icon: LucideIcons.info, tone: AppTone.info, title: hint),
              ],
              const SizedBox(height: AppSpace.sm),
              ...keyValueRows([
                ('books.description'.tr, voucher.description),
                ('books.date'.tr, formatDayText(voucher.date)),
                ('books.enteredBy'.tr, voucher.createdBy),
              ]),
            ],
          ),
        ),
        AppSectionTitle('books.lines'.tr),
        for (final line in voucher.lines) _LineRow(line),
        if (voucher.isReversed)
          AppMenuRow(
            LucideIcons.undo2,
            'books.openReversal'.tr,
            () => Get.toNamed<void>(
              Routes.voucher,
              arguments: voucher.reversalId,
              preventDuplicates: false,
            ),
          ),
      ],
    );
  }
}

class _LineRow extends StatelessWidget {
  const _LineRow(this.line);

  final VoucherLine line;

  @override
  Widget build(BuildContext context) {
    final books = BooksController.to;
    final account = books.chart.value[line.accountId];
    final isDebit = line.debit > 0;
    return AppListRow(
      title: account?.name ?? 'books.unknownAccount'.tr,
      detail: [
        if (account != null && account.code.isNotEmpty) ltr(account.code),
        if (line.description.isNotEmpty) line.description,
      ].join(' · '),
      trailing: Column(
        crossAxisAlignment: CrossAxisAlignment.end,
        children: [
          Text(
            books.money(isDebit ? line.debit : line.credit),
            style: context.textStyle(AppText.body, weight: FontWeight.w600),
          ),
          Text(isDebit ? 'books.debit'.tr : 'books.credit'.tr, style: context.detailStyle),
        ],
      ),
    );
  }
}
