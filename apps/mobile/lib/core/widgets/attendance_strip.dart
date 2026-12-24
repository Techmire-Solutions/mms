import 'package:get/get.dart';
import 'package:material_ui/material_ui.dart';

import '../theme/app_tokens.dart';
import '../utils/format.dart';
import 'app_display.dart';

typedef StripPart = ({int count, String label, AppTone tone});

/// The app's signature: one bar that splits a class into present, late and absent. It
/// reads the same on Home, in class lists and while marking.
class AttendanceStrip extends StatelessWidget {
  const AttendanceStrip({required this.parts, this.height = 10, super.key});

  final List<StripPart> parts;
  final double height;

  @override
  Widget build(BuildContext context) {
    final shown = parts.where((p) => p.count > 0).toList();
    return Semantics(
      label: shown.map((p) => '${p.count} ${p.label}').join(', '),
      child: SizedBox(
        height: height,
        child: Row(
          spacing: 2,
          children: [
            if (shown.isEmpty) Expanded(child: _bar(context.colors.border)),
            for (final part in shown)
              Expanded(flex: part.count, child: _bar(_color(context, part.tone))),
          ],
        ),
      ),
    );
  }

  Widget _bar(Color color) => DecoratedBox(
    decoration: BoxDecoration(color: color, borderRadius: BorderRadius.circular(AppRadius.sm)),
    child: const SizedBox.expand(),
  );
}

Color _color(BuildContext context, AppTone tone) =>
    tone == AppTone.neutral ? context.colors.border : tone.of(context);

/// Counts under the strip. The label carries the meaning, the swatch only links to the bar.
class AttendanceLegend extends StatelessWidget {
  const AttendanceLegend({required this.parts, super.key});

  final List<StripPart> parts;

  @override
  Widget build(BuildContext context) => Row(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      for (final part in parts)
        Expanded(
          child: MergeSemantics(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  formatCount(part.count),
                  style: context
                      .textStyle(20, weight: FontWeight.w600)
                      .copyWith(fontFeatures: const [FontFeature.tabularFigures()]),
                ),
                Row(
                  spacing: 5,
                  children: [
                    Container(
                      width: 8,
                      height: 8,
                      decoration: BoxDecoration(
                        color: _color(context, part.tone),
                        borderRadius: BorderRadius.circular(2),
                      ),
                    ),
                    Flexible(
                      child: FittedBox(
                        fit: BoxFit.scaleDown,
                        child: Text(part.label, maxLines: 1, style: context.detailStyle),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
    ],
  );
}

List<StripPart> attendanceParts({
  required int present,
  required int late,
  required int absent,
  int excused = 0,
  int unmarked = 0,
}) => [
  (count: present, label: 'attendance.present'.tr, tone: AppTone.success),
  (count: late, label: 'attendance.late'.tr, tone: AppTone.warning),
  (count: absent, label: 'attendance.absent'.tr, tone: AppTone.danger),
  if (excused > 0) (count: excused, label: 'attendance.excused'.tr, tone: AppTone.info),
  if (unmarked > 0) (count: unmarked, label: 'attendance.unmarked'.tr, tone: AppTone.neutral),
];
