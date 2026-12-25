import 'package:get/get.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme/app_tokens.dart';
import '../../core/utils/format.dart';
import '../../core/widgets/app_button.dart';
import '../../core/widgets/app_display.dart';
import 'books_controller.dart';
import 'journal_line_sheet.dart';
import 'voucher_draft.dart';
import 'voucher_models.dart';

/// The debit and credit lines of a journal voucher with a running check that they agree.
class JournalLinesEditor extends StatelessWidget {
  const JournalLinesEditor({
    required this.draft,
    required this.problem,
    required this.onChanged,
    super.key,
  });

  final VoucherDraft draft;
  final String? problem;
  final void Function(VoidCallback change) onChanged;

  Future<void> _edit(int? index) async {
    final edit = await editJournalLine(draft, index == null ? null : draft.lines[index]);
    if (edit == null) return;
    onChanged(() {
      final line = edit.line;
      draft.lines = [
        for (final (i, old) in draft.lines.indexed)
          if (i != index) old else ?line,
        if (index == null) ?line,
      ];
    });
  }

  @override
  Widget build(BuildContext context) {
    final money = BooksController.to.money;
    final gap = draft.difference;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: AppSpace.md,
      children: [
        for (final (index, line) in draft.lines.indexed) _LineCard(line, onTap: () => _edit(index)),
        AppButton(
          label: 'books.addLine'.tr,
          icon: LucideIcons.plus,
          variant: AppButtonVariant.outline,
          onPressed: () => _edit(null),
        ),
        if (draft.lines.isNotEmpty)
          AppCard(
            padding: const EdgeInsets.symmetric(horizontal: AppSpace.lg, vertical: AppSpace.xs),
            child: Column(
              children: [
                AppKeyValue('books.debit'.tr, money(fromMinorUnits(draft.debit))),
                AppKeyValue('books.credit'.tr, money(fromMinorUnits(draft.credit))),
                AppKeyValue(
                  'books.difference'.tr,
                  gap == 0 ? 'books.balanced'.tr : money(fromMinorUnits(gap.abs())),
                  strong: true,
                  last: true,
                ),
              ],
            ),
          ),
        if (problem != null)
          Semantics(
            liveRegion: true,
            child: Text(
              problem!,
              style: context.textStyle(AppText.detail, color: context.colors.destructive),
            ),
          ),
      ],
    );
  }
}

class _LineCard extends StatelessWidget {
  const _LineCard(this.line, {required this.onTap});

  final DraftLine line;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final books = BooksController.to;
    final name = books.accountName(line.accountId);
    final isDebit = line.debit > 0;
    return AppCard(
      onTap: onTap,
      child: Row(
        spacing: AppSpace.md,
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  name.isEmpty ? 'books.unknownAccount'.tr : name,
                  style: context.textStyle(AppText.row, weight: FontWeight.w500),
                ),
                if (line.description.isNotEmpty) Text(line.description, style: context.detailStyle),
              ],
            ),
          ),
          Column(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              Text(
                books.money(fromMinorUnits(isDebit ? line.debit : line.credit)),
                style: context.textStyle(AppText.body, weight: FontWeight.w600),
              ),
              Text(isDebit ? 'books.debit'.tr : 'books.credit'.tr, style: context.detailStyle),
            ],
          ),
        ],
      ),
    );
  }
}
