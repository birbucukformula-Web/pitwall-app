/// Derleme zamanı ayarları.
///
/// Varsayılan: canlı backend (Render, Frankfurt).
/// Yerel backend ile çalıştırmak için:
///   flutter run --dart-define=API_URL=http://localhost:8000/api/v1
/// Android emülatöründe bilgisayarın localhost'u `10.0.2.2`'dir.
class Env {
  const Env._();

  static const String apiUrl = String.fromEnvironment(
    'API_URL',
    defaultValue: 'https://pitwall-app.onrender.com/api/v1',
  );
}
