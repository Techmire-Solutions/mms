import '../../core/network/api_client.dart';
import '../../core/paging/paged_controller.dart';
import '../../core/utils/json.dart';
import 'task_models.dart';

enum TaskFilter {
  open('todo,in_progress,blocked'),
  review('in_review'),
  done('completed'),
  all(null);

  const TaskFilter(this.statuses);

  final String? statuses;
}

class TaskRepository {
  const TaskRepository(this._api);

  final ApiClient _api;

  Future<PageResult<TaskItem>> tasks(PageRequest request, TaskFilter filter) async {
    final offset = (request.page - 1) * request.limit;
    final response = await _api.get(
      '/api/tasks',
      query: {
        'statuses': filter.statuses,
        'search': request.search,
        'limit': request.limit,
        'offset': offset,
      },
    );
    final items = response.list('tasks').map(TaskItem.fromJson).toList();
    final total = response.integer('total');
    return PageResult(
      items: items,
      total: total,
      hasMore: items.isNotEmpty && offset + items.length < total,
    );
  }

  Future<void> setStatus(String id, String status) =>
      _api.patch('/api/tasks/${Uri.encodeComponent(id)}/status', {'status': status});

  Future<List<Assignee>> assignees() async => [
    for (final json in asJsonList(await _api.getRaw('/api/tasks/eligible-assignees')))
      Assignee.fromJson(json),
  ];

  Future<void> create({
    required String title,
    required String description,
    required TaskPriority priority,
    required DateTime? due,
    required List<Assignee> assignees,
  }) => _api.post('/api/tasks', {
    'title': title,
    if (description.isNotEmpty) 'description': description,
    'priority': priority.name,
    // Due by the end of the chosen day, on this phone's clock.
    if (due != null)
      'dueAt': DateTime(due.year, due.month, due.day, 23, 59).toUtc().toIso8601String(),
    'assignees': [for (final a in assignees) a.toJson()],
  });
}
