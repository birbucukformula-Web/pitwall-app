import 'package:flutter_test/flutter_test.dart';
import 'package:pitwall/data/models/organization_models.dart';
import 'package:pitwall/data/models/task.dart';
import 'package:pitwall/data/models/user.dart';

import 'support/fake_server.dart';

void main() {
  group('Task', () {
    test('canlı API biçimini okur', () {
      final t = Task.fromJson(sampleTask);
      expect(t.id, 2);
      expect(t.status, TaskStatus.todo);
      expect(t.priority, TaskPriority.medium);
      expect(t.unit?.name, 'Yazılım Departmanı');
      expect(t.unit?.code, 'YZL');
      expect(t.project, isNull);
      expect(t.assignees.single.initials, 'NÖ');
      expect(t.dueDate, DateTime(2026, 12, 10));
      expect(t.startDate, isNull);
    });

    test('gecikti türetilmiş bilgidir (Karar #32)', () {
      final t = Task.fromJson(sampleTask);
      expect(t.isOverdueOn(DateTime(2026, 12, 10)), isFalse);
      expect(t.isOverdueOn(DateTime(2026, 12, 11)), isTrue);
      final done = Task.fromJson({...sampleTask, 'status': 'done'});
      expect(done.isOverdueOn(DateTime(2027)), isFalse);
    });

    test('bilinmeyen durum/öncelik varsayılana düşer', () {
      final t = Task.fromJson({...sampleTask, 'status': 'x', 'priority': null});
      expect(t.status, TaskStatus.todo);
      expect(t.priority, TaskPriority.medium);
    });
  });

  group('TaskInput', () {
    test('yalnızca verilen alanları gönderir (PATCH)', () {
      expect(const TaskInput(status: TaskStatus.inProgress).toJson(), {
        'status': 'in_progress',
      });
      expect(const TaskInput(order: 1.5).toJson(), {'order': 1.5});
    });

    test('ilişkiler ID, tarihler yyyy-MM-dd olarak gider', () {
      final json = TaskInput(
        title: 'Fren testi',
        priority: TaskPriority.high,
        unitId: 15,
        projectId: 2,
        assigneeIds: const [1, 3],
        dueDate: DateTime(2026, 1, 5),
      ).toJson();
      expect(json, {
        'title': 'Fren testi',
        'priority': 'high',
        'unit': 15,
        'project': 2,
        'assignees': [1, 3],
        'due_date': '2026-01-05',
      });
    });

    test('alan boşaltma null gönderir', () {
      expect(const TaskInput(clearProject: true, clearDueDate: true).toJson(), {
        'project': null,
        'due_date': null,
      });
    });
  });

  test('TaskFilter sözleşmedeki sorgu parametrelerini üretir', () {
    expect(
      const TaskFilter(
        status: TaskStatus.review,
        unitId: 4,
        projectId: 2,
        assigneeId: 9,
        overdue: true,
      ).toQuery(),
      {
        'status': 'review',
        'unit': 4,
        'project': 2,
        'assignee': 9,
        'overdue': 'true',
      },
    );
    expect(const TaskFilter().toQuery(), isEmpty);
  });

  test('AppUser /auth/me/ yanıtını okur', () {
    final u = AppUser.fromJson(sampleMe);
    expect(u.role, UserRole.captain);
    expect(u.fullName, 'Deniz Arslan');
    expect(u.organization?.raceDate, DateTime(2026, 9, 22));
    expect(u.unitName, 'Yazılım Departmanı');
    expect(u.accessibleUnitIds, [13, 14, 15]);
    expect(u.canManageTasks, isTrue);
    expect(
      AppUser.fromJson({...sampleMe, 'role': 'member'}).canManageTasks,
      isFalse,
    );
  });

  test('Unit sayaçları metin gelse de sayıya çevrilir', () {
    final u = Unit.fromJson({
      'id': 18,
      'name': 'Bando',
      'code': 'BANDO',
      'color': '#8b5cf6',
      'parent': null,
      'parent_name': null,
      'member_count': '3',
      'task_count': 7,
    });
    expect(u.isDepartment, isTrue);
    expect(u.memberCount, 3);
    expect(u.taskCount, 7);
  });

  test('Activity kullanıcı bilgisini okur', () {
    final a = Activity.fromJson({
      'id': 3,
      'task': 3,
      'user': 1,
      'activity_type': 'comment',
      'content': 'Mobilden yorum',
      'created_at': '2026-11-24T13:55:21.400474+03:00',
      'user_info': {'id': 1, 'name': 'Necdet Özdemir', 'initials': 'NÖ'},
    });
    expect(a.isComment, isTrue);
    expect(a.userName, 'Necdet Özdemir');
  });

  test('TaskSummary', () {
    final s = TaskSummary.fromJson({
      'todo': 4,
      'in_progress': 2,
      'review': 1,
      'done': 3,
      'overdue': 1,
      'total': 10,
    });
    expect(s.inProgress, 2);
    expect(s.total, 10);
  });
}
