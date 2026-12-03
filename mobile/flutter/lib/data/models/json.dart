/// JSON okuma yardımcıları. Backend bazı sayaçları (ör. `member_count`)
/// şemada metin, yanıtta sayı olarak döndürebiliyor; ikisini de kabul et.
int? asInt(Object? v) => switch (v) {
  int i => i,
  num n => n.toInt(),
  String s => int.tryParse(s),
  _ => null,
};

double asDouble(Object? v) => switch (v) {
  num n => n.toDouble(),
  String s => double.tryParse(s) ?? 0,
  _ => 0,
};

DateTime? asDate(Object? v) => v is String ? DateTime.tryParse(v) : null;

List<int> asIntList(Object? v) =>
    v is List ? v.map(asInt).whereType<int>().toList() : const [];

/// `2026-11-30` biçimi (görev tarihleri için).
String? toApiDate(DateTime? d) => d == null
    ? null
    : '${d.year.toString().padLeft(4, '0')}-'
          '${d.month.toString().padLeft(2, '0')}-'
          '${d.day.toString().padLeft(2, '0')}';
