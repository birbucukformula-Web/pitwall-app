import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/widgets/user_avatar.dart';
import '../../data/models/organization_models.dart';
import '../../data/models/user.dart';
import '../../data/providers.dart';
import '../auth/auth_controller.dart';

/// Giriş sonrası ana ekran: kullanıcının profil fotoğrafı, adı, rolü,
/// departmanı / birimi ve takımı.
class HomeScreen extends ConsumerWidget {
  const HomeScreen({super.key, required this.user});

  final AppUser user;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final text = Theme.of(context).textTheme;
    final units = ref.watch(unitsProvider);

    // Birim bir alt birimse (ör. Web) departmanı (ör. Yazılım) bul.
    final department = departmentOf(user.unitId, units.value ?? const []);
    final isSubUnit = department != null && department.id != user.unitId;

    return Scaffold(
      appBar: AppBar(
        title: const Text('PitWall'),
        actions: [
          IconButton(
            tooltip: 'Çıkış yap',
            icon: const Icon(Icons.logout),
            onPressed: () => ref.read(authControllerProvider.notifier).logout(),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: () async {
          ref.invalidate(unitsProvider);
          await ref.read(authControllerProvider.notifier).retry();
        },
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            Center(
              child: UserAvatar(
                initials: user.initials,
                avatar: user.avatar,
                size: 96,
              ),
            ),
            const SizedBox(height: 16),
            Text(
              'Hoş geldin, ${user.firstName.isEmpty ? user.username : user.firstName}',
              textAlign: TextAlign.center,
              style: text.headlineSmall?.copyWith(fontWeight: FontWeight.w700),
            ),
            const SizedBox(height: 4),
            Text(
              user.fullName,
              textAlign: TextAlign.center,
              style: text.bodyLarge,
            ),
            const SizedBox(height: 8),
            Center(child: Chip(label: Text(user.role.label))),
            const SizedBox(height: 16),
            Card(
              child: Column(
                children: [
                  _InfoTile(
                    icon: Icons.account_tree_outlined,
                    label: 'Departman',
                    value: user.unitId == null
                        ? 'Atanmamış'
                        : units.isLoading && department == null
                        ? 'Yükleniyor…'
                        : department?.name ?? user.unitName ?? '—',
                  ),
                  if (isSubUnit)
                    _InfoTile(
                      icon: Icons.groups_outlined,
                      label: 'Birim',
                      value: user.unitName ?? '—',
                    ),
                  _InfoTile(
                    icon: Icons.flag_outlined,
                    label: 'Takım',
                    value: user.organization?.name ?? '—',
                  ),
                  if (user.organization?.season != null)
                    _InfoTile(
                      icon: Icons.event_outlined,
                      label: 'Sezon',
                      value: user.organization!.season!,
                    ),
                  _InfoTile(
                    icon: Icons.mail_outline,
                    label: 'E-posta',
                    value: user.email.isEmpty ? '—' : user.email,
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _InfoTile extends StatelessWidget {
  const _InfoTile({
    required this.icon,
    required this.label,
    required this.value,
  });

  final IconData icon;
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) => ListTile(
    leading: Icon(icon),
    title: Text(label),
    trailing: ConstrainedBox(
      constraints: const BoxConstraints(maxWidth: 200),
      child: Text(
        value,
        textAlign: TextAlign.end,
        overflow: TextOverflow.ellipsis,
        style: const TextStyle(fontWeight: FontWeight.w600),
      ),
    ),
  );
}
