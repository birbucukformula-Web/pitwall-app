import 'json.dart';

/// Durum kodları DB'de İngilizce (Karar #26).
enum TaskStatus {
  todo('todo'),
  inProgress('in_progress'),
  review('review'),
  done('done');

  const TaskStatus(this.code);
  final String code;

  static TaskStatus parse(Object? v) => TaskStatus.values.firstWhere(
    (s) => s.code == v,
    orElse: () => TaskStatus.todo,
  );
}

enum TaskPriority {
  low('low'),
  medium('medium'),
  high('high');

  const TaskPriority(this.code);
  final String code;

  static TaskPriority parse(Object? v) => TaskPriority.values.firstWhere(
    (p) => p.code == v,
    orElse: () => TaskPriority.medium,
  );
}

/// Görev yanıtında gömülü birim/proje özeti: `{id, name, code?, color?}`.
class TaskRef {
  const TaskRef({required this.id, required this.name, this.code, this.color});
  final int id;
  final String name;
  final String? code;
  final String? color;

  factory TaskRef.fromJson(Map<String, dynamic> j) => TaskRef(
    id: asInt(j['id'])!,
    name: j['name'] as String? ?? '',
    code: j['code'] as String?,
    color: j['color'] as String?,
  );
}

class Assignee {
  const Assignee({
    required this.id,
    required this.name,
    required this.initials,
  });
  final int id;
  final String name;
  final String initials;

  factory Assignee.fromJson(Map<String, dynamic> j) => Assignee(
    id: asInt(j['id'])!,
    name: j['name'] as String? ?? '',
    initials: j['initials'] as String? ?? '',
  );
}

class Task {
  const Task({
    required this.id,
    required this.title,
    required this.description,
    required this.status,
    required this.priority,
    required this.assignees,
    required this.order,
    this.unit,
    this.project,
    this.startDate,
    this.dueDate,
  });

  final int id;
  final String title;
  final String description;
  final TaskStatus status;
  final TaskPriority priority;
  final TaskRef? unit;
  final TaskRef? project;
  final List<Assignee> assignees;
  final DateTime? startDate;
  final DateTime? dueDate;

  /// Sıralama (Karar #31): float, yeni konum iki komşunun ortası.
  final double order;

  /// Karar #32: "Gecikti" türetilmiş bilgidir.
  bool isOverdueOn(DateTime today) {
    if (dueDate == null || status == TaskStatus.done) return false;
    return dueDate!.isBefore(DateTime(today.year, today.month, today.day));
  }

  factory Task.fromJson(Map<String, dynamic> j) => Task(
    id: asInt(j['id'])!,
    title: j['title'] as String? ?? '',
    description: j['description'] as String? ?? '',
    status: TaskStatus.parse(j['status']),
    priority: TaskPriority.parse(j['priority']),
    unit: j['unit'] is Map
        ? TaskRef.fromJson(j['unit'] as Map<String, dynamic>)
        : null,
    project: j['project'] is Map
        ? TaskRef.fromJson(j['project'] as Map<String, dynamic>)
        : null,
    assignees: ((j['assignees'] as List?) ?? const [])
        .whereType<Map<String, dynamic>>()
        .map(Assignee.fromJson)
        .toList(),
    startDate: asDate(j['start_date']),
    dueDate: asDate(j['due_date']),
    order: asDouble(j['order']),
  );
}

/// Görev oluşturma/güncelleme gövdesi. Yazarken `unit`, `project` ve
/// `assignees` ID olarak gönderilir (okurken nesne döner).
/// Yalnızca verilen alanlar gönderilir; PATCH için uygundur.
class TaskInput {
  const TaskInput({
    this.title,
    this.description,
    this.status,
    this.priority,
    this.unitId,
    this.projectId,
    this.assigneeIds,
    this.startDate,
    this.dueDate,
    this.order,
    this.clearUnit = false,
    this.clearProject = false,
    this.clearStartDate = false,
    this.clearDueDate = false,
  });

  final String? title;
  final String? description;
  final TaskStatus? status;
  final TaskPriority? priority;
  final int? unitId;
  final int? projectId;
  final List<int>? assigneeIds;
  final DateTime? startDate;
  final DateTime? dueDate;
  final double? order;
  final bool clearUnit;
  final bool clearProject;
  final bool clearStartDate;
  final bool clearDueDate;

  Map<String, dynamic> toJson() => {
    'title': ?title,
    'description': ?description,
    'status': ?status?.code,
    'priority': ?priority?.code,
    if (unitId != null || clearUnit) 'unit': unitId,
    if (projectId != null || clearProject) 'project': projectId,
    'assignees': ?assigneeIds,
    if (startDate != null || clearStartDate) 'start_date': toApiDate(startDate),
    if (dueDate != null || clearDueDate) 'due_date': toApiDate(dueDate),
    'order': ?order,
  };
}

/// Görev listesi filtreleri: `?status=&unit=&project=&assignee=&overdue=true`.
class TaskFilter {
  const TaskFilter({
    this.status,
    this.unitId,
    this.projectId,
    this.assigneeId,
    this.overdue = false,
  });

  final TaskStatus? status;
  final int? unitId;
  final int? projectId;
  final int? assigneeId;
  final bool overdue;

  Map<String, dynamic> toQuery() => {
    'status': ?status?.code,
    'unit': ?unitId,
    'project': ?projectId,
    'assignee': ?assigneeId,
    if (overdue) 'overdue': 'true',
  };
}
