import 'package:get/get.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme/app_tokens.dart';
import '../../core/utils/format.dart';
import '../../core/widgets/app_button.dart';
import '../../core/widgets/app_field.dart';
import '../../core/widgets/app_overlays.dart';
import 'voucher_models.dart';

typedef Reversal = ({DateTime date, String reason});

/// Asks when and why; null when the person changes their mind.
Future<Reversal?> askReversal(Voucher voucher) => showAppSheet<Reversal>(
  title: 'books.reverseTitle'.tr,
  builder: (context) => _ReverseForm(voucher),
);

class _ReverseForm extends StatefulWidget {
  const _ReverseForm(this.voucher);

  final Voucher voucher;

  @override
  State<_ReverseForm> createState() => _ReverseFormState();
}

class _ReverseFormState extends State<_ReverseForm> {
  final TextEditingController _reason = TextEditingController();
  late final DateTime _first = parseDate(widget.voucher.date) ?? DateTime(2000);
  late DateTime _date = _first.isAfter(DateTime.now()) ? _first : DateTime.now();
  bool _missing = false;

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  void _send() {
    final reason = _reason.text.trim();
    if (reason.isEmpty) {
      setState(() => _missing = true);
      return;
    }
    Navigator.of(context).pop((date: _date, reason: reason));
  }

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(horizontal: AppSpace.page),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: AppSpace.lg,
      children: [
        Text('books.reverseText'.tr, style: context.textStyle(AppText.row)),
        AppPickerField(
          label: 'books.date'.tr,
          value: formatDay(_date),
          icon: LucideIcons.calendar,
          onTap: () async {
            final picked = await pickDay(initial: _date, first: _first);
            if (picked != null) setState(() => _date = picked);
          },
        ),
        AppTextField(
          label: 'books.reason'.tr,
          controller: _reason,
          maxLines: 2,
          maxLength: 500,
          error: _missing ? 'form.required'.tr : null,
        ),
        AppButton(
          label: 'books.reverse'.tr,
          variant: AppButtonVariant.destructive,
          onPressed: _send,
        ),
      ],
    ),
  );
}
