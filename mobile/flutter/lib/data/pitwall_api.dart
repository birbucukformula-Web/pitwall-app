import 'package:dio/dio.dart';

import '../core/network/api_client.dart';
import '../core/storage/token_storage.dart';
import 'models/organization_models.dart';
import 'models/task.dart';
import 'models/user.dart';

/// PitWall API sözleşmesinin (docs/API.md) mobil karşılığı.
///
/// Taban URL `Env.apiUrl` (varsayılan `https://pitwall-app.onrender.com/api/v1`).
/// Kimlik doğrulama yalnızca `Authorization: Bearer <access>` (Karar #29);
/// token yenileme [ApiClient] içinde otomatik yapılır.
///
/// Yetkiler sunucuda uygulanır; yetkisiz istek 403 döner ve
/// `apiErrorMessage` ile Türkçe mesaja çevrilir.
class PitwallApi {
  PitwallApi(this._client, this._tokens);

  final ApiClient _client;
  final TokenStorage _tokens;

  Dio get _dio => _client.dio;

  /// Liste uçları sayfalı (`{results: [...]}`) ya da düz liste dönebilir.
  Future<List<T>> _list<T>(
    String path,
    T Function(Map<String, dynamic>) parse, {
    Map<String, dynamic>? query,
  }) async {
    final res = await _dio.get<dynamic>(path, queryParameters: query);
    final data = res.data;
    final items = data is Map
        ? (data['results'] as List? ?? const [])
        : data as List;
    return items.whereType<Map<String, dynamic>>().map(parse).toList();
  }

  // ─── Sistem ───────────────────────────────────────────────────────────────

  /// `GET /health/` — herkes.
  Future<HealthStatus> health() async {
    final res = await _dio.get<Map<String, dynamic>>('/health/');
    return HealthStatus.fromJson(res.data!);
  }

  // ─── Kimlik doğrulama ─────────────────────────────────────────────────────

  /// `POST /auth/login/` — kullanıcı adı veya e-posta ile giriş.
  /// Token'lar cihaza kaydedilir.
  Future<AuthTokens> login({
    required String username,
    required String password,
  }) async {
    final res = await _dio.post<Map<String, dynamic>>(
      '/auth/login/',
      data: {'username': username, 'password': password},
    );
    final tokens = AuthTokens.fromJson(res.data!);
    await _tokens.save(access: tokens.access, refresh: tokens.refresh);
    return tokens;
  }

  /// Karar #33: çıkış istemci tarafında token silmekle olur.
  Future<void> logout() => _tokens.clear();

  Future<bool> hasSession() async => (await _tokens.readAccess()) != null;

  /// `GET /auth/me/` — kullanıcı, organizasyon, rol, birim, erişilebilir birimler.
  Future<AppUser> me() async {
    final res = await _dio.get<Map<String, dynamic>>('/auth/me/');
    return AppUser.fromJson(res.data!);
  }

  // ─── Organizasyon ─────────────────────────────────────────────────────────

  /// `GET /units/`.
  Future<List<Unit>> units() => _list('/units/', Unit.fromJson);

  /// `GET /projects/`.
  Future<List<Project>> projects() => _list('/projects/', Project.fromJson);

  /// `GET /members/`.
  Future<List<Member>> members() => _list('/members/', Member.fromJson);

  // ─── Görevler ─────────────────────────────────────────────────────────────

  /// `GET /tasks/?status=&unit=&project=&assignee=&overdue=true`.
  Future<List<Task>> tasks([TaskFilter filter = const TaskFilter()]) =>
      _list('/tasks/', Task.fromJson, query: filter.toQuery());

  /// `POST /tasks/` — captain, lead.
  Future<Task> createTask(TaskInput input) async {
    final res = await _dio.post<Map<String, dynamic>>(
      '/tasks/',
      data: input.toJson(),
    );
    return Task.fromJson(res.data!);
  }

  /// `PATCH /tasks/{id}/` — tümü (member yalnızca `status` ve `order`).
  Future<Task> updateTask(int id, TaskInput input) async {
    final res = await _dio.patch<Map<String, dynamic>>(
      '/tasks/$id/',
      data: input.toJson(),
    );
    return Task.fromJson(res.data!);
  }

  /// `DELETE /tasks/{id}/` — captain, lead.
  Future<void> deleteTask(int id) => _dio.delete<void>('/tasks/$id/');

  /// `GET /tasks/{id}/activities/` — eskiden yeniye sıralı döner
  /// (backend yeniden eskiye gönderiyor).
  Future<List<Activity>> activities(int taskId) async {
    final list = await _list('/tasks/$taskId/activities/', Activity.fromJson);
    return list..sort((a, b) => a.createdAt.compareTo(b.createdAt));
  }

  /// `POST /tasks/{id}/activities/` — yorum ekleme.
  Future<Activity> addComment(int taskId, String content) async {
    final res = await _dio.post<Map<String, dynamic>>(
      '/tasks/$taskId/activities/',
      data: {'content': content},
    );
    return Activity.fromJson(res.data!);
  }

  // ─── İstatistik ───────────────────────────────────────────────────────────

  /// `GET /stats/summary/` — pano istatistik kartları tek çağrıda.
  Future<TaskSummary> summary() async {
    final res = await _dio.get<Map<String, dynamic>>('/stats/summary/');
    return TaskSummary.fromJson(res.data!);
  }
}
