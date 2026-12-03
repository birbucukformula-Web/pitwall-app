import 'package:dio/dio.dart';

import '../config/env.dart';
import '../storage/token_storage.dart';

/// Web'deki `frontend/src/api/apiClient.ts` karşılığı:
/// - Her isteğe `Authorization: Bearer <access>` ekler (giriş/yenileme hariç).
/// - 401 gelirse refresh token ile bir kez sessizce yeniler; aynı anda gelen
///   401'ler tek yenileme isteğini bekler. Yenilenen token'la isteği bir kez
///   tekrar dener.
/// - Yenileme başarısızsa token'ları siler (oturum düşer).
class ApiClient {
  ApiClient(this._tokens, {String? baseUrl, HttpClientAdapter? adapter})
    : dio = Dio(
        BaseOptions(
          baseUrl: baseUrl ?? Env.apiUrl,
          // Render ücretsiz plan uykudan ~50 sn'de uyanır (README Karar #7).
          connectTimeout: const Duration(seconds: 60),
          receiveTimeout: const Duration(seconds: 30),
          contentType: Headers.jsonContentType,
        ),
      ) {
    if (adapter != null) dio.httpClientAdapter = adapter;
    dio.interceptors.add(
      QueuedInterceptorsWrapper(onRequest: _onRequest, onError: _onError),
    );
  }

  final TokenStorage _tokens;
  final Dio dio;
  Future<String?>? _refreshing;

  static const _publicPaths = ['/auth/login/', '/auth/refresh/', '/health/'];
  bool _isPublic(RequestOptions o) => _publicPaths.any(o.path.endsWith);

  Future<void> _onRequest(
    RequestOptions options,
    RequestInterceptorHandler handler,
  ) async {
    if (!_isPublic(options)) {
      final token = await _tokens.readAccess();
      if (token != null) options.headers['Authorization'] = 'Bearer $token';
    }
    handler.next(options);
  }

  Future<void> _onError(
    DioException err,
    ErrorInterceptorHandler handler,
  ) async {
    final req = err.requestOptions;
    if (err.response?.statusCode != 401 ||
        _isPublic(req) ||
        req.extra['retried'] == true) {
      return handler.next(err);
    }

    // Hatalar sırayla işlenir (QueuedInterceptorsWrapper). Bu istek eski bir
    // token'la gittiyse ve token o arada yenilendiyse, tekrar yenileme;
    // güncel token'la yeniden dene. Böylece aynı anda düşen 401'ler tek
    // refresh isteği yapar.
    final current = await _tokens.readAccess();
    final String? token;
    if (current != null && req.headers['Authorization'] != 'Bearer $current') {
      token = current;
    } else {
      _refreshing ??= _refreshAccess().whenComplete(() => _refreshing = null);
      token = await _refreshing;
    }
    if (token == null) return handler.next(err);

    try {
      req.headers['Authorization'] = 'Bearer $token';
      req.extra['retried'] = true;
      handler.resolve(await dio.fetch<dynamic>(req));
    } on DioException catch (e) {
      handler.next(e);
    }
  }

  /// `POST /auth/refresh/` → `{access, refresh}` (SimpleJWT token rotation).
  Future<String?> _refreshAccess() async {
    final refresh = await _tokens.readRefresh();
    if (refresh == null) return null;
    try {
      // Kendi interceptor'larımızdan geçmesin diye ayrı istemci.
      final plain = Dio(
        BaseOptions(
          baseUrl: dio.options.baseUrl,
          contentType: Headers.jsonContentType,
        ),
      )..httpClientAdapter = dio.httpClientAdapter;
      final res = await plain.post<Map<String, dynamic>>(
        '/auth/refresh/',
        data: {'refresh': refresh},
      );
      final access = res.data?['access'] as String?;
      if (access == null) {
        await _tokens.clear();
        return null;
      }
      await _tokens.save(
        access: access,
        refresh: res.data?['refresh'] as String?,
      );
      return access;
    } catch (_) {
      await _tokens.clear();
      return null;
    }
  }
}
