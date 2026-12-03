import 'package:dio/dio.dart';

/// API hatasının kullanıcıya gösterilecek Türkçe karşılığı.
///
/// DRF hata biçimleri: `{"detail": ".."}`, `["..."]`, `{"alan": [".."]}`.
String apiErrorMessage(Object error) {
  if (error is DioException) {
    final data = error.response?.data;
    if (data is Map) {
      final msg = data['detail'] ?? data['error'];
      if (msg is String) return msg;
      for (final v in data.values) {
        if (v is List && v.isNotEmpty && v.first is String) {
          return v.first as String;
        }
        if (v is String) return v;
      }
    }
    if (data is List && data.isNotEmpty && data.first is String) {
      return data.first as String;
    }
    switch (error.type) {
      case DioExceptionType.connectionError:
      case DioExceptionType.connectionTimeout:
        return 'Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edin.';
      case DioExceptionType.receiveTimeout:
        return 'Sunucu yanıt vermedi, lütfen tekrar deneyin.';
      default:
        break;
    }
    if (error.response?.statusCode == 403) {
      return 'Bu işlem için yetkiniz yok.';
    }
  }
  return 'API isteği başarısız oldu.';
}
