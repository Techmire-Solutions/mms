import 'dart:async';

import 'package:get/get.dart';

import '../../core/paging/paged_controller.dart';
import '../../core/session/access_policy.dart';
import '../../core/session/session_controller.dart';
import 'task_models.dart';
import 'task_repository.dart';

class TasksController extends PagedController<TaskItem> {
  TasksController(this._repository);

  final TaskRepository _repository;

  final Rx<TaskFilter> filter = Rx(TaskFilter.open);

  /// Tasks with a status change on its way to the server.
  final RxSet<String> changing = <String>{}.obs;

  bool get canWrite => SessionController.to.access.value.canWrite(AppModule.tasks);

  void applyFilter(TaskFilter value) {
    if (value == filter.value) return;
    filter.value = value;
    unawaited(reload());
  }

  @override
  Future<PageResult<TaskItem>> fetchPage(PageRequest request) =>
      _repository.tasks(request, filter.value);

  /// Walks the task through [steps]; returns the failure, or null when it is there.
  Future<Object?> move(TaskItem task, List<String> steps) async {
    if (!changing.add(task.id)) return null;
    try {
      for (final step in steps) {
        await _repository.setStatus(task.id, step);
      }
      return null;
    } on Exception catch (e) {
      return e;
    } finally {
      changing.remove(task.id);
      await refreshList();
    }
  }
}

class NewTaskController extends GetxController {
  NewTaskController(this._repository);

  final TaskRepository _repository;

  final RxBool saving = false.obs;
  final RxList<Assignee> people = <Assignee>[].obs;

  @override
  void onInit() {
    super.onInit();
    unawaited(_loadPeople());
  }

  Future<void> _loadPeople() async {
    try {
      people.assignAll(await _repository.assignees());
    } on Exception {
      // The task can still be saved without an assignee.
    }
  }

  Future<Object?> save({
    required String title,
    required String description,
    required TaskPriority priority,
    required DateTime? due,
    required Assignee? assignee,
  }) async {
    if (saving.value) return null;
    saving.value = true;
    try {
      await _repository.create(
        title: title,
        description: description,
        priority: priority,
        due: due,
        assignees: [?assignee],
      );
      return null;
    } on Exception catch (e) {
      return e;
    } finally {
      saving.value = false;
    }
  }
}
