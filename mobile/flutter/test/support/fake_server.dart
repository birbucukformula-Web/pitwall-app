import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';

/// Ağ olmadan API'yi test etmek için sahte HTTP bağdaştırıcısı.
/// Gelen istekleri kaydeder, yanıtı [handler] belirler.
class FakeServer implements HttpClientAdapter {
  FakeServer(this.handler);

  final FakeResponse Function(RequestOptions req, Object? body) handler;
  final List<RecordedRequest> requests = [];

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    Object? body;
    if (requestStream != null) {
      final bytes = await requestStream.expand((c) => c).toList();
      final text = utf8.decode(bytes);
      body = text.isEmpty ? null : jsonDecode(text);
    }
    requests.add(
      RecordedRequest(
        method: options.method,
        path: options.uri.path,
        query: options.uri.queryParameters,
        headers: Map.of(options.headers),
        body: body,
      ),
    );
    final r = handler(options, body);
    return ResponseBody.fromString(
      r.body == null ? '' : jsonEncode(r.body),
      r.status,
      headers: {
        Headers.contentTypeHeader: [Headers.jsonContentType],
      },
    );
  }

  @override
  void close({bool force = false}) {}
}

class FakeResponse {
  const FakeResponse(this.status, [this.body]);
  final int status;
  final Object? body;
}

class RecordedRequest {
  const RecordedRequest({
    required this.method,
    required this.path,
    required this.query,
    required this.headers,
    required this.body,
  });

  final String method;
  final String path;
  final Map<String, String> query;
  final Map<String, dynamic> headers;
  final Object? body;

  String? get auth => headers['Authorization'] as String?;

  @override
  String toString() => '$method $path $query';
}

/// Canlı API'den alınmış biçimde örnek yanıtlar.
const sampleTask = {
  'id': 2,
  'organization': 1,
  'unit': {
    'id': 13,
    'name': 'Yazılım Departmanı',
    'code': 'YZL',
    'color': '#3b82f6',
  },
  'project': null,
  'title': 'Yazılım Departmanı Haftalık Toplantısı',
  'description': 'Tüm ekiplerin katılımıyla genel değerlendirme.',
  'status': 'todo',
  'priority': 'medium',
  'assignees': [
    {'id': 1, 'name': 'Necdet Özdemir', 'initials': 'NÖ'},
  ],
  'subtasks': [],
  'order': 0.0,
  'start_date': null,
  'due_date': '2026-12-10',
  'created_at': '2026-11-24T13:54:49.240758+03:00',
  'updated_at': '2026-11-24T13:54:49.240758+03:00',
};

const sampleMe = {
  'id': 1,
  'username': 'kaptan',
  'email': 'kaptan@example.com',
  'first_name': 'Deniz',
  'last_name': 'Arslan',
  'role': 'captain',
  'is_active': true,
  'organization': {
    'id': 1,
    'name': '1.5 Adana Formula Student',
    'slug': '1-5-adana',
    'season': '2026',
    'race_date': '2026-09-22',
  },
  'unit_id': 13,
  'unit_name': 'Yazılım Departmanı',
  'avatar': null,
  'accessible_unit_ids': [13, 14, 15],
  'writable_unit_ids': [13, 14, 15],
  'can_comment_all_units': true,
};
