import 'package:flutter/material.dart';

/// Web'deki hazır avatarlar (`frontend/src/utils/avatar.ts`).
const presetAvatarIds = {
  'red',
  'blue',
  'black',
  'frog',
  'pink',
  'purple',
  'yellow',
  'orange',
  'white',
};

/// `avatar` alanını görsele çevirir; web'deki `resolveAvatarSrc` karşılığı.
/// - Hazır kimlik (`frog`) → `assets/avatars/avatar_frog.png`
/// - `data:image/png|jpeg|jpg|webp;base64,...` → bellekten görsel
/// - Boş/tanınmayan → null (baş harfler gösterilir)
ImageProvider? resolveAvatar(String? avatar) {
  final v = avatar?.trim() ?? '';
  if (v.isEmpty) return null;
  if (presetAvatarIds.contains(v)) {
    return AssetImage('assets/avatars/avatar_$v.png');
  }
  final isDataImage = RegExp(r'^data:image/(png|jpeg|jpg|webp);base64,')
      .hasMatch(v);
  if (isDataImage) {
    try {
      return MemoryImage(UriData.parse(v).contentAsBytes());
    } catch (_) {
      return null;
    }
  }
  return null;
}

/// Profil fotoğrafı ya da baş harfli yuvarlak avatar.
class UserAvatar extends StatelessWidget {
  const UserAvatar({
    super.key,
    required this.initials,
    this.avatar,
    this.size = 40,
  });

  final String initials;
  final String? avatar;
  final double size;

  @override
  Widget build(BuildContext context) {
    final image = resolveAvatar(avatar);
    final scheme = Theme.of(context).colorScheme;
    return CircleAvatar(
      radius: size / 2,
      backgroundColor: scheme.primary,
      foregroundImage: image,
      // Görsel yüklenemezse baş harfler görünür.
      onForegroundImageError: image == null ? null : (_, _) {},
      child: Text(
        initials,
        style: TextStyle(
          color: scheme.onPrimary,
          fontWeight: FontWeight.w700,
          fontSize: size * 0.36,
        ),
      ),
    );
  }
}
