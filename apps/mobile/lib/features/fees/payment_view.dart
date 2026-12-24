import 'package:get/get.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme/app_tokens.dart';
import '../../core/utils/format.dart';
import '../../core/widgets/app_button.dart';
import '../../core/widgets/app_choices.dart';
import '../../core/widgets/app_field.dart';
import '../../core/widgets/app_leave_guard.dart';
import '../../core/widgets/app_overlays.dart';
import '../../core/widgets/app_page.dart';
import '../../core/widgets/app_states.dart';
import '../../core/widgets/app_display.dart';
import 'fee_controllers.dart';
import 'fee_models.dart';

class PaymentView extends GetView<PaymentController> {
  const PaymentView({super.key});

  @override
  Widget build(BuildContext context) => Obx(() {
    final preferences = controller.preferences.value;
    if (preferences != null) return _PaymentForm(controller, preferences);
    final error = controller.error.value;
    return AppPage(
      title: 'fees.collect'.tr,
      child: error == null
          ? const Center(child: CircularProgressIndicator())
          : AppErrorState(error, onRetry: controller.load),
    );
  });
}

class _PaymentForm extends StatefulWidget {
  const _PaymentForm(this.controller, this.preferences);

  final PaymentController controller;
  final FinancePreferences preferences;

  @override
  State<_PaymentForm> createState() => _PaymentFormState();
}

class _PaymentFormState extends State<_PaymentForm> {
  Invoice get _invoice => widget.controller.invoice;

  late final TextEditingController _amount = TextEditingController(
    text: '${fromMinorUnits(_invoice.balanceMinor)}',
  );
  final TextEditingController _note = TextEditingController();
  late String _method = widget.preferences.methods.first;
  DateTime _date = DateTime.now();
  String? _amountError;
  Object? _failure;

  @override
  void dispose() {
    _amount.dispose();
    _note.dispose();
    super.dispose();
  }

  String? _checkAmount(int? minor) {
    if (minor == null) return 'fees.amountInvalid'.tr;
    final balance = _invoice.balanceMinor;
    if (minor > balance) {
      return 'fees.amountTooHigh'.trParams({'amount': _invoice.balanceText});
    }
    if (minor < balance && !widget.preferences.allowPartial) {
      return 'fees.noPartial'.tr;
    }
    return null;
  }

  Future<void> _save() async {
    final minor = parseMinorUnits(_amount.text);
    final problem = _checkAmount(minor);
    setState(() {
      _amountError = problem;
      _failure = null;
    });
    if (problem != null || minor == null) return;
    final failure = await widget.controller.save(
      amountMinor: minor,
      date: _date,
      method: _method,
      note: _note.text.trim(),
    );
    if (failure == null) {
      showToast('fees.recorded'.trParams({'amount': _invoice.money(fromMinorUnits(minor))}));
      Get.back<bool>(result: true);
    } else if (mounted) {
      setState(() => _failure = failure);
    }
  }

  bool get _edited =>
      _note.text.isNotEmpty || _amount.text != '${fromMinorUnits(_invoice.balanceMinor)}';

  @override
  Widget build(BuildContext context) => AppLeaveGuard(
    edited: () => _edited,
    changes: Listenable.merge([_note, _amount]),
    child: _page(context),
  );

  Widget _page(BuildContext context) => AppPage(
    title: 'fees.collect'.tr,
    subtitle: _invoice.studentName,
    footer: Obx(
      () => AppButton(
        label: 'fees.recordPayment'.tr,
        busy: widget.controller.saving.value,
        onPressed: _save,
      ),
    ),
    child: ListView(
      padding: const EdgeInsets.fromLTRB(AppSpace.page, AppSpace.sm, AppSpace.page, AppSpace.xl),
      children: [
        if (_failure != null) ...[
          AppNotice(
            icon: LucideIcons.triangleAlert,
            tone: AppTone.danger,
            title: 'fees.notRecorded'.tr,
            text: errorText(_failure!),
          ),
          const SizedBox(height: AppSpace.lg),
        ],
        AppTextField(
          label: _invoice.currency.isEmpty
              ? 'fees.amount'.tr
              : '${'fees.amount'.tr} (${ltr(_invoice.currency)})',
          controller: _amount,
          forceLtr: true,
          keyboardType: const TextInputType.numberWithOptions(decimal: true),
          help: 'fees.balanceHelp'.trParams({'amount': _invoice.balanceText}),
          error: _amountError,
        ),
        const SizedBox(height: AppSpace.lg),
        AppFieldFrame(
          label: 'fees.paidBy'.tr,
          child: AppChoiceGrid<String>(
            columns: 2,
            choices: [
              for (final m in widget.preferences.methods) (value: m, label: _methodLabel(m)),
            ],
            selected: _method,
            onSelected: (m) => setState(() => _method = m),
          ),
        ),
        const SizedBox(height: AppSpace.lg),
        AppPickerField(
          label: 'fees.date'.tr,
          value: formatDay(_date),
          icon: LucideIcons.calendar,
          onTap: () async {
            final picked = await pickDay(initial: _date, last: DateTime.now());
            if (picked != null) setState(() => _date = picked);
          },
        ),
        const SizedBox(height: AppSpace.lg),
        AppTextField(label: 'form.noteOptional'.tr, controller: _note, maxLines: 2, maxLength: 500),
      ],
    ),
  );

  String _methodLabel(String method) {
    final key = 'fees.method.${method.toLowerCase().replaceAll(' ', '_')}';
    final text = key.tr;
    return text == key ? method : text;
  }
}
