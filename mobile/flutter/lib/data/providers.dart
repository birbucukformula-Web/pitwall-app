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

/// `GET /units/` — kullanıcının departmanını bulmak için de kullanılır.
final unitsProvider = FutureProvider<List<Unit>>(
  (ref) => ref.watch(pitwallApiProvider).units(),
);
