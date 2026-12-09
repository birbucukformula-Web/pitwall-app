from django.test import TestCase
from django.core.exceptions import ValidationError
from apps.organizations.models import Organization, Unit


class UnitHierarchyTest(TestCase):
    """
    F2-Adım 2: get_descendant_ids() ve döngü koruma testi.
    Ağaç:
        Yazılım (kök)
        ├── Web
        └── Gömülü
            ├── Gömülü_teknofest
            └── Gömülü_FSAE
    """

    def setUp(self):
        self.org = Organization.objects.create(name="Test Takımı", slug="test")

        self.yazilim = Unit.objects.create(
            organization=self.org, name="Yazılım", parent=None
        )
        self.web = Unit.objects.create(
            organization=self.org, name="Web", parent=self.yazilim
        )
        self.gomulu = Unit.objects.create(
            organization=self.org, name="Gömülü", parent=self.yazilim
        )
        self.teknofest = Unit.objects.create(
            organization=self.org, name="Gömülü_teknofest", parent=self.gomulu
        )
        self.fsae = Unit.objects.create(
            organization=self.org, name="Gömülü_FSAE", parent=self.gomulu
        )

    # --- get_descendant_ids ---

    def test_kok_tum_agaci_doner(self):
        """Kök birim tüm alt ağacı (kendisi dahil) döndürmeli."""
        ids = self.yazilim.get_descendant_ids()
        beklenen = {
            self.yazilim.pk,
            self.web.pk,
            self.gomulu.pk,
            self.teknofest.pk,
            self.fsae.pk,
        }
        self.assertEqual(set(ids), beklenen)

    def test_ara_birim_kendi_alt_agacini_doner(self):
        """Ara birim (Gömülü) sadece kendi alt ağacını döndürmeli."""
        ids = self.gomulu.get_descendant_ids()
        beklenen = {self.gomulu.pk, self.teknofest.pk, self.fsae.pk}
        self.assertEqual(set(ids), beklenen)

    def test_yaprak_sadece_kendini_doner(self):
        """Çocuğu olmayan birim yalnızca kendini döndürmeli."""
        ids = self.fsae.get_descendant_ids()
        self.assertEqual(ids, [self.fsae.pk])

    def test_kok_ust_birim_dahil_edilmez(self):
        """Web birimi; Yazılım'ı (üst) kapsamamalı."""
        ids = self.web.get_descendant_ids()
        self.assertNotIn(self.yazilim.pk, ids)

    # --- Döngü koruması (clean) ---

    def test_dongu_korumasi_kendi_alt_birimi(self):
        """Bir birim kendi alt birimini parent yapamaz."""
        self.yazilim.parent = self.web  # Web, Yazılım'ın çocuğu
        with self.assertRaises(ValidationError):
            self.yazilim.clean()

    def test_dongu_korumasi_ikinci_derece(self):
        """İkinci derece döngü de engellenmeli."""
        self.yazilim.parent = self.teknofest
        with self.assertRaises(ValidationError):
            self.yazilim.clean()

    def test_gecerli_parent_degisimi_hata_vermez(self):
        """Geçerli bir parent atama ValidationError fırlatmamalı."""
        yeni_birim = Unit.objects.create(
            organization=self.org, name="Bağımsız", parent=None
        )
        yeni_birim.parent = self.yazilim
        yeni_birim.clean()  # hata fırlatmamalı


