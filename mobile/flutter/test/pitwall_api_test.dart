import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pitwall/core/network/api_client.dart';
import 'package:pitwall/core/network/api_exception.dart';
import 'package:pitwall/core/storage/token_storage.dart';
import 'package:pitwall/data/models/task.dart';
import 'package:pitwall/data/pitwall_api.dart';

import 'support/fake_server.dart';

const base = 'https://test.local/api/v1';

({PitwallApi api, FakeServer server, MemoryTokenStorage tokens}) build(
  FakeResponse Function(RequestOptions req, Object? body) handler,
) {
  final tokens = MemoryTokenStorage();
  final server = FakeServer(handler);
  final client = ApiClient(tokens, baseUrl: base, adapter: server);
  return (api: PitwallApi(client, tokens), server: server, tokens: tokens);
}

void main() {
  group('uç noktalar (API sözleşmesi)', () {
    test('GET /health/ token göndermez', () async {
      final t = build(
        (_, _) => const FakeResponse(200, {
          'status': 'healthy',
          'service': 'pitwall-backend',
          'database': 'connected',
        }),
      );
      await t.tokens.save(access: 'A');
      final h = await t.api.health();
      expect(h.isHealthy, isTrue);
      expect(t.server.requests.single.path, '/api/v1/health/');
      expect(t.server.requests.single.auth, isNull);
    });

    test('POST /auth/login/ token\'ları kaydeder', () async {
      final t = build(
        (_, _) => const FakeResponse(200, {'access': 'A1', 'refresh': 'R1'}),
      );
      await t.api.login(username: 'deniz@ornek.com', password: 'gizli');
      final r = t.server.requests.single;
      expect(r.method, 'POST');
      expect(r.path, '/api/v1/auth/login/');
      expect(r.body, {'username': 'deniz@ornek.com', 'password': 'gizli'});
      expect(r.auth, isNull);
      expect(await t.tokens.readAccess(), 'A1');
      expect(await t.tokens.readRefresh(), 'R1');
      expect(await t.api.hasSession(), isTrue);
      await t.api.logout();
      expect(await t.api.hasSession(), isFalse);
    });

    test('korumalı uçlar Bearer token ile gider', () async {
      final t = build((_, _) => const FakeResponse(200, sampleMe));
      await t.tokens.save(access: 'A1', refresh: 'R1');
      final me = await t.api.me();
      expect(me.username, 'kaptan');
      expect(t.server.requests.single.path, '/api/v1/auth/me/');
      expect(t.server.requests.single.auth, 'Bearer A1');
    });

    test('liste uçları düz liste ve sayfalı yanıtı okur', () async {
      final t = build((req, _) {
        return switch (req.uri.path) {
          '/api/v1/units/' => const FakeResponse(200, [
            {
              'id': 1,
              'name': 'Yazılım',
              'parent': null,
              'member_count': 2,
              'task_count': 3,
            },
          ]),
          '/api/v1/projects/' => const FakeResponse(200, {
            'count': 1,
            'results': [
              {'id': 2, 'name': 'Simülasyon', 'is_archived': false},
            ],
          }),
          '/api/v1/members/' => const FakeResponse(200, [
            {
              'id': 3,
              'username': 'lidya',
              'first_name': 'Lidya',
              'last_name': 'G',
              'role': 'member',
            },
          ]),
          _ => const FakeResponse(404),
        };
      });
      expect((await t.api.units()).single.name, 'Yazılım');
      expect((await t.api.projects()).single.name, 'Simülasyon');
      expect((await t.api.members()).single.fullName, 'Lidya G');
    });

    test('GET /tasks/ filtreleri sorgu parametresi olarak gider', () async {
      final t = build((_, _) => const FakeResponse(200, [sampleTask]));
      final tasks = await t.api.tasks(
        const TaskFilter(status: TaskStatus.todo, unitId: 13, overdue: true),
      );
      expect(tasks.single.title, startsWith('Yazılım'));
      final r = t.server.requests.single;
      expect(r.path, '/api/v1/tasks/');
      expect(r.query, {'status': 'todo', 'unit': '13', 'overdue': 'true'});
    });

    test('görev oluştur / güncelle / sil', () async {
      final t = build((req, body) {
        if (req.method == 'DELETE') return const FakeResponse(204);
        return FakeResponse(req.method == 'POST' ? 201 : 200, sampleTask);
      });
      await t.api.createTask(
        const TaskInput(title: 'Yeni', unitId: 13, assigneeIds: [1]),
      );
      await t.api.updateTask(
        2,
        const TaskInput(status: TaskStatus.done, order: 2.5),
      );
      await t.api.deleteTask(2);

      final [create, update, delete] = t.server.requests;
      expect(create.method, 'POST');
      expect(create.path, '/api/v1/tasks/');
      expect(create.body, {
        'title': 'Yeni',
        'unit': 13,
        'assignees': [1],
      });
      expect(update.method, 'PATCH');
      expect(update.path, '/api/v1/tasks/2/');
      expect(update.body, {'status': 'done', 'order': 2.5});
      expect(delete.method, 'DELETE');
      expect(delete.path, '/api/v1/tasks/2/');
    });

    test('aktiviteler eskiden yeniye sıralanır, yorum eklenir', () async {
      final t = build((req, body) {
        if (req.method == 'POST') {
          return FakeResponse(201, {
            'id': 9,
            'activity_type': 'comment',
            'content': (body as Map)['content'],
            'created_at': '2026-11-24T14:00:00Z',
            'user_info': {'id': 1, 'name': 'Ben', 'initials': 'B'},
          });
        }
        // Backend yeniden eskiye döner.
        return const FakeResponse(200, [
          {
            'id': 2,
            'activity_type': 'comment',
            'content': 'ikinci',
            'created_at': '2026-11-24T12:00:00Z',
          },
          {
            'id': 1,
            'activity_type': 'status_change',
            'content': 'ilk',
            'created_at': '2026-11-24T10:00:00Z',
          },
        ]);
      });
      final list = await t.api.activities(5);
      expect(list.map((a) => a.content), ['ilk', 'ikinci']);
      final c = await t.api.addComment(5, 'Merhaba');
      expect(c.content, 'Merhaba');
      expect(t.server.requests.last.path, '/api/v1/tasks/5/activities/');
      expect(t.server.requests.last.body, {'content': 'Merhaba'});
    });

    test('GET /stats/summary/', () async {
      final t = build(
        (_, _) => const FakeResponse(200, {
          'todo': 1,
          'in_progress': 2,
          'review': 3,
          'done': 4,
          'overdue': 1,
          'total': 10,
        }),
      );
      final s = await t.api.summary();
      expect(s.review, 3);
      expect(t.server.requests.single.path, '/api/v1/stats/summary/');
    });
  });

  group('token yenileme', () {
    test('401 → refresh → istek yeni token\'la tekrarlanır', () async {
      final t = build((req, body) {
        if (req.uri.path.endsWith('/auth/refresh/')) {
          expect(body, {'refresh': 'R1'});
          return const FakeResponse(200, {'access': 'A2', 'refresh': 'R2'});
        }
        final auth = req.headers['Authorization'];
        return auth == 'Bearer A2'
            ? const FakeResponse(200, sampleMe)
            : const FakeResponse(401, {'detail': 'Token geçersiz'});
      });
      await t.tokens.save(access: 'A1', refresh: 'R1');

      final me = await t.api.me();
      expect(me.id, 1);
      expect(t.server.requests.map((r) => r.path), [
        '/api/v1/auth/me/',
        '/api/v1/auth/refresh/',
        '/api/v1/auth/me/',
      ]);
      // Rotation: yeni refresh de saklanır.
      expect(await t.tokens.readAccess(), 'A2');
      expect(await t.tokens.readRefresh(), 'R2');
    });

    test('aynı anda gelen 401\'ler tek refresh isteği yapar', () async {
      final t = build((req, _) {
        if (req.uri.path.endsWith('/auth/refresh/')) {
          return const FakeResponse(200, {'access': 'A2'});
        }
        return req.headers['Authorization'] == 'Bearer A2'
            ? const FakeResponse(200, [sampleTask])
            : const FakeResponse(401);
      });
      await t.tokens.save(access: 'A1', refresh: 'R1');
      await Future.wait([t.api.tasks(), t.api.tasks(), t.api.tasks()]);
      final refreshes = t.server.requests.where(
        (r) => r.path.endsWith('/auth/refresh/'),
      );
      expect(refreshes.length, 1);
    });

    test('refresh başarısızsa token\'lar silinir ve hata iletilir', () async {
      final t = build((req, _) {
        if (req.uri.path.endsWith('/auth/refresh/')) {
          return const FakeResponse(401, {'detail': 'Token süresi dolmuş'});
        }
        return const FakeResponse(401, {'detail': 'Kimlik doğrulama gerekli'});
      });
      await t.tokens.save(access: 'A1', refresh: 'R1');
      await expectLater(t.api.me(), throwsA(isA<DioException>()));
      expect(await t.tokens.readAccess(), isNull);
      expect(await t.tokens.readRefresh(), isNull);
    });

    test('girişte 401 yenileme denemez', () async {
      final t = build(
        (_, _) => const FakeResponse(401, {
          'detail': 'Verilen kimlik bilgileriyle aktif bir hesap bulunamadı',
        }),
      );
      await t.tokens.save(access: 'A1', refresh: 'R1');
      try {
        await t.api.login(username: 'x', password: 'y');
        fail('hata bekleniyordu');
      } catch (e) {
        expect(apiErrorMessage(e), contains('aktif bir hesap bulunamadı'));
      }
      expect(t.server.requests.length, 1);
    });
  });

  group('apiErrorMessage', () {
    DioException err(int status, Object? data) => DioException(
      requestOptions: RequestOptions(),
      response: Response(
        requestOptions: RequestOptions(),
        statusCode: status,
        data: data,
      ),
      type: DioExceptionType.badResponse,
    );

    test('DRF hata biçimleri', () {
      expect(apiErrorMessage(err(400, {'detail': 'Hata'})), 'Hata');
      expect(
        apiErrorMessage(
          err(400, {
            'code': ['Bu alan zorunlu.'],
          }),
        ),
        'Bu alan zorunlu.',
      );
      expect(
        apiErrorMessage(err(400, ['Önce alt birimleri silin.'])),
        'Önce alt birimleri silin.',
      );
      expect(apiErrorMessage(err(403, null)), 'Bu işlem için yetkiniz yok.');
    });

    test('bağlantı hatası', () {
      expect(
        apiErrorMessage(
          DioException(
            requestOptions: RequestOptions(),
            type: DioExceptionType.connectionError,
          ),
        ),
        contains('Sunucuya ulaşılamadı'),
      );
    });
  });
}
