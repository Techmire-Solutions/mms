import 'package:get/get.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../app/routes.dart';
import '../../core/paging/paged_list.dart';
import '../../core/theme/app_tokens.dart';
import '../../core/utils/format.dart';
import '../../core/utils/labels.dart';
import '../../core/widgets/app_button.dart';
import '../../core/widgets/app_choices.dart';
import '../../core/widgets/app_display.dart';
import '../../core/widgets/app_field.dart';
import '../../core/widgets/app_list.dart';
import '../../core/widgets/app_overlays.dart';
import '../../core/widgets/app_page.dart';
import '../../core/widgets/app_states.dart';
import 'task_controllers.dart';
import 'task_models.dart';
import 'task_repository.dart';

class TasksView extends GetView<TasksController> {
  const TasksView({super.key});

  @override
  Widget build(BuildContext context) => AppPage(
    title: 'tasks.title'.tr,
    actions: [
      if (controller.canWrite)
        AppIconButton(
          icon: LucideIcons.plus,
          label: 'tasks.new'.tr,
          onPressed: () async {
            final saved = await Get.toNamed<bool>(Routes.newTask);
            if (saved ?? false) await controller.refreshList();
          },
        ),
    ],
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const SizedBox(height: AppSpace.xs),
        Obx(
          () => AppFilterChips<TaskFilter>(
            choices: [for (final f in TaskFilter.values) (value: f, label: 'tasks.${f.name}'.tr)],
            selected: controller.filter.value,
            onSelected: controller.applyFilter,
          ),
        ),
        Expanded(
          child: PagedList<TaskItem>(
            controller: controller,
            emptyTitle: 'tasks.none'.tr,
            itemBuilder: (context, task) => _TaskRow(controller, task),
          ),
        ),
      ],
    ),
  );
}

class _TaskRow extends StatelessWidget {
  const _TaskRow(this.controller, this.task);

  final TasksController controller;
  final TaskItem task;

  @override
  Widget build(BuildContext context) => AppListRow(
    leading: _DoneButton(controller, task),
    title: task.title,
    detail: [
      if (task.dueAt != null)
        (task.isLate ? 'tasks.lateSince' : 'tasks.due').trParams({
          'date': formatDay(task.dueAt, pattern: 'd MMM'),
        }),
      if (task.status != 'todo') statusLabel(task.status),
      if (task.assignees.isNotEmpty) task.assignees.join(', '),
    ].join(' · '),
    trailing: AppBadge('priority.${task.priority}'.tr, tone: priorityTone(task.priority)),
    onTap: () =>
        showAppSheet<void>(title: task.title, builder: (context) => _TaskSheet(controller, task)),
  );
}

class _DoneButton extends StatelessWidget {
  const _DoneButton(this.controller, this.task);

  final TasksController controller;
  final TaskItem task;

  @override
  Widget build(BuildContext context) => Obx(() {
    if (controller.changing.contains(task.id)) {
      return const SizedBox.square(
        dimension: AppSize.touch,
        child: Padding(
          padding: EdgeInsets.all(AppSpace.md),
          child: CircularProgressIndicator(strokeWidth: 2),
        ),
      );
    }
    final icon = switch (task.status) {
      'completed' => LucideIcons.circleCheck,
      'cancelled' => LucideIcons.circleX,
      _ => LucideIcons.circle,
    };
    if (!controller.canWrite || task.isClosed) {
      return SizedBox.square(
        dimension: AppSize.touch,
        child: Icon(icon, size: 22, color: context.colors.mutedForeground),
      );
    }
    return AppIconButton(
      icon: icon,
      label: 'tasks.markDone'.trParams({'title': task.title}),
      onPressed: () => _move(controller, task, task.pathToDone),
    );
  });
}

Future<void> _move(TasksController controller, TaskItem task, List<String> steps) async {
  final failure = await controller.move(task, steps);
  showToast(
    failure == null
        ? 'tasks.moved'.trParams({'status': statusLabel(steps.last)})
        : errorText(failure),
  );
}

class _TaskSheet extends StatelessWidget {
  const _TaskSheet(this.controller, this.task);

  final TasksController controller;
  final TaskItem task;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(horizontal: AppSpace.page),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (task.description.isNotEmpty)
          Text(task.description, style: context.textStyle(AppText.row)),
        ...keyValueRows([
          ('tasks.status'.tr, statusLabel(task.status)),
          ('tasks.priority'.tr, 'priority.${task.priority}'.tr),
          ('tasks.dueDate'.tr, formatDay(task.dueAt)),
          ('tasks.assignedTo'.tr, task.assignees.join(', ')),
          ('tasks.createdBy'.tr, task.creator),
        ]),
        if (controller.canWrite && task.nextStatuses.isNotEmpty) ...[
          const SizedBox(height: AppSpace.md),
          AppFieldFrame(
            label: 'tasks.moveTo'.tr,
            child: AppChoiceGrid<String?>(
              columns: 2,
              choices: [for (final s in task.nextStatuses) (value: s, label: statusLabel(s))],
              selected: null,
              onSelected: (status) {
                Navigator.of(context).pop();
                if (status != null) _move(controller, task, [status]);
              },
            ),
          ),
        ],
      ],
    ),
  );
}
