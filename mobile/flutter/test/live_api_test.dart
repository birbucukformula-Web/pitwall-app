@Tags(['live'])
library;

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pitwall/core/config/env.dart';
import 'package:pitwall/core/network/api_client.dart';
import 'package:pitwall/core/network/api_exception.dart';
import 'package:pitwall/core/storage/token_storage.dart';
import 'package:pitwall/data/pitwall_api.dart';

/// Canlı backend'e (varsayılan https://pitwall-app.onrender.com/api/v1)
/// karşı duman testi. Kimlik bilgisi gerektirmez, veri değiştirmez.
///
///   flutter test --tags live
///
/// CI'da çalışmaz (`--exclude-tags live`): sonuç ağa ve Render'ın
/// uykudan uyanmasına (~50 sn) bağlı.
void main() {
  final tokens = MemoryTokenStorage();
  final api = PitwallApi(ApiClient(tokens), tokens);

  test('GET /health/ sağlıklı döner', () async {
    final h = await api.health();
    expect(h.isHealthy, isTrue, reason: 'API: ${Env.apiUrl}');
    expect(h.service, 'pitwall-backend');
  }, timeout: const Timeout(Duration(seconds: 120)));

  test('token olmadan korumalı uçlar 401 döner', () async {
    for (final call in [api.me, api.tasks, api.units, api.summary]) {
      await expectLater(
        call(),
        throwsA(
          isA<DioException>().having(
            (e) => e.response?.statusCode,
            'status',
            401,
          ),
        ),
      );
    }
  });

  test('hatalı girişte Türkçe hata mesajı gelir, token kaydedilmez', () async {
    try {
      await api.login(username: 'olmayan-kullanici', password: 'yanlis');
      fail('giriş başarısız olmalıydı');
    } catch (e) {
      expect((e as DioException).response?.statusCode, 401);
      expect(apiErrorMessage(e), isNotEmpty);
    }
    expect(await api.hasSession(), isFalse);
  });
}
