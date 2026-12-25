import 'package:get/get.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/session/session_controller.dart';
import '../../core/theme/app_tokens.dart';
import '../../core/utils/format.dart';
import '../../core/widgets/app_button.dart';
import '../../core/widgets/app_display.dart';
import '../../core/widgets/app_field.dart';
import '../../core/widgets/app_leave_guard.dart';
import '../../core/widgets/app_overlays.dart';
import '../../core/widgets/app_page.dart';
import '../../core/widgets/app_states.dart';
import 'accounting_level.dart';
import 'journal_lines_editor.dart';
import 'pair_fields.dart';
import 'voucher_controllers.dart';
import 'voucher_draft.dart';
import 'voucher_models.dart';

class VoucherFormView extends GetView<VoucherFormController> {
  const VoucherFormView({super.key});

  @override
  Widget build(BuildContext context) => Obx(() {
    if (controller.books.preferences.value != null) return _VoucherForm(controller);
    final error = controller.error.value;
    return AppPage(
      title: 'books.newVoucher'.tr,
      child: error == null
          ? const Center(child: CircularProgressIndicator())
          : AppErrorState(error, onRetry: controller.load),
    );
  });
}

class _VoucherForm extends StatefulWidget {
  const _VoucherForm(this.controller);

  final VoucherFormController controller;

  @override
  State<_VoucherForm> createState() => _VoucherFormState();
}

class _VoucherFormState extends State<_VoucherForm> {
  VoucherFormController get _controller => widget.controller;
  VoucherKind get _kind => _controller.target.kind;
  Voucher? get _saved => _controller.target.draft;

  late final VoucherDraft _draft = VoucherDraft(
    kind: _kind,
    chart: _controller.books.chart.value,
    currency: _controller.books.currency,
    saved: _saved,
    template: _controller.target.template,
  );
  late final TextEditingController _description = TextEditingController(text: _saved?.description);
  late final TextEditingController _ref = TextEditingController(text: _saved?.ref);
  late DateTime _date = parseDate(_saved?.date ?? '') ?? DateTime.now();

  Map<String, String> _problems = const {};
  Object? _failure;

  /// Which button was pressed, so only that one shows the spinner.
  bool _posting = false;
  bool _touched = false;

  @override
  void dispose() {
    _description.dispose();
    _ref.dispose();
    _draft.dispose();
    super.dispose();
  }

  void _change(VoidCallback change) => setState(() {
    change();
    _touched = true;
    _problems = const {};
  });

  Future<void> _save({required bool post}) async {
    final needsDescription = _controller.books.preferences.value!.needsDescription;
    final problems = {
      ..._draft.problems(post: post),
      if (needsDescription && _description.text.trim().isEmpty) 'description': 'form.required'.tr,
    };
    setState(() {
      _problems = problems;
      _failure = null;
      _posting = post;
    });
    if (problems.isNotEmpty) return;
    final failure = await _controller.save(
      post: post,
      date: isoDay(_date),
      ref: _ref.text.trim(),
      description: _description.text.trim(),
      lines: _draft.toLines(),
      author: SessionController.to.user.value?.name ?? '',
    );
    if (!mounted) return;
    if (failure != null) {
      setState(() => _failure = failure);
      return;
    }
    showToast(post ? 'books.posted'.tr : 'books.draftSaved'.tr);
    Navigator.of(context).pop();
  }

  bool get _edited =>
      _touched ||
      _draft.amount.text.isNotEmpty ||
      _description.text != (_saved?.description ?? '') ||
      _ref.text != (_saved?.ref ?? '');

  String get _title => _saved != null
      ? 'books.editDraft'.tr
      : _controller.target.template?.name ?? 'books.kind.${_kind.name}'.tr;

  @override
  Widget build(BuildContext context) => AppLeaveGuard(
    edited: () => _edited,
    changes: Listenable.merge([_description, _ref, _draft.amount]),
    child: AppPage(title: _title, footer: _buttons(), child: _fields()),
  );

  Widget _fields() => ListView(
    padding: const EdgeInsets.fromLTRB(AppSpace.page, AppSpace.sm, AppSpace.page, AppSpace.xl),
    children: [
      if (_failure != null) ...[
        AppNotice(
          icon: LucideIcons.triangleAlert,
          tone: AppTone.danger,
          title: 'books.notSaved'.tr,
          text: errorText(_failure!),
        ),
        const SizedBox(height: AppSpace.lg),
      ],
      if (_kind == VoucherKind.journal)
        JournalLinesEditor(draft: _draft, problem: _problems['lines'], onChanged: _change)
      else
        PairFields(draft: _draft, problems: _problems, onChanged: _change),
      const SizedBox(height: AppSpace.lg),
      AppPickerField(
        label: 'books.date'.tr,
        value: formatDay(_date),
        icon: LucideIcons.calendar,
        onTap: () async {
          final picked = await pickDay(initial: _date);
          if (picked != null) _change(() => _date = picked);
        },
      ),
      const SizedBox(height: AppSpace.lg),
      AppTextField(
        label: 'books.description'.tr,
        controller: _description,
        hint: 'books.descriptionHint'.tr,
        maxLines: 2,
        maxLength: 500,
        error: _problems['description'],
      ),
      const SizedBox(height: AppSpace.lg),
      AppTextField(
        label: 'books.reference'.tr,
        controller: _ref,
        help: 'books.referenceHelp'.tr,
        maxLength: 100,
        forceLtr: true,
      ),
    ],
  );

  Widget _buttons() => Obx(() {
    final saving = _controller.saving.value;
    final posts = _controller.books.access.postsVouchers;
    final draft = AppButton(
      label: 'books.saveDraft'.tr,
      variant: posts ? AppButtonVariant.outline : AppButtonVariant.primary,
      busy: saving && !_posting,
      onPressed: saving ? null : () => _save(post: false),
    );
    if (!posts) return draft;
    return Row(
      spacing: AppSpace.md,
      children: [
        Expanded(child: draft),
        Expanded(
          child: AppButton(
            label: 'books.post'.tr,
            busy: saving && _posting,
            onPressed: saving ? null : () => _save(post: true),
          ),
        ),
      ],
    );
  });
}
