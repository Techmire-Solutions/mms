import 'package:get/get.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme/app_tokens.dart';
import '../../core/utils/format.dart';
import '../../core/widgets/app_button.dart';
import '../../core/widgets/app_choices.dart';
import '../../core/widgets/app_field.dart';
import '../../core/widgets/app_overlays.dart';
import 'account_picker.dart';
import 'voucher_controllers.dart';
import 'voucher_draft.dart';
import 'voucher_models.dart';

/// The line as it now is, or null in [line] when it was removed.
typedef LineEdit = ({DraftLine? line});

/// Null when the person closed the sheet without deciding.
Future<LineEdit?> editJournalLine(VoucherDraft draft, DraftLine? line) => showAppSheet<LineEdit>(
  title: line == null ? 'books.addLine'.tr : 'books.editLine'.tr,
  builder: (context) => _LineForm(draft, line),
);

class _LineForm extends StatefulWidget {
  const _LineForm(this.draft, this.line);

  final VoucherDraft draft;
  final DraftLine? line;

  @override
  State<_LineForm> createState() => _LineFormState();
}

class _LineFormState extends State<_LineForm> {
  late String _account = widget.line?.accountId ?? '';

  /// A new line starts on the side, and with the amount, that would balance the voucher.
  late bool _isDebit = widget.line == null
      ? widget.draft.difference <= 0
      : widget.line!.debit > 0 || widget.line!.credit == 0;
  late final TextEditingController _amount = TextEditingController(text: _startAmount);
  late final TextEditingController _note = TextEditingController(text: widget.line?.description);
  bool _checked = false;

  String get _startAmount {
    final line = widget.line;
    final minor = line == null ? widget.draft.difference.abs() : line.debit + line.credit;
    return minor == 0 ? '' : '${fromMinorUnits(minor)}';
  }

  @override
  void dispose() {
    _amount.dispose();
    _note.dispose();
    super.dispose();
  }

  void _done() {
    final amount = parseMinorUnits(_amount.text);
    setState(() => _checked = true);
    if (amount == null || _account.isEmpty) return;
    Navigator.of(context).pop((
      line: DraftLine(
        id: widget.line?.id ?? newUuid(),
        accountId: _account,
        debit: _isDebit ? amount : 0,
        credit: _isDebit ? 0 : amount,
        description: _note.text.trim(),
      ),
    ));
  }

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(horizontal: AppSpace.page),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: AppSpace.lg,
      children: [
        AccountField(
          label: 'books.account'.tr,
          accountId: _account,
          accounts: widget.draft.accounts,
          error: _checked && _account.isEmpty ? 'books.chooseAccount'.tr : null,
          onPicked: (id) => setState(() => _account = id),
        ),
        AppChoiceGrid<bool>(
          columns: 2,
          choices: [
            (value: true, label: 'books.debit'.tr),
            (value: false, label: 'books.credit'.tr),
          ],
          selected: _isDebit,
          onSelected: (value) => setState(() => _isDebit = value),
        ),
        AppTextField(
          label: 'fees.amount'.tr,
          controller: _amount,
          forceLtr: true,
          keyboardType: const TextInputType.numberWithOptions(decimal: true),
          error: _checked && parseMinorUnits(_amount.text) == null ? 'fees.amountInvalid'.tr : null,
        ),
        AppTextField(label: 'form.noteOptional'.tr, controller: _note, maxLength: 500),
        AppButton(label: 'action.done'.tr, onPressed: _done),
        if (widget.line != null)
          AppButton(
            label: 'books.removeLine'.tr,
            variant: AppButtonVariant.ghost,
            onPressed: () => Navigator.of(context).pop((line: null)),
          ),
      ],
    ),
  );
}
