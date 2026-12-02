"""
Faz 2+ — Yetki Katmanı
======================
Görünürlük / Yazma / Yorum kuralları (captain / department_lead / lead / member):
  captain         → tüm organizasyon (okuma + yazma + yorum + yönetim)
  department_lead → kendi birimi + alt birimleri (yazma/yönetim); diğer tüm birimlere salt okunur + yorum
  lead            → kendi birimi + alt birimleri (yazma); üst birimler okuma + yorum; diğer dallar salt okunur
  member          → kendi yolu (durum güncelleme + yorum); diğer dallar salt okunur (yorumsuz)

Yardımcı fonksiyonlar `Unit.get_visible_unit_ids()` ve
`Unit.get_descendant_ids()` metodlarına dayanır.
"""

from django.db.models import Q
from rest_framework.permissions import BasePermission


def get_visible_unit_ids(user):
    """
    Kullanıcının varsayılan olarak görebileceği (Dashboard / Bildirim / İstatistik) Unit id listesini döner.
    captain         → None (filtre yok, tüm org görünür)
    department_lead → kendi birimi + alt ağaç (subtree)
    lead/member     → unit.get_visible_unit_ids() (ancestors + subtree)
    """
    if user.role == 'captain':
        return None  # None = filtre uygulama

    if user.unit is None:
        return []

    if user.role == 'department_lead':
        return user.unit.get_descendant_ids()

    return user.unit.get_visible_unit_ids()


def get_write_unit_ids(user):
    """
    Kullanıcının görev oluşturabileceği / düzenleyebileceği / silebileceği
    Unit id listesini döner. Yetki yukarıdan aşağıya akar (ancestors yazma almaz).
    captain              → None (filtre yok)
    department_lead/lead → unit.get_descendant_ids() (kendi birimi + alt birimleri)
    member               → []   (görev oluşturma/düzenleme izni yok)
    """
    if user.role == 'captain':
        return None

    if user.role == 'member':
        return []

    if user.unit is None:
        return []

    return user.unit.get_descendant_ids()


def user_can_write_task(user, task):
    """
    Verilen görevi bu kullanıcının yazıp yazamayacağını döner.
    Görevin unit'i yoksa (unit=None) sadece captain yazabilir.
    """
    write_ids = get_write_unit_ids(user)

    if write_ids is None:
        return True  # captain

    if not write_ids:
        return False  # member

    if task.unit_id is None:
        return False  # unit'siz göreve lead de yazamaz

    return task.unit_id in write_ids


def user_can_access_task_unit(user, task):
    """
    Kullanıcının görevin ait olduğu birime erişim yetkisi olup olmadığını döner.
    Erişim sahibi olunmayan birimlerden yorum veya görev bildirimi gitmesini engeller.
    """
    if (
        not user
        or not getattr(user, 'is_authenticated', False)
        or not getattr(user, 'is_active', False)
    ):
        return False

    if not task or not getattr(user, 'organization_id', None) or user.organization_id != task.organization_id:
        return False

    visible_ids = get_visible_unit_ids(user)
    if visible_ids is None:
        return True  # captain

    if task.unit_id is None:
        return True  # birimsiz genel görev (org içi)

    return task.unit_id in visible_ids


def user_can_comment_task(user, task):
    """
    Kullanıcının göreve yorum yapıp yapamayacağını döner.
    - captain         → aynı organizasyondaki tüm görevler
    - department_lead → aynı organizasyondaki birime bağlı tüm görevler (çapraz yorum yetkisi)
    - lead / member   → kendi erişebildiği görevler
    """
    if (
        not user
        or not getattr(user, 'is_authenticated', False)
        or not getattr(user, 'is_active', False)
    ):
        return False

    if not task or not getattr(user, 'organization_id', None) or user.organization_id != task.organization_id:
        return False

    if user.role == 'captain':
        return True

    if user.role == 'department_lead':
        return task.unit_id is not None

    return user_can_access_task_unit(user, task)


def filter_accessible_notifications(user, queryset):
    """
    Kullanıcının erişim sahibi olmadığı birimlere ait görev bildirimlerini filtreler.
    """
    if (
        not user
        or not getattr(user, 'is_authenticated', False)
        or not getattr(user, 'is_active', False)
    ):
        return queryset.none()

    if not getattr(user, 'organization_id', None):
        return queryset.filter(task__isnull=True)

    visible_ids = get_visible_unit_ids(user)
    if visible_ids is None:
        return queryset.filter(
            Q(task__isnull=True) | Q(task__organization_id=user.organization_id)
        )

    return queryset.filter(
        Q(task__isnull=True)
        | Q(task__organization_id=user.organization_id, task__unit__isnull=True)
        | Q(task__organization_id=user.organization_id, task__unit_id__in=visible_ids)
    )


# ── DRF Permission Sınıfları ──────────────────────────────────────────────────

class IsAuthenticatedOrgMember(BasePermission):
    """
    Giriş yapmış ve bir organizasyona bağlı kullanıcıları kabul eder.
    Temel guard — tüm view'larda kullanılabilir.
    """
    message = "Bu işlem için bir organizasyona bağlı olmanız gerekiyor."

    def has_permission(self, request, view):
        return (
            request.user
            and request.user.is_authenticated
            and hasattr(request.user, 'organization')
            and request.user.organization is not None
        )


class IsCaptain(BasePermission):
    """Yalnızca captain rolündeki kullanıcılara izin verir."""
    message = "Bu işlem için captain yetkisi gerekiyor."

    def has_permission(self, request, view):
        return (
            request.user
            and request.user.is_authenticated
            and getattr(request.user, 'role', None) == 'captain'
        )


class IsLeadOrCaptain(BasePermission):
    """lead, department_lead veya captain rolündeki kullanıcılara izin verir."""
    message = "Bu işlem için en az birim kaptanı yetkisi gerekiyor."

    def has_permission(self, request, view):
        return (
            request.user
            and request.user.is_authenticated
            and getattr(request.user, 'role', None) in ('captain', 'department_lead', 'lead')
        )
