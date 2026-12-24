import '../../core/utils/json.dart';

enum TaskPriority { low, medium, high, urgent }

class TaskItem {
  const TaskItem({
    required this.id,
    required this.title,
    required this.description,
    required this.status,
    required this.priority,
    required this.creator,
    required this.assignees,
    this.dueAt,
  });

  factory TaskItem.fromJson(Json json) => TaskItem(
    id: json.str('id'),
    title: json.str('title'),
    description: json.str('description'),
    status: json.str('status'),
    priority: json.str('priority'),
    creator: json.str('creatorName'),
    dueAt: DateTime.tryParse(json.str('dueAt'))?.toLocal(),
    assignees: [
      for (final a in json.list('assignees'))
        if (a.str('facultyName').isNotEmpty) a.str('facultyName'),
    ],
  );

  final String id;
  final String title;
  final String description;
  final String status;
  final String priority;
  final String creator;
  final DateTime? dueAt;
  final List<String> assignees;

  bool get isClosed => status == 'completed' || status == 'cancelled';

  bool get isLate => !isClosed && (dueAt?.isBefore(DateTime.now()) ?? false);

  /// The moves the server allows from here, in the order they are offered.
  List<String> get nextStatuses => switch (status) {
    'todo' => const ['in_progress', 'blocked', 'cancelled'],
    'in_progress' => const ['in_review', 'completed', 'blocked', 'cancelled'],
    'in_review' => const ['completed', 'in_progress', 'cancelled'],
    'blocked' => const ['in_progress', 'todo', 'cancelled'],
    'completed' => const ['in_progress'],
    'cancelled' => const ['todo'],
    _ => const [],
  };

  /// Steps from here to done. A new task has to pass through "in progress" first.
  List<String> get pathToDone => switch (status) {
    'todo' || 'blocked' => const ['in_progress', 'completed'],
    'in_progress' || 'in_review' => const ['completed'],
    _ => const [],
  };
}

class Assignee {
  const Assignee({
    required this.facultyId,
    required this.assignmentId,
    required this.userId,
    required this.name,
    required this.department,
  });

  factory Assignee.fromJson(Json json) => Assignee(
    facultyId: json.str('facultyId'),
    assignmentId: json.str('assignmentId'),
    userId: json.str('userId'),
    name: json.str('name'),
    department: json.str('departmentName'),
  );

  final String facultyId;
  final String assignmentId;
  final String userId;
  final String name;
  final String department;

  /// One person can hold several appointments, so the faculty id alone is not unique.
  String get key => '$facultyId|$assignmentId';

  Json toJson() => {
    'facultyId': facultyId,
    if (assignmentId.isNotEmpty) 'facultyAssignmentId': assignmentId,
    if (userId.isNotEmpty) 'userId': userId,
  };
}
