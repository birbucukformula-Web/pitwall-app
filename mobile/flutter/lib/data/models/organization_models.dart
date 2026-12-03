import 'json.dart';
import 'user.dart';

/// `GET /units/`. `parent == null` olanlar departmandır.
class Unit {
  const Unit({
    required this.id,
    required this.name,
    this.code,
    this.color,
    this.parentId,
    this.parentName,
    this.memberCount = 0,
    this.taskCount = 0,
  });

  final int id;
  final String name;
  final String? code;
  final String? color;
  final int? parentId;
  final String? parentName;
  final int memberCount;
  final int taskCount;

  bool get isDepartment => parentId == null;

  factory Unit.fromJson(Map<String, dynamic> j) => Unit(
    id: asInt(j['id'])!,
    name: j['name'] as String? ?? '',
    code: j['code'] as String?,
    color: j['color'] as String?,
    parentId: asInt(j['parent']),
    parentName: j['parent_name'] as String?,
    memberCount: asInt(j['member_count']) ?? 0,
    taskCount: asInt(j['task_count']) ?? 0,
  );
}

/// Bir birimin en üstteki departmanını bulur (birim zaten departmansa
/// kendisi). Döngüye karşı en fazla 20 adım çıkar.
Unit? departmentOf(int? unitId, List<Unit> units) {
  if (unitId == null) return null;
  final byId = {for (final u in units) u.id: u};
  var current = byId[unitId];
  for (var i = 0; i < 20 && current != null && current.parentId != null; i++) {
    current = byId[current.parentId] ?? current;
    if (current.parentId != null && !byId.containsKey(current.parentId)) break;
  }
  return current;
}

/// `GET /projects/`.
class Project {
  const Project({
    required this.id,
    required this.name,
    this.description = '',
    this.color,
    this.isArchived = false,
  });

  final int id;
  final String name;
  final String description;
  final String? color;
  final bool isArchived;

  factory Project.fromJson(Map<String, dynamic> j) => Project(
    id: asInt(j['id'])!,
    name: j['name'] as String? ?? '',
    description: j['description'] as String? ?? '',
    color: j['color'] as String?,
    isArchived: j['is_archived'] as bool? ?? false,
  );
}

/// `GET /members/`: atama seçicisi ve ayarlar bu listeyi okur.
class Member {
  const Member({
    required this.id,
    required this.username,
    required this.firstName,
    required this.lastName,
    required this.email,
    required this.role,
    this.unitId,
    this.unitName,
    this.isActive = true,
  });

  final int id;
  final String username;
  final String firstName;
  final String lastName;
  final String email;
  final UserRole role;
  final int? unitId;
  final String? unitName;
  final bool isActive;

  String get fullName {
    final n = '$firstName $lastName'.trim();
    return n.isEmpty ? username : n;
  }

  factory Member.fromJson(Map<String, dynamic> j) => Member(
    id: asInt(j['id'])!,
    username: j['username'] as String? ?? '',
    firstName: j['first_name'] as String? ?? '',
    lastName: j['last_name'] as String? ?? '',
    email: j['email'] as String? ?? '',
    role: UserRole.parse(j['role']),
    unitId: asInt(j['unit_id']),
    unitName: j['unit_name'] as String?,
    isActive: j['is_active'] as bool? ?? true,
  );
}

/// `GET/POST /tasks/{id}/activities/`: yorumlar ve otomatik kayıtlar.
class Activity {
  const Activity({
    required this.id,
    required this.type,
    required this.content,
    required this.createdAt,
    required this.userId,
    required this.userName,
    required this.userInitials,
  });

  final int id;

  /// `comment`, `status_change`, …
  final String type;
  final String content;
  final DateTime createdAt;
  final int userId;
  final String userName;
  final String userInitials;

  bool get isComment => type == 'comment';

  factory Activity.fromJson(Map<String, dynamic> j) {
    final u = (j['user_info'] as Map?)?.cast<String, dynamic>() ?? const {};
    return Activity(
      id: asInt(j['id'])!,
      type: j['activity_type'] as String? ?? 'comment',
      content: j['content'] as String? ?? '',
      createdAt:
          asDate(j['created_at']) ?? DateTime.fromMillisecondsSinceEpoch(0),
      userId: asInt(u['id']) ?? asInt(j['user']) ?? 0,
      userName: u['name'] as String? ?? '',
      userInitials: u['initials'] as String? ?? '',
    );
  }
}

/// `GET /stats/summary/`: panodaki istatistik kartları.
class TaskSummary {
  const TaskSummary({
    required this.todo,
    required this.inProgress,
    required this.review,
    required this.done,
    required this.overdue,
    required this.total,
  });

  final int todo;
  final int inProgress;
  final int review;
  final int done;
  final int overdue;
  final int total;

  factory TaskSummary.fromJson(Map<String, dynamic> j) => TaskSummary(
    todo: asInt(j['todo']) ?? 0,
    inProgress: asInt(j['in_progress']) ?? 0,
    review: asInt(j['review']) ?? 0,
    done: asInt(j['done']) ?? 0,
    overdue: asInt(j['overdue']) ?? 0,
    total: asInt(j['total']) ?? 0,
  );
}

/// `GET /health/`.
class HealthStatus {
  const HealthStatus({
    required this.status,
    required this.service,
    this.database,
  });
  final String status;
  final String service;
  final String? database;

  bool get isHealthy => status == 'healthy';

  factory HealthStatus.fromJson(Map<String, dynamic> j) => HealthStatus(
    status: j['status'] as String? ?? '',
    service: j['service'] as String? ?? '',
    database: j['database'] as String?,
  );
}
