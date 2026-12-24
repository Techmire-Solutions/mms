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
import 'task_controllers.dart';
import 'task_models.dart';

class NewTaskView extends StatefulWidget {
  const NewTaskView({super.key});

  @override
  State<NewTaskView> createState() => _NewTaskViewState();
}

class _NewTaskViewState extends State<NewTaskView> {
  final NewTaskController _controller = Get.find();
  final TextEditingController _title = TextEditingController();
  final TextEditingController _details = TextEditingController();
  TaskPriority _priority = TaskPriority.medium;
  DateTime? _due;
  Assignee? _assignee;
  String? _titleError;

  @override
  void dispose() {
    _title.dispose();
    _details.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final title = _title.text.trim();
    setState(() => _titleError = title.isEmpty ? 'tasks.titleMissing'.tr : null);
    if (title.isEmpty) return;
    final failure = await _controller.save(
      title: title,
      description: _details.text.trim(),
      priority: _priority,
      due: _due,
      assignee: _assignee,
    );
    if (failure != null) {
      showToast(errorText(failure));
      return;
    }
    showToast('tasks.saved'.tr);
    Get.back<bool>(result: true);
  }

  Future<void> _pickDue() async {
    final now = DateTime.now();
    final picked = await pickDay(initial: _due ?? now, first: now);
    if (picked != null) setState(() => _due = picked);
  }

  Future<void> _pickPerson() async {
    final key = await showAppPicker<String>(
      title: 'tasks.assignTo'.tr,
      selected: _assignee?.key ?? '',
      choices: [
        (value: '', label: 'tasks.nobody'.tr),
        for (final p in _controller.people)
          (value: p.key, label: p.department.isEmpty ? p.name : '${p.name} · ${p.department}'),
      ],
    );
    if (key == null) return;
    setState(() => _assignee = _controller.people.firstWhereOrNull((p) => p.key == key));
  }

  @override
  Widget build(BuildContext context) => AppLeaveGuard(
    edited: () => _title.text.isNotEmpty || _details.text.isNotEmpty,
    changes: Listenable.merge([_title, _details]),
    child: _page(context),
  );

  Widget _page(BuildContext context) => AppPage(
    title: 'tasks.new'.tr,
    footer: Obx(
      () => AppButton(label: 'tasks.save'.tr, busy: _controller.saving.value, onPressed: _save),
    ),
    child: ListView(
      padding: const EdgeInsets.fromLTRB(AppSpace.page, AppSpace.sm, AppSpace.page, AppSpace.xl),
      children: [
        AppTextField(
          label: 'tasks.titleLabel'.tr,
          controller: _title,
          autofocus: true,
          maxLength: 255,
          error: _titleError,
        ),
        const SizedBox(height: AppSpace.lg),
        AppTextField(label: 'tasks.details'.tr, controller: _details, maxLines: 4, maxLength: 5000),
        const SizedBox(height: AppSpace.lg),
        AppFieldFrame(
          label: 'tasks.priority'.tr,
          child: AppChoiceGrid<TaskPriority>(
            columns: 4,
            choices: [
              for (final p in TaskPriority.values) (value: p, label: 'priority.${p.name}'.tr),
            ],
            selected: _priority,
            onSelected: (p) => setState(() => _priority = p),
          ),
        ),
        const SizedBox(height: AppSpace.lg),
        AppPickerField(
          label: 'tasks.dueDate'.tr,
          value: formatDay(_due),
          placeholder: 'tasks.noDate'.tr,
          icon: LucideIcons.calendar,
          onTap: _pickDue,
        ),
        // Without staff records there is nobody to choose, so the field stays away.
        Obx(
          () => _controller.people.isEmpty
              ? const SizedBox.shrink()
              : Padding(
                  padding: const EdgeInsets.only(top: AppSpace.lg),
                  child: AppPickerField(
                    label: 'tasks.assignTo'.tr,
                    value: _assignee?.name ?? '',
                    placeholder: 'tasks.nobody'.tr,
                    onTap: _pickPerson,
                  ),
                ),
        ),
      ],
    ),
  );
}
