import 'package:get/get.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme/app_tokens.dart';
import '../../core/widgets/app_button.dart';
import '../../core/widgets/app_field.dart';
import '../../core/widgets/app_overlays.dart';

/// The server records a reason of 3 to 500 characters with every late change.
Future<String?> askReason({required String title, required String text}) => showAppSheet<String>(
  title: title,
  builder: (_) => _ReasonForm(text: text),
);

class _ReasonForm extends StatefulWidget {
  const _ReasonForm({required this.text});

  final String text;

  @override
  State<_ReasonForm> createState() => _ReasonFormState();
}

class _ReasonFormState extends State<_ReasonForm> {
  final TextEditingController _reason = TextEditingController();
  bool _tooShort = false;

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  void _submit() {
    final value = _reason.text.trim();
    if (value.length < 3) {
      setState(() => _tooShort = true);
      return;
    }
    Navigator.of(context).pop(value);
  }

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(horizontal: AppSpace.page),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: AppSpace.lg,
      children: [
        Text(widget.text, style: context.textStyle(AppText.row)),
        AppTextField(
          label: 'attendance.reason'.tr,
          controller: _reason,
          autofocus: true,
          maxLines: 3,
          maxLength: 500,
          error: _tooShort ? 'attendance.reasonShort'.tr : null,
        ),
        AppButton(label: 'action.save'.tr, onPressed: _submit),
      ],
    ),
  );
}
