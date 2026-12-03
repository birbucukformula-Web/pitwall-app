import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/config/env.dart';
import '../../core/network/api_exception.dart';
import '../../data/providers.dart';

/// İskelet ekranı: uygulamanın ayağa kalktığını ve API'ye ulaşıldığını
/// gösterir. Gerçek ekranlar `features/` altındaki klasörlere eklenecek.
class HomeScreen extends ConsumerWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final health = ref.watch(healthProvider);
    final text = Theme.of(context).textTheme;

    return Scaffold(
      appBar: AppBar(title: const Text('PitWall')),
      body: Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text('Mobil proje iskeleti', style: text.titleLarge),
              const SizedBox(height: 8),
              Text(
                Env.apiUrl,
                style: text.bodySmall,
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 24),
              health.when(
                loading: () => const CircularProgressIndicator(),
                error: (e, _) => Column(
                  children: [
                    const Icon(Icons.cloud_off, size: 32),
                    const SizedBox(height: 8),
                    Text(apiErrorMessage(e), textAlign: TextAlign.center),
                    TextButton(
                      onPressed: () => ref.invalidate(healthProvider),
                      child: const Text('Tekrar dene'),
                    ),
                  ],
                ),
                data: (h) => Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(
                      h.isHealthy ? Icons.check_circle : Icons.error,
                      color: h.isHealthy ? Colors.green : Colors.red,
                    ),
                    const SizedBox(width: 8),
                    Text(
                      h.isHealthy
                          ? 'Sunucu çalışıyor'
                          : 'Sunucu sorunlu: ${h.status}',
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
