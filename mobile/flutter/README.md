# PitWall Mobil (Flutter)

Android + iOS proje iskeleti ve API katmanı. Ekranlar henüz yok; `features/`
altındaki klasörlere eklenecek.

## Çalıştırma

```bash
flutter pub get
flutter run                     # canlı API: https://pitwall-app.onrender.com/api/v1
flutter run --dart-define=API_URL=http://localhost:8000/api/v1   # yerel backend
```

Android emülatöründe bilgisayarın `localhost`'u `10.0.2.2`'dir.

## Klasör yapısı

```
lib/
├── main.dart, app.dart
├── core/
│   ├── config/env.dart          # API_URL (varsayılan: Render)
│   ├── network/api_client.dart  # Dio + Bearer token + 401'de sessiz yenileme
│   ├── network/api_exception.dart  # API hatası → Türkçe mesaj
│   ├── storage/token_storage.dart  # Keychain / Keystore
│   └── theme/app_theme.dart
├── data/
│   ├── models/                  # Task, Unit, Project, Member, Activity, AppUser…
│   ├── pitwall_api.dart         # API sözleşmesindeki her uç için bir metot
│   └── providers.dart           # Riverpod sağlayıcıları
└── features/                    # auth, home, tasks, units, projects, team, profile
```

## API

`PitwallApi`, `docs/API.md` sözleşmesini karşılar: `health`, `login`, `me`,
`units`, `projects`, `members`, `tasks` (filtreli), `createTask`, `updateTask`,
`deleteTask`, `activities`, `addComment`, `summary`. Token yenileme
(`/auth/refresh/`) istemci içinde otomatik yapılır.

## Testler

```bash
flutter test --exclude-tags live   # modeller + sahte sunucuyla API (ağ gerekmez)
flutter test --tags live           # canlı Render API'ye duman testi
```
