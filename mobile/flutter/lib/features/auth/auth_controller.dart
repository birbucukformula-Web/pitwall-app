import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../data/models/user.dart';
import '../../data/pitwall_api.dart';
import '../../data/providers.dart';

/// Oturum durumu:
/// - `AsyncData(null)`  → giriş yapılmamış (giriş ekranı)
/// - `AsyncData(user)`  → giriş yapılmış (ana ekran)
/// - `AsyncLoading`     → açılışta oturum kontrolü / giriş sürüyor
/// - `AsyncError`       → sunucuya ulaşılamadı (oturum korunur, tekrar denenir)
class AuthController extends AsyncNotifier<AppUser?> {
  PitwallApi get _api => ref.read(pitwallApiProvider);

  @override
  Future<AppUser?> build() async {
    if (!await _api.hasSession()) return null;
    try {
      return await _api.me();
    } on DioException catch (e) {
      // Token geçersiz ve yenilenemediyse çıkış yap; ağ hatasında oturumu
      // silme, kullanıcı "Tekrar dene" diyebilsin.
      if (e.response?.statusCode == 401) {
        await _api.logout();
        return null;
      }
      rethrow;
    }
  }

  Future<void> login(String username, String password) async {
    state = const AsyncLoading();
    state = await AsyncValue.guard(() async {
      await _api.login(username: username, password: password);
      return _api.me();
    });
    // Giriş başarısızsa giriş ekranında kal (hata mesajı orada gösterilir).
    if (state.hasError) await _api.logout();
  }

  Future<void> logout() async {
    await _api.logout();
    state = const AsyncData(null);
  }

  Future<void> retry() async {
    ref.invalidateSelf();
    await future;
  }
}

final authControllerProvider = AsyncNotifierProvider<AuthController, AppUser?>(
  AuthController.new,
);
