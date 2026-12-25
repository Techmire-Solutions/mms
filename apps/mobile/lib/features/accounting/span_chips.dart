import 'package:get/get.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme/app_tokens.dart';
import '../../core/utils/format.dart';
import '../../core/widgets/app_choices.dart';
import 'accounting_repository.dart';
import 'report_controllers.dart';

/// Date filters for a report or ledger, with the dates they mean written under them.
class SpanChips extends StatelessWidget {
  const SpanChips({
    required this.selected,
    required this.span,
    required this.onSelected,
    this.oneDay = false,
    this.withAll = false,
    super.key,
  });

  /// Null means every date, offered when [withAll].
  final SpanChoice? selected;
  final DateSpan? span;
  final ValueChanged<SpanChoice?> onSelected;
  final bool oneDay;
  final bool withAll;

  String get _text {
    final dates = span;
    if (dates == null) return '';
    if (oneDay) return 'books.asOf'.trParams({'date': formatDay(dates.to)});
    return 'books.between'.trParams({'from': formatDay(dates.from), 'to': formatDay(dates.to)});
  }

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      AppFilterChips<SpanChoice?>(
        choices: [
          if (withAll) (value: null, label: 'books.span.all'.tr),
          for (final choice in SpanChoice.values)
            if (!oneDay || choice != SpanChoice.year)
              (value: choice, label: 'books.${oneDay ? 'day' : 'span'}.${choice.name}'.tr),
        ],
        selected: selected,
        onSelected: onSelected,
      ),
      if (_text.isNotEmpty)
        Padding(
          padding: const EdgeInsets.fromLTRB(AppSpace.page, 0, AppSpace.page, AppSpace.sm),
          child: Text(_text, style: context.detailStyle),
        ),
    ],
  );
}
