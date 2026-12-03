import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pitwall/app.dart';
import 'package:pitwall/core/network/api_client.dart';
import 'package:pitwall/core/storage/token_storage.dart';
import 'package:pitwall/core/widgets/user_avatar.dart';
import 'package:pitwall/data/models/organization_models.dart';
import 'package:pitwall/data/providers.dart';

import 'support/fake_server.dart';

const units = [
  {'id': 13, 'name': 'Yazılım Departmanı', 'parent': null},
  {'id': 15, 'name': 'Web', 'parent': 13, 'parent_name': 'Yazılım Departmanı'},
  {'id': 30, 'name': 'Frontend', 'parent': 15, 'parent_name': 'Web'},
];

/// Doğru şifre `dogru-sifre`; me yanıtı [me] ile değiştirilebilir.
FakeServer fakeBackend({Map<String, dynamic> me = sampleMe}) =>
    FakeServer((req, body) {
      switch (req.uri.path) {
        case '/api/v1/auth/login/':
          final ok = (body as Map)['password'] == 'dogru-sifre';
          return ok
              ? const FakeResponse(200, {'access': 'A1', 'refresh': 'R1'})
              : const FakeResponse(401, {
                  'detail':
                      'Verilen kimlik bilgileriyle aktif bir hesap bulunamadı',
                });
        case '/api/v1/auth/me/':
          return req.headers['Authorization'] == 'Bearer A1'
              ? FakeResponse(200, me)
              : const FakeResponse(401, {'detail': 'Kimlik doğrulama gerekli'});
        case '/api/v1/units/':
          return const FakeResponse(200, units);
        default:
          return const FakeResponse(404);
      }
    });

Future<MemoryTokenStorage> pumpApp(
  WidgetTester tester,
  FakeServer server, {
  MemoryTokenStorage? tokens,
}) async {
  final t = tokens ?? MemoryTokenStorage();
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        tokenStorageProvider.overrideWithValue(t),
        apiClientProvider.overrideWith(
          (ref) => ApiClient(
            t,
            baseUrl: 'https://test.local/api/v1',
            adapter: server,
          ),
        ),
      ],
      child: const PitWallApp(),
    ),
  );
  await tester.pumpAndSettle();
  return t;
}

Future<void> fillLogin(WidgetTester tester, String user, String pass) async {
  await tester.enterText(find.byType(TextFormField).at(0), user);
  await tester.enterText(find.byType(TextFormField).at(1), pass);
  await tester.tap(find.text('Giriş yap'));
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('oturum yoksa giriş ekranı açılır', (tester) async {
    await pumpApp(tester, fakeBackend());
    expect(find.text('Giriş yap'), findsOneWidget);
  });

  testWidgets('boş form gönderilmez', (tester) async {
    final server = fakeBackend();
    await pumpApp(tester, server);
    await tester.tap(find.text('Giriş yap'));
    await tester.pumpAndSettle();
    expect(find.text('Zorunlu alan'), findsNWidgets(2));
    expect(server.requests, isEmpty);
  });

  testWidgets('hatalı şifre: mesaj gösterilir, yazılanlar korunur', (
    tester,
  ) async {
    final tokens = await pumpApp(tester, fakeBackend());
    await fillLogin(tester, 'deniz', 'yanlis');
    expect(
      find.text('Verilen kimlik bilgileriyle aktif bir hesap bulunamadı'),
      findsOneWidget,
    );
    // Giriş sırasında form yeniden kurulmadı: kullanıcı adı duruyor.
    expect(find.text('deniz'), findsOneWidget);
    expect(await tokens.readAccess(), isNull);
  });

  testWidgets('giriş → ana ekran: ad, rol, departman, birim, takım', (
    tester,
  ) async {
    await pumpApp(
      tester,
      fakeBackend(
        me: {
          ...sampleMe,
          'unit_id': 30,
          'unit_name': 'Frontend',
          'avatar': 'frog',
        },
      ),
    );
    await fillLogin(tester, 'deniz', 'dogru-sifre');

    expect(find.text('Hoş geldin, Deniz'), findsOneWidget);
    expect(find.text('Deniz Arslan'), findsOneWidget);
    expect(find.text('Genel Kaptan'), findsOneWidget);
    // Frontend → Web → Yazılım Departmanı: en üst birim departmandır.
    expect(find.text('Yazılım Departmanı'), findsOneWidget);
    expect(find.text('Frontend'), findsOneWidget);
    expect(find.text('1.5 Adana Formula Student'), findsOneWidget);

    // Hazır avatar görseli kullanılır.
    final avatar = tester.widget<CircleAvatar>(find.byType(CircleAvatar));
    expect(
      (avatar.foregroundImage as AssetImage).assetName,
      'assets/avatars/avatar_frog.png',
    );
  });

  testWidgets('kayıtlı oturumla açılış doğrudan ana ekrana gider; çıkış', (
    tester,
  ) async {
    final tokens = MemoryTokenStorage();
    await tokens.save(access: 'A1', refresh: 'R1');
    await pumpApp(tester, fakeBackend(), tokens: tokens);
    expect(find.text('Hoş geldin, Deniz'), findsOneWidget);
    // Birim zaten departman: ayrı "Birim" satırı yok.
    expect(find.text('Birim'), findsNothing);

    await tester.tap(find.byTooltip('Çıkış yap'));
    await tester.pumpAndSettle();
    expect(find.text('Giriş yap'), findsOneWidget);
    expect(await tokens.readAccess(), isNull);
  });

  testWidgets('geçersiz kayıtlı oturum giriş ekranına düşer', (tester) async {
    final tokens = MemoryTokenStorage();
    await tokens.save(access: 'ESKI', refresh: 'ESKI');
    await pumpApp(
      tester,
      FakeServer(
        (req, _) => const FakeResponse(401, {'detail': 'Token geçersiz'}),
      ),
      tokens: tokens,
    );
    expect(find.text('Giriş yap'), findsOneWidget);
    expect(await tokens.readAccess(), isNull);
  });

  group('avatar ve departman yardımcıları', () {
    test('resolveAvatar', () {
      expect(resolveAvatar(null), isNull);
      expect(resolveAvatar('  '), isNull);
      expect(resolveAvatar('bilinmeyen'), isNull);
      expect(
        (resolveAvatar('red') as AssetImage).assetName,
        'assets/avatars/avatar_red.png',
      );
      // 1x1 şeffaf PNG
      const png =
          'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
      expect(resolveAvatar(png), isA<MemoryImage>());
      expect(resolveAvatar('data:text/html;base64,PGI+'), isNull);
    });

    test('departmentOf alt birimden departmana çıkar', () {
      final list = units.map(Unit.fromJson).toList();
      expect(departmentOf(30, list)?.name, 'Yazılım Departmanı');
      expect(departmentOf(13, list)?.name, 'Yazılım Departmanı');
      expect(departmentOf(null, list), isNull);
      expect(departmentOf(99, list), isNull);
    });
  });
}
