import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'core/network/api_exception.dart';
import 'core/theme/app_theme.dart';
import 'features/auth/auth_controller.dart';
import 'features/auth/login_screen.dart';
import 'features/home/home_screen.dart';

class PitWallApp extends StatelessWidget {
  const PitWallApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'PitWall',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.light,
      darkTheme: AppTheme.dark,
      home: const AuthGate(),
    );
  }
}

/// Oturuma göre giriş ekranı ya da ana ekran.
class AuthGate extends ConsumerWidget {
  const AuthGate({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final auth = ref.watch(authControllerProvider);
    final user = auth.value;

    if (user != null) return HomeScreen(user: user);

    // Açılışta kayıtlı oturum kontrol edilirken.
    if (auth.isLoading && !auth.hasValue) {
      return const Scaffold(body: Center(child: CircularProgressIndicator()));
    }

    // Kayıtlı oturum var ama sunucuya ulaşılamadı: oturumu silmeden tekrar dene.
    if (auth.hasError && !auth.hasValue) {
      return _ConnectionError(error: auth.error!);
    }

    return const LoginScreen();
  }
}

class _ConnectionError extends ConsumerWidget {
  const _ConnectionError({required this.error});
  final Object error;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final notifier = ref.read(authControllerProvider.notifier);
    return Scaffold(
      body: Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(Icons.cloud_off, size: 40),
              const SizedBox(height: 12),
              Text(apiErrorMessage(error), textAlign: TextAlign.center),
              const SizedBox(height: 16),
              FilledButton(
                onPressed: notifier.retry,
                child: const Text('Tekrar dene'),
              ),
              TextButton(
                onPressed: notifier.logout,
                child: const Text('Çıkış yap'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
