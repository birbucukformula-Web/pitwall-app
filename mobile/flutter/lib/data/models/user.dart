import 'json.dart';

/// Roller backend'deki `User.Role` ile aynı.
enum UserRole {
  captain('captain', 'Genel Kaptan'),
  departmentLead('department_lead', 'Departman Kaptanı'),
  lead('lead', 'Birim Kaptanı'),
  member('member', 'Üye');

  const UserRole(this.code, this.label);
  final String code;
  final String label;

  static UserRole parse(Object? v) => UserRole.values.firstWhere(
    (r) => r.code == v,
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
    this.avatar,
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

  /// Hazır avatar kimliği (`red`, `frog`…) veya `data:image/...;base64,...`
  /// biçiminde yüklenmiş fotoğraf. Boşsa baş harfler gösterilir.
  final String? avatar;
  final List<int> accessibleUnitIds;
  final List<int> writableUnitIds;

  String get fullName {
    final n = '$firstName $lastName'.trim();
    return n.isEmpty ? username : n;
  }

  String get initials {
    final a = firstName.trim().isEmpty ? '' : firstName.trim()[0];
    final b = lastName.trim().isEmpty ? '' : lastName.trim()[0];
    final s = a + b;
    if (s.isNotEmpty) return s.toUpperCase();
    return username.isEmpty ? '?' : username[0].toUpperCase();
  }

  /// Sözleşme: görev oluşturma/silme yalnızca kaptanlar (üye hariç).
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
    avatar: j['avatar'] as String?,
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
