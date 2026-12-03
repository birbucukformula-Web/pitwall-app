import 'json.dart';

/// Rol matrisi (README · Faz 2): captain / lead / member.
enum UserRole {
  captain,
  lead,
  member;

  static UserRole parse(Object? v) => UserRole.values.firstWhere(
    (r) => r.name == v,
    orElse: () => UserRole.member,
  );
}

class Organization {
  const Organization({
    required this.id,
    required this.name,
    required this.slug,
    this.season,
    this.raceDate,
  });

  final int id;
  final String name;
  final String slug;
  final String? season;
  final DateTime? raceDate;

  factory Organization.fromJson(Map<String, dynamic> j) => Organization(
    id: asInt(j['id'])!,
    name: j['name'] as String? ?? '',
    slug: j['slug'] as String? ?? '',
    season: j['season'] as String?,
    raceDate: asDate(j['race_date']),
  );
}

/// `GET /auth/me/`: kullanıcı, organizasyon, rol, birim ve erişilebilir
/// birimler.
class AppUser {
  const AppUser({
    required this.id,
    required this.username,
    required this.email,
    required this.firstName,
    required this.lastName,
    required this.role,
    this.organization,
    this.unitId,
    this.unitName,
    this.accessibleUnitIds = const [],
    this.writableUnitIds = const [],
  });

  final int id;
  final String username;
  final String email;
  final String firstName;
  final String lastName;
  final UserRole role;
  final Organization? organization;
  final int? unitId;
  final String? unitName;
  final List<int> accessibleUnitIds;
  final List<int> writableUnitIds;

  String get fullName {
    final n = '$firstName $lastName'.trim();
    return n.isEmpty ? username : n;
  }

  /// Sözleşme: görev oluşturma/silme yalnızca captain ve lead.
  bool get canManageTasks => role != UserRole.member;

  factory AppUser.fromJson(Map<String, dynamic> j) => AppUser(
    id: asInt(j['id'])!,
    username: j['username'] as String? ?? '',
    email: j['email'] as String? ?? '',
    firstName: j['first_name'] as String? ?? '',
    lastName: j['last_name'] as String? ?? '',
    role: UserRole.parse(j['role']),
    organization: j['organization'] is Map
        ? Organization.fromJson(j['organization'] as Map<String, dynamic>)
        : null,
    unitId: asInt(j['unit_id']),
    unitName: j['unit_name'] as String?,
    accessibleUnitIds: asIntList(j['accessible_unit_ids']),
    writableUnitIds: asIntList(j['writable_unit_ids']),
  );
}

/// `POST /auth/login/` ve `/auth/refresh/` yanıtı.
class AuthTokens {
  const AuthTokens({required this.access, this.refresh});
  final String access;
  final String? refresh;

  factory AuthTokens.fromJson(Map<String, dynamic> j) => AuthTokens(
    access: j['access'] as String,
    refresh: j['refresh'] as String?,
  );
}