class UnitAPIPermissionTest(TestCase):
    def setUp(self):
        from rest_framework.test import APIClient
        from django.contrib.auth import get_user_model
        User = get_user_model()

        self.client = APIClient()
        self.org = Organization.objects.create(name="Formula Org", slug="formula-org")
        self.captain = User.objects.create_user(
            username="captain",
            email="cap@pitwall.app",
            password="pitwall123",
            role="captain",
            organization=self.org
        )
        self.member = User.objects.create_user(
            username="member",
            email="mem@pitwall.app",
            password="pitwall123",
            role="member",
            organization=self.org
        )
        self.parent_unit = Unit.objects.create(name="Parent Unit", organization=self.org)
        self.child_unit = Unit.objects.create(name="Child Unit", organization=self.org, parent=self.parent_unit)

    def test_captain_can_create_unit(self):
        self.client.force_authenticate(user=self.captain)
        res = self.client.post('/api/v1/units/', {
            'name': 'Yeni Departman',
            'code': 'YD',
            'color': '#ff0000'
        })
        self.assertEqual(res.status_code, 201)
        self.assertTrue(Unit.objects.filter(name='Yeni Departman').exists())

    def test_member_cannot_create_unit(self):
        self.client.force_authenticate(user=self.member)
        res = self.client.post('/api/v1/units/', {
            'name': 'Yetkisiz Departman'
        })
        self.assertEqual(res.status_code, 403)

    def test_unit_cannot_be_deleted_if_has_children(self):
        self.client.force_authenticate(user=self.captain)
        res = self.client.delete(f'/api/v1/units/{self.parent_unit.id}/')
        self.assertEqual(res.status_code, 400)
        self.assertTrue(Unit.objects.filter(id=self.parent_unit.id).exists())

    def test_unit_serializer_cycle_validation(self):
        self.client.force_authenticate(user=self.captain)
        # parent_unit'in üst birimini child_unit yapmayı dene (döngü)
        res = self.client.patch(f'/api/v1/units/{self.parent_unit.id}/', {
            'parent': self.child_unit.id
        })
        self.assertEqual(res.status_code, 400)

    def test_units_scope_all_returns_all_org_units_readonly(self):
        other_unit = Unit.objects.create(name="Mekanik", organization=self.org)
        other_org = Organization.objects.create(name="Başka Takım", slug="baska")
        foreign_unit = Unit.objects.create(name="Dış Birim", organization=other_org)

        self.member.unit = self.child_unit
        self.member.save()
        self.client.force_authenticate(user=self.member)

        # Varsayılan /units/ yalnızca kendi yolunu (parent_unit, child_unit) döner
        own_res = self.client.get('/api/v1/units/')
        self.assertEqual(own_res.status_code, 200)
        own_names = [u['name'] for u in own_res.data]
        self.assertIn('Child Unit', own_names)
        self.assertNotIn('Mekanik', own_names)

        # ?scope=all organizasyondaki tüm birimleri döner, başka organizasyonu sızdırmaz
        all_res = self.client.get('/api/v1/units/?scope=all')
        self.assertEqual(all_res.status_code, 200)
        all_names = [u['name'] for u in all_res.data]
        self.assertIn('Mekanik', all_names)
        self.assertNotIn(foreign_unit.name, all_names)

        # Captain başka organizasyona ait bir birimi parent olarak atayamaz (400)
        self.client.force_authenticate(user=self.captain)
        cross_parent = self.client.post('/api/v1/units/', {
            'name': 'Yeni Alt Birim',
            'parent': foreign_unit.id,
        })
        self.assertEqual(cross_parent.status_code, 400)

    def test_unit_delete_transfer_and_force_delete_and_serializer_counts(self):
        from apps.tasks.models import Task
        from django.contrib.auth import get_user_model
        User = get_user_model()

        grandchild = Unit.objects.create(name="Grandchild", organization=self.org, parent=self.child_unit)
        done_task = Task.objects.create(
            organization=self.org,
            unit=self.child_unit,
            title="Bitmiş görev",
            status=Task.Status.DONE,
        )
        child_task = Task.objects.create(
            organization=self.org,
            unit=grandchild,
            title="Alt birim görevi",
            status=Task.Status.TODO,
        )
        self.member.unit = self.child_unit
        self.member.save(update_fields=['unit'])

        self.client.force_authenticate(user=self.captain)

        # 1. Serializer bitmiş görev olsa bile total_task_count ve child_unit_count dönmeli
        detail_res = self.client.get(f'/api/v1/units/{self.child_unit.id}/')
        self.assertEqual(detail_res.status_code, 200)
        self.assertEqual(detail_res.data['task_count'], 0)
        self.assertEqual(detail_res.data['total_task_count'], 1)
        self.assertEqual(detail_res.data['child_unit_count'], 1)

        # 2. Geçersiz kombinasyon / kendine veya alt birime taşıma 400 dönmeli
        self.assertEqual(
            self.client.delete(
                f'/api/v1/units/{self.child_unit.id}/?transfer_to={self.parent_unit.id}&force=true'
            ).status_code,
            400,
        )
        self.assertEqual(
            self.client.delete(
                f'/api/v1/units/{self.child_unit.id}/?transfer_to={grandchild.id}'
            ).status_code,
            400,
        )

        # 3. transfer_to ile silme: görev, alt birim ve üye üst birime taşınmalı
        transfer_res = self.client.delete(
            f'/api/v1/units/{self.child_unit.id}/?transfer_to={self.parent_unit.id}'
        )
        self.assertEqual(transfer_res.status_code, 204)
        self.assertFalse(Unit.objects.filter(pk=self.child_unit.id).exists())

        done_task.refresh_from_db()
        grandchild.refresh_from_db()
        self.member.refresh_from_db()
        self.assertEqual(done_task.unit_id, self.parent_unit.id)
        self.assertEqual(grandchild.parent_id, self.parent_unit.id)
        self.assertEqual(self.member.unit_id, self.parent_unit.id)

        # 4. force=true ile silme: birim, alt birimleri ve görevler silinmeli; üye korunmalı
        force_res = self.client.delete(f'/api/v1/units/{self.parent_unit.id}/?force=true')
        self.assertEqual(force_res.status_code, 204)
        self.assertFalse(Unit.objects.filter(pk=self.parent_unit.id).exists())
        self.assertFalse(Unit.objects.filter(pk=grandchild.id).exists())
        self.assertFalse(Task.objects.filter(pk=done_task.id).exists())
        self.assertFalse(Task.objects.filter(pk=child_task.id).exists())
        self.member.refresh_from_db()
        self.assertTrue(User.objects.filter(pk=self.member.id).exists())
        self.assertIsNone(self.member.unit)

    def test_organization_get_allowed_for_members_and_put_patch_restricted_to_captain(self):
        # 1. Üye organizasyonu GET ile okuyabilir ama PUT/PATCH yapamaz (403)
        self.client.force_authenticate(user=self.member)
        self.assertEqual(self.client.get(f'/api/v1/organizations/{self.org.id}/').status_code, 200)
        self.assertEqual(
            self.client.put(
                f'/api/v1/organizations/{self.org.id}/',
                {'name': 'Değişmiş Takım', 'slug': 'formula-org'},
                format='json',
            ).status_code,
            403,
        )
        self.assertEqual(
            self.client.patch(
                f'/api/v1/organizations/{self.org.id}/',
                {'name': 'Değişmiş Takım'},
                format='json',
            ).status_code,
            403,
        )

        # 2. Captain PUT/PATCH yapabilir
        self.client.force_authenticate(user=self.captain)
        cap_put = self.client.put(
            f'/api/v1/organizations/{self.org.id}/',
            {'name': '1.5 Adana Güncel', 'slug': 'formula-org', 'season': '2026'},
            format='json',
        )
        self.assertEqual(cap_put.status_code, 200)
        self.assertEqual(cap_put.data['name'], '1.5 Adana Güncel')


