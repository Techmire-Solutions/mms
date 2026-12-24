import 'package:get/get.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme/app_tokens.dart';
import '../../core/utils/format.dart';
import '../../core/widgets/app_button.dart';
import '../../core/widgets/app_choices.dart';
import '../../core/widgets/app_display.dart';
import '../../core/widgets/app_field.dart';
import 'attendance_models.dart';
import 'roster_controller.dart';

/// One student: the three everyday marks as buttons, everything else behind "more".
class RosterRow extends StatelessWidget {
  const RosterRow({
    required this.entry,
    required this.enabled,
    required this.onStatus,
    required this.onMore,
    super.key,
  });

  final RosterEntry entry;
  final bool enabled;
  final void Function(String studentId, AttendanceStatus status) onStatus;
  final ValueChanged<RosterEntry> onMore;

  static const _quick = [AttendanceStatus.present, AttendanceStatus.absent, AttendanceStatus.late];

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final other = !_quick.contains(entry.status);
    final detail = [
      if (entry.status == AttendanceStatus.late && entry.timeIn.isNotEmpty)
        'attendance.arrivedAt'.trParams({'time': ltr(entry.timeIn)}),
      if (entry.note.isNotEmpty) entry.note,
    ].join(' · ');
    return Container(
      padding: const EdgeInsetsDirectional.fromSTEB(AppSpace.page, 9, AppSpace.xs, 9),
      decoration: BoxDecoration(
        border: Border(bottom: BorderSide(color: colors.border)),
      ),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  entry.name,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: context.textStyle(AppText.row, weight: FontWeight.w500),
                ),
                if (other)
                  AppBadge(entry.status.labelKey.tr, tone: entry.status.tone)
                else
                  Text(
                    detail.isEmpty ? ltr(entry.rollNo) : detail,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: context.detailStyle,
                  ),
                if (entry.problem != null)
                  Text(
                    attendanceProblemText(entry.problem!),
                    style: context.textStyle(AppText.detail, color: colors.destructive),
                  ),
              ],
            ),
          ),
          for (final status in _quick)
            Padding(
              padding: const EdgeInsetsDirectional.only(start: AppSpace.sm),
              child: _MarkButton(
                status: status,
                name: entry.name,
                selected: entry.status == status,
                onTap: enabled ? () => onStatus(entry.studentId, status) : null,
              ),
            ),
          AppIconButton(
            icon: LucideIcons.ellipsisVertical,
            label: 'attendance.moreFor'.trParams({'name': entry.name}),
            onPressed: enabled ? () => onMore(entry) : null,
          ),
        ],
      ),
    );
  }
}

class _MarkButton extends StatelessWidget {
  const _MarkButton({
    required this.status,
    required this.name,
    required this.selected,
    required this.onTap,
  });

  final AttendanceStatus status;
  final String name;
  final bool selected;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final tone = status.tone.of(context);
    return Semantics(
      button: true,
      selected: selected,
      label: '${status.labelKey.tr}, $name',
      excludeSemantics: true,
      child: Material(
        color: selected ? tone : colors.card,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AppRadius.md),
          side: BorderSide(color: selected ? tone : colors.border),
        ),
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(AppRadius.md),
          child: SizedBox.square(
            dimension: AppSize.touch,
            child: Center(
              child: MediaQuery.withClampedTextScaling(
                maxScaleFactor: 1.3,
                child: Text(
                  status.letterKey.tr,
                  style: context
                      .textStyle(
                        AppText.row,
                        weight: FontWeight.w600,
                        color: selected ? colors.statusForeground : colors.mutedForeground,
                      )
                      .copyWith(height: 1.2),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Half day, excused, times and note for one student.
class RosterDetailForm extends StatefulWidget {
  const RosterDetailForm({required this.entry, super.key});

  final RosterEntry entry;

  @override
  State<RosterDetailForm> createState() => _RosterDetailFormState();
}

class _RosterDetailFormState extends State<RosterDetailForm> {
  late RosterEntry _entry = widget.entry;
  late final TextEditingController _note = TextEditingController(text: widget.entry.note);

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  Future<void> _pickTime(String current, void Function(String) apply) async {
    final parts = current.split(':').map(int.tryParse).toList();
    final picked = await showTimePicker(
      context: context,
      initialTime: parts.length == 2 && parts[0] != null && parts[1] != null
          ? TimeOfDay(hour: parts[0]!, minute: parts[1]!)
          : TimeOfDay.now(),
    );
    if (picked == null) return;
    setState(() => apply(clockText(picked.hour, picked.minute)));
  }

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(horizontal: AppSpace.page),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: AppSpace.lg,
      children: [
        AppFieldFrame(
          label: 'attendance.status'.tr,
          child: AppChoiceGrid<AttendanceStatus>(
            choices: [for (final s in AttendanceStatus.values) (value: s, label: s.labelKey.tr)],
            selected: _entry.status,
            onSelected: (s) => setState(() => _entry = _entry.withStatus(s)),
          ),
        ),
        if (_entry.status.hasTimes)
          Row(
            spacing: AppSpace.md,
            children: [
              Expanded(
                child: AppPickerField(
                  label: 'attendance.timeIn'.tr,
                  value: ltr(_entry.timeIn),
                  icon: LucideIcons.clock,
                  onTap: () => _pickTime(_entry.timeIn, (t) => _entry = _entry.copyWith(timeIn: t)),
                ),
              ),
              Expanded(
                child: AppPickerField(
                  label: 'attendance.timeOut'.tr,
                  value: ltr(_entry.timeOut),
                  icon: LucideIcons.clock,
                  onTap: () =>
                      _pickTime(_entry.timeOut, (t) => _entry = _entry.copyWith(timeOut: t)),
                ),
              ),
            ],
          ),
        AppTextField(label: 'form.noteOptional'.tr, controller: _note, maxLines: 3, maxLength: 500),
        AppButton(
          label: 'action.done'.tr,
          onPressed: () => Navigator.of(context).pop(_entry.copyWith(note: _note.text.trim())),
        ),
      ],
    ),
  );
}
