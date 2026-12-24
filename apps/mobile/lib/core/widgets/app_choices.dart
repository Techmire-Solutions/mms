import 'package:material_ui/material_ui.dart';

import '../theme/app_tokens.dart';

typedef Choice<T> = ({T value, String label});

/// Scrolling filter pills above a list.
class AppFilterChips<T> extends StatelessWidget {
  const AppFilterChips({
    required this.choices,
    required this.selected,
    required this.onSelected,
    super.key,
  });

  final List<Choice<T>> choices;
  final T selected;
  final ValueChanged<T> onSelected;

  @override
  Widget build(BuildContext context) => SingleChildScrollView(
    scrollDirection: Axis.horizontal,
    padding: const EdgeInsetsDirectional.fromSTEB(AppSpace.page, 0, AppSpace.page, AppSpace.md),
    child: Row(
      spacing: AppSpace.sm,
      children: [
        for (final choice in choices)
          _ChoiceBox(
            label: choice.label,
            selected: choice.value == selected,
            solid: true,
            radius: AppRadius.full,
            onTap: () => onSelected(choice.value),
          ),
      ],
    ),
  );
}

/// A short set of options in a form, laid out in equal columns.
class AppChoiceGrid<T> extends StatelessWidget {
  const AppChoiceGrid({
    required this.choices,
    required this.selected,
    required this.onSelected,
    this.columns = 3,
    super.key,
  });

  final List<Choice<T>> choices;
  final T selected;
  final ValueChanged<T> onSelected;
  final int columns;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, constraints) {
      final width = (constraints.maxWidth - AppSpace.sm * (columns - 1)) / columns;
      return Wrap(
        spacing: AppSpace.sm,
        runSpacing: AppSpace.sm,
        children: [
          for (final choice in choices)
            SizedBox(
              width: width.floorToDouble(),
              child: _ChoiceBox(
                label: choice.label,
                selected: choice.value == selected,
                solid: false,
                radius: AppRadius.md,
                onTap: () => onSelected(choice.value),
              ),
            ),
        ],
      );
    },
  );
}

class _ChoiceBox extends StatelessWidget {
  const _ChoiceBox({
    required this.label,
    required this.selected,
    required this.solid,
    required this.radius,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final bool solid;
  final double radius;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final fill = solid && selected;
    return Semantics(
      button: true,
      selected: selected,
      child: Material(
        color: fill
            ? colors.primary
            : selected
            ? colors.primary.withValues(alpha: 0.1)
            : colors.card,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(radius),
          side: BorderSide(
            color: selected ? colors.primary : colors.border,
            width: selected && !solid ? 2 : 1,
          ),
        ),
        child: InkWell(
          onTap: onTap,
          customBorder: RoundedRectangleBorder(borderRadius: BorderRadius.circular(radius)),
          child: Container(
            constraints: BoxConstraints(minHeight: solid ? AppSize.touch : AppSize.control),
            padding: EdgeInsets.symmetric(horizontal: solid ? AppSpace.lg : AppSpace.xs),
            alignment: solid ? null : Alignment.center,
            child: Center(
              widthFactor: 1,
              heightFactor: 1,
              child: FittedBox(
                fit: BoxFit.scaleDown,
                child: Text(
                  label,
                  maxLines: 1,
                  style: context.textStyle(
                    AppText.body,
                    weight: FontWeight.w500,
                    color: fill ? colors.primaryForeground : colors.foreground,
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Two to four sibling views behind one tab, e.g. Students / Contacts / Staff.
class AppSegments<T> extends StatelessWidget {
  const AppSegments({
    required this.choices,
    required this.selected,
    required this.onSelected,
    super.key,
  });

  final List<Choice<T>> choices;
  final T selected;
  final ValueChanged<T> onSelected;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    return Container(
      margin: const EdgeInsetsDirectional.fromSTEB(AppSpace.page, 0, AppSpace.page, AppSpace.md),
      padding: const EdgeInsets.all(AppRadius.sm),
      decoration: BoxDecoration(
        color: colors.muted,
        borderRadius: BorderRadius.circular(AppRadius.md),
      ),
      child: Row(
        children: [
          for (final choice in choices)
            Expanded(
              child: Semantics(
                button: true,
                selected: choice.value == selected,
                child: Material(
                  color: choice.value == selected ? colors.card : Colors.transparent,
                  borderRadius: BorderRadius.circular(AppSpace.sm),
                  child: InkWell(
                    borderRadius: BorderRadius.circular(AppSpace.sm),
                    onTap: () => onSelected(choice.value),
                    child: SizedBox(
                      height: AppSize.touch,
                      child: Center(
                        child: FittedBox(
                          fit: BoxFit.scaleDown,
                          child: Text(
                            choice.label,
                            maxLines: 1,
                            style: context.textStyle(
                              AppText.body,
                              weight: FontWeight.w600,
                              color: choice.value == selected
                                  ? colors.foreground
                                  : colors.mutedForeground,
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}
