import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/network/api_client.dart';
import '../core/storage/token_storage.dart';
import 'models/organization_models.dart';
import 'pitwall_api.dart';

final tokenStorageProvider = Provider<TokenStorage>(
  (ref) => SecureTokenStorage(),
);

final apiClientProvider = Provider<ApiClient>(
  (ref) => ApiClient(ref.watch(tokenStorageProvider)),
);

final pitwallApiProvider = Provider<PitwallApi>(
  (ref) =>
      PitwallApi(ref.watch(apiClientProvider), ref.watch(tokenStorageProvider)),
);

/// Sunucu sağlık durumu (iskelet ekranında gösterilir).
final healthProvider = FutureProvider<HealthStatus>(
  (ref) => ref.watch(pitwallApiProvider).health(),
);
