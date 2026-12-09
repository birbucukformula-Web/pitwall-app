from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework import status
from apps.accounts.models import User
from apps.organizations.models import Organization, Project, Unit
from apps.tasks.models import Task


class TaskAPITests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.org = Organization.objects.create(name="1.5 Adana Temren", slug="1-5-adana")
        self.unit = Unit.objects.create(name="Yazılım Ekibi", code="YZL", organization=self.org)
        self.user = User.objects.create_user(
            username="testuser",
            email="test@pitwall.app",
            password="pitwall123",
            organization=self.org,
            role='captain',   # captain → yazma yetkisi var
            unit=self.unit,
        )
        self.client.force_authenticate(user=self.user)
        self.project = Project.objects.create(name="Telemetri Sistemi", organization=self.org)


    def test_create_and_list_task_with_priority(self):
        response = self.client.post('/api/v1/tasks/', {
            'title': 'Test Görevi',
            'description': 'Açıklama',
            'status': 'todo',
            'priority': 'high',
            'unit': self.unit.id,
            'project': self.project.id,
            'due_date': '2026-10-01'
        })
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['priority'], 'high')
        self.assertEqual(response.data['unit']['name'], 'Yazılım Ekibi')
        self.assertEqual(response.data['project']['name'], 'Telemetri Sistemi')

        list_response = self.client.get('/api/v1/tasks/')
        self.assertEqual(list_response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(list_response.data), 1)

    def test_project_create_without_organization_in_payload(self):
        # Verifies read_only_fields = ['organization'] fix
        response = self.client.post('/api/v1/projects/', {
            'name': 'Yeni Proje',
            'description': 'Açıklama',
            'color': '#ff0000'
        })
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['name'], 'Yeni Proje')

    def test_stats_summary(self):
        Task.objects.create(
            organization=self.org,
            title="Görev 1",
            status=Task.Status.TODO,
            priority=Task.Priority.HIGH
        )
        response = self.client.get('/api/v1/stats/summary/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['total'], 1)
        self.assertEqual(response.data['todo'], 1)

    def test_task_notification_link_generation(self):
        """Sinyaller birimli görevlerde /projects/<unit_id>?task=<task_id>, birimsizlerde /dashboard?task=<task_id> üretir."""
        from apps.accounts.models import Notification
        from apps.tasks.models import TaskActivity

        # 1. Birimli görev
        task_with_unit = Task.objects.create(
            organization=self.org,
            unit=self.unit,
            title="Telemetri Anteni",
            status="todo"
        )
        task_with_unit.assigned_to.add(self.user)
        notif_assigned = Notification.objects.filter(recipient=self.user, task=task_with_unit, type="task_assigned").first()
        self.assertIsNotNone(notif_assigned)
        self.assertEqual(notif_assigned.link, f"/projects/{self.unit.id}?task={task_with_unit.id}")

        # Durum değişikliği
        task_with_unit.status = "in_progress"
        task_with_unit.save()
        notif_status = Notification.objects.filter(recipient=self.user, task=task_with_unit, type="task_updated").first()
        self.assertIsNotNone(notif_status)
        self.assertEqual(notif_status.link, f"/projects/{self.unit.id}?task={task_with_unit.id}")

        # Yorum bildirimi
        other_user = User.objects.create_user(
            username="other_comm", email="comm@pitwall.app", password="pitwall123", organization=self.org
        )
        TaskActivity.objects.create(
            task=task_with_unit,
            user=other_user,
            activity_type=TaskActivity.ActivityType.COMMENT,
            content="Anten montajı yapıldı."
        )
        notif_comment = Notification.objects.filter(recipient=self.user, task=task_with_unit, type="comment").first()
        self.assertIsNotNone(notif_comment)
        self.assertEqual(notif_comment.link, f"/projects/{self.unit.id}?task={task_with_unit.id}")

        # 2. Birimsiz görev fallback: /dashboard?task=<task_id>
        task_no_unit = Task.objects.create(
            organization=self.org,
            unit=None,
            title="Genel Görev",
            status="todo"
        )
        task_no_unit.assigned_to.add(self.user)
        notif_no_unit = Notification.objects.filter(recipient=self.user, task=task_no_unit, type="task_assigned").first()
        self.assertIsNotNone(notif_no_unit)
        self.assertEqual(notif_no_unit.link, f"/dashboard?task={task_no_unit.id}")

class RoleBasedAccessTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.org = Organization.objects.create(name="1.5 Adana Temren", slug="1-5-adana")
        
        # 3 seviyeli ağaç
        self.yazilim = Unit.objects.create(organization=self.org, name="Yazılım", parent=None)
        self.gomulu = Unit.objects.create(organization=self.org, name="Gömülü", parent=self.yazilim)
        self.teknofest = Unit.objects.create(organization=self.org, name="Gömülü_teknofest", parent=self.gomulu)
        
        # Farklı bir ağaç dalı
        self.web = Unit.objects.create(organization=self.org, name="Web", parent=self.yazilim)

        # Kullanıcılar
        self.lead_gomulu = User.objects.create_user(
            username="lead_gomulu", email="lead@pitwall.app", password="pitwall123",
            organization=self.org, role="lead", unit=self.gomulu
        )
        self.member_gomulu = User.objects.create_user(
            username="member_gomulu", email="member@pitwall.app", password="pitwall123",
            organization=self.org, role="member", unit=self.gomulu
        )

        # Görevler
        self.task_yazilim = Task.objects.create(organization=self.org, unit=self.yazilim, title="Yazılım Görevi", status=Task.Status.TODO, priority=Task.Priority.MEDIUM)
        self.task_gomulu = Task.objects.create(organization=self.org, unit=self.gomulu, title="Gömülü Görevi", status=Task.Status.TODO, priority=Task.Priority.MEDIUM)
        self.task_teknofest = Task.objects.create(organization=self.org, unit=self.teknofest, title="Teknofest Görevi", status=Task.Status.TODO, priority=Task.Priority.MEDIUM)
        self.task_web = Task.objects.create(organization=self.org, unit=self.web, title="Web Görevi", status=Task.Status.TODO, priority=Task.Priority.MEDIUM)

    def test_lead_visibility(self):
        """Lead sadece kendi birimini, alt birimlerini ve üst birimlerini (ancestors + subtree) görebilir."""
        self.client.force_authenticate(user=self.lead_gomulu)
        response = self.client.get('/api/v1/tasks/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        
        # Gömülü Lead'in görebilecekleri: Gömülü (kendi), Gömülü_teknofest (alt), Yazılım (üst)
        # Web (kardeş) GÖREMEZ
        task_titles = [t['title'] for t in response.data]
        self.assertIn("Yazılım Görevi", task_titles)
        self.assertIn("Gömülü Görevi", task_titles)
        self.assertIn("Teknofest Görevi", task_titles)
        self.assertNotIn("Web Görevi", task_titles)
        
    def test_member_edit_restrictions(self):
        """Member görev başlığını değiştiremez (403), ancak status değiştirebilir."""
        self.client.force_authenticate(user=self.member_gomulu)
        
        # Başlık değiştirme denemesi
        response = self.client.patch(f'/api/v1/tasks/{self.task_gomulu.id}/', {
            'title': 'Başlık Değişti'
        })
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        
        # Sadece durum (status) değiştirme denemesi
        response2 = self.client.patch(f'/api/v1/tasks/{self.task_gomulu.id}/', {
            'status': 'in_progress'
        })
        self.assertEqual(response2.status_code, status.HTTP_200_OK)
        self.task_gomulu.refresh_from_db()
        self.assertEqual(self.task_gomulu.status, 'in_progress')

    def test_task_activities_get_and_post_comment(self):
        """Kullanıcı göreve yorum ekleyebilir ve aktiviteleri listeleyebilir."""
        self.client.force_authenticate(user=self.member_gomulu)

        # 1. Yorum ekleme (POST /api/v1/tasks/<id>/activities/)
        res = self.client.post(f'/api/v1/tasks/{self.task_gomulu.id}/activities/', {
            'content': 'Sensör kalibrasyonu tamamlandı.'
        })
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data['content'], 'Sensör kalibrasyonu tamamlandı.')
        self.assertIn('user_info', res.data)
        self.assertEqual(res.data['user_info']['id'], self.member_gomulu.id)

        # 2. Aktiviteleri listeleme (GET /api/v1/tasks/<id>/activities/)
        list_res = self.client.get(f'/api/v1/tasks/{self.task_gomulu.id}/activities/')
        self.assertEqual(list_res.status_code, status.HTTP_200_OK)
        contents = [a['content'] for a in list_res.data]
        self.assertIn('Sensör kalibrasyonu tamamlandı.', contents)

    def test_multidepartment_cross_role_access_scenario(self):
        """
        1 Captain, 1 Elektrik Lead, 1 Mekanik Member arasındaki
        çoklu departman ağacı yetki izolasyonu testi.
        """
        # Elektrik Ağacı
        elektrik = Unit.objects.create(organization=self.org, name="Elektrik Departmanı")
        hv = Unit.objects.create(organization=self.org, name="High Voltage", parent=elektrik)

        # Mekanik Ağacı
        mekanik = Unit.objects.create(organization=self.org, name="Mekanik Departmanı")
        sasi = Unit.objects.create(organization=self.org, name="Şasi", parent=mekanik)

        # Roller
        captain = User.objects.create_user(
            username="grand_captain", email="cap@pitwall.app", password="pitwall123",
            organization=self.org, role="captain"
        )
        elektrik_lead = User.objects.create_user(
            username="el_lead", email="el@pitwall.app", password="pitwall123",
            organization=self.org, role="lead", unit=elektrik
        )
        mekanik_member = User.objects.create_user(
            username="mek_member", email="mek@pitwall.app", password="pitwall123",
            organization=self.org, role="member", unit=sasi
        )

        task_hv = Task.objects.create(organization=self.org, unit=hv, title="HV Inverter Montajı", status="todo")
        task_sasi = Task.objects.create(organization=self.org, unit=sasi, title="Şasi Kaynağı", status="todo")

        # 1. Captain her iki görevi de görür
        self.client.force_authenticate(user=captain)
        cap_res = self.client.get('/api/v1/tasks/')
        cap_titles = [t['title'] for t in cap_res.data]
        self.assertIn("HV Inverter Montajı", cap_titles)
        self.assertIn("Şasi Kaynağı", cap_titles)

        # 2. Elektrik Lead Elektrik alt birimlerini görür, Mekanik'i göremez
        self.client.force_authenticate(user=elektrik_lead)
        el_res = self.client.get('/api/v1/tasks/')
        el_titles = [t['title'] for t in el_res.data]
        self.assertIn("HV Inverter Montajı", el_titles)
        self.assertNotIn("Şasi Kaynağı", el_titles)

        # 3. Mekanik Member sadece Şasi'yi görür, Elektrik'i göremez
        self.client.force_authenticate(user=mekanik_member)
        mek_res = self.client.get('/api/v1/tasks/')
        mek_titles = [t['title'] for t in mek_res.data]
        self.assertIn("Şasi Kaynağı", mek_titles)
        self.assertNotIn("HV Inverter Montajı", mek_titles)

        # 4. Mekanik Member başlık değiştiremez (403), ama durum değiştirebilir (200)
        mek_patch_title = self.client.patch(f'/api/v1/tasks/{task_sasi.id}/', {'title': 'Yetkisiz Başlık'})
        self.assertEqual(mek_patch_title.status_code, status.HTTP_403_FORBIDDEN)

        mek_patch_status = self.client.patch(f'/api/v1/tasks/{task_sasi.id}/', {'status': 'done'})
        self.assertEqual(mek_patch_status.status_code, status.HTTP_200_OK)
        task_sasi.refresh_from_db()
        self.assertEqual(task_sasi.status, 'done')

    def test_subtasks_crud_and_permissions_and_date_year_validation(self):
        """Alt görev oluşturma/senkronizasyon, member checkbox izni ve 4 haneli yıl doğrulaması."""
        from datetime import date

        # Captain/Lead görevle birlikte alt görev oluşturur
        self.client.force_authenticate(user=self.lead_gomulu)
        create_res = self.client.post('/api/v1/tasks/', {
            'title': 'Batarya Testi',
            'status': 'todo',
            'priority': 'high',
            'unit': self.gomulu.id,
            'due_date': '2026-12-15',
            'subtasks': [
                {'title': 'Hücre ölçümü', 'is_completed': False},
                {'title': 'Termal kamera kaydı', 'is_completed': True},
            ]
        }, format='json')
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(len(create_res.data['subtasks']), 2)
        task_id = create_res.data['id']
        first_sub_id = create_res.data['subtasks'][0]['id']

        # Geçersiz >4 haneli yıl reddedilmeli (ör. 99999 veya 2200)
        bad_year = self.client.post('/api/v1/tasks/', {
            'title': 'Hatalı Tarih',
            'unit': self.gomulu.id,
            'due_date': date(2200, 1, 1).isoformat(),
        }, format='json')
        self.assertEqual(bad_year.status_code, status.HTTP_400_BAD_REQUEST)

        # Lead /subtasks/ üzerinden yeni alt görev ekler
        add_sub = self.client.post(f'/api/v1/tasks/{task_id}/subtasks/', {'title': 'Son kontrol'}, format='json')
        self.assertEqual(add_sub.status_code, status.HTTP_201_CREATED)

        # Member checkbox (is_completed) güncelleyebilir (200), başlık/ekleme/silme yapamaz (403)
        self.client.force_authenticate(user=self.member_gomulu)
        toggle_res = self.client.patch(f'/api/v1/tasks/{task_id}/subtasks/{first_sub_id}/', {'is_completed': True}, format='json')
        self.assertEqual(toggle_res.status_code, status.HTTP_200_OK)
        self.assertTrue(toggle_res.data['is_completed'])

        rename_res = self.client.patch(f'/api/v1/tasks/{task_id}/subtasks/{first_sub_id}/', {'title': 'Yetkisiz'}, format='json')
        self.assertEqual(rename_res.status_code, status.HTTP_403_FORBIDDEN)

        create_forbidden = self.client.post(f'/api/v1/tasks/{task_id}/subtasks/', {'title': 'Yetkisiz'}, format='json')
        self.assertEqual(create_forbidden.status_code, status.HTTP_403_FORBIDDEN)

        del_forbidden = self.client.delete(f'/api/v1/tasks/{task_id}/subtasks/{first_sub_id}/')
        self.assertEqual(del_forbidden.status_code, status.HTTP_403_FORBIDDEN)

    def test_cross_department_readonly_board_and_write_protection(self):
        """Lead/Member başka departmanın ?unit= görevlerini görüntüleyebilir ama değiştiremez."""
        self.client.force_authenticate(user=self.lead_gomulu)

        # Başka daldaki Web birimini ?unit= ile görüntüleyebilmeli
        read_res = self.client.get(f'/api/v1/tasks/?unit={self.web.id}')
        self.assertEqual(read_res.status_code, status.HTTP_200_OK)
        titles = [t['title'] for t in read_res.data]
        self.assertIn("Web Görevi", titles)

        # Ancak Web birimine görev oluşturamamalı (403)
        create_res = self.client.post('/api/v1/tasks/', {
            'title': 'Yetkisiz Web Görevi',
            'unit': self.web.id,
        })
        self.assertEqual(create_res.status_code, status.HTTP_403_FORBIDDEN)

        # Web görevini güncelleyememeli (403 veya 404)
        patch_res = self.client.patch(f'/api/v1/tasks/{self.task_web.id}/', {'status': 'done'})
        self.assertIn(patch_res.status_code, [status.HTTP_403_FORBIDDEN, status.HTTP_404_NOT_FOUND])

        # Web görevine yorum yapamamalı (403 veya 404)
        comment_res = self.client.post(f'/api/v1/tasks/{self.task_web.id}/activities/', {'content': 'Yetkisiz yorum'})
        self.assertIn(comment_res.status_code, [status.HTTP_403_FORBIDDEN, status.HTTP_404_NOT_FOUND])

        # Kendi birimi Gömülü'deki görevi yetkisiz Web birimine taşıyamamalı (403)
        move_res = self.client.patch(f'/api/v1/tasks/{self.task_gomulu.id}/', {'unit': self.web.id})
        self.assertEqual(move_res.status_code, status.HTTP_403_FORBIDDEN)

    def test_inaccessible_unit_hides_and_suppresses_notifications_and_stats(self):
        """Erişim sahibi olunmayan birimlerden görev/yorum bildirimi gelmez ve API'de gizlenir."""
        from apps.accounts.models import Notification
        from apps.tasks.models import TaskActivity

        # Web birimi üyesi oluştur
        web_member = User.objects.create_user(
            username="member_web", email="webmem@pitwall.app", password="pitwall123",
            organization=self.org, role="member", unit=self.web
        )

        # 1. Erişimi olmayan Gömülü üyesi (member_gomulu), Web görevine atansa bile sinyal bildirim üretmemeli
        self.task_web.assigned_to.add(self.member_gomulu, web_member)
        self.assertFalse(
            Notification.objects.filter(recipient=self.member_gomulu, task=self.task_web).exists()
        )
        self.assertTrue(
            Notification.objects.filter(recipient=web_member, task=self.task_web, type="task_assigned").exists()
        )

        # 2. Web görevinde durum değişikliği ve yorum member_gomulu'ye bildirim üretmemeli, web_member'a üretmeli
        self.task_web.status = Task.Status.IN_PROGRESS
        self.task_web.save()
        TaskActivity.objects.create(
            task=self.task_web,
            user=self.lead_gomulu,
            activity_type=TaskActivity.ActivityType.COMMENT,
            content="Web ekibi yorumu"
        )
        self.assertFalse(
            Notification.objects.filter(recipient=self.member_gomulu, task=self.task_web).exists()
        )
        self.assertTrue(
            Notification.objects.filter(recipient=web_member, task=self.task_web, type="comment").exists()
        )

        # 3. DB'de önceden kalmış erişilemeyen birim bildirimi varsa bile API liste ve sayaçlarında gizlenmeli
        stale_notif = Notification.objects.create(
            recipient=self.member_gomulu,
            task=self.task_web,
            type=Notification.NotificationType.COMMENT,
            title="Eski Web Bildirimi",
            message="Görünmemeli",
        )
        # Kendi erişebildiği birimde gerçek bildirim ve genel duyuru
        self.task_gomulu.assigned_to.add(self.member_gomulu)
        announcement = Notification.objects.create(
            recipient=self.member_gomulu,
            type=Notification.NotificationType.ANNOUNCEMENT,
            title="Takım Duyurusu",
            message="Herkese açık",
        )

        self.client.force_authenticate(user=self.member_gomulu)
        list_res = self.client.get('/api/v1/notifications/')
        self.assertEqual(list_res.status_code, status.HTTP_200_OK)
        notif_ids = [n['id'] for n in list_res.data]
        self.assertNotIn(stale_notif.id, notif_ids)
        self.assertIn(announcement.id, notif_ids)

        unread_res = self.client.get('/api/v1/notifications/unread-count/')
        self.assertEqual(unread_res.status_code, status.HTTP_200_OK)
        self.assertEqual(unread_res.data['unread_count'], 2)  # task_gomulu + announcement (stale_notif hariç)

        # Gizli bildirimi tekil okuma da 404 dönmeli
        read_hidden = self.client.patch(f'/api/v1/notifications/{stale_notif.id}/read/', {'is_read': True})
        self.assertEqual(read_hidden.status_code, status.HTTP_404_NOT_FOUND)

        # Özet istatistiklerde erişilemeyen Web görevi sayılmamalı (Yazılım, Gömülü, Teknofest = 3; Web hariç)
        stats_res = self.client.get('/api/v1/stats/summary/')
        self.assertEqual(stats_res.status_code, status.HTTP_200_OK)
        self.assertEqual(stats_res.data['total'], 3)

    def test_four_tier_captain_department_lead_and_sub_unit_permissions(self):
        """
        Genel Kaptan -> Teknik Kaptan (department_lead) -> Departman Kaptanı -> Alt Birim Kaptanı (lead)
        hiyerarşisi, aşağı yönlü yazma izni ve departman kaptanının tüm birimlere yorum yetkisi testi.
        """
        from apps.accounts.models import Notification

        # Ağaç: Teknik -> Mekanik -> Şasi ; Teknik -> Elektrik ; Bando (ayrı kök)
        teknik = Unit.objects.create(organization=self.org, name="Teknik")
        mekanik = Unit.objects.create(organization=self.org, name="Mekanik", parent=teknik)
        sasi = Unit.objects.create(organization=self.org, name="Şasi", parent=mekanik)
        elektrik = Unit.objects.create(organization=self.org, name="Elektrik", parent=teknik)
        bando = Unit.objects.create(organization=self.org, name="Bando")

        teknik_kaptan = User.objects.create_user(
            username="tek_cap", email="tek@pitwall.app", password="pitwall123",
            organization=self.org, role="department_lead", unit=teknik
        )
        mekanik_kaptan = User.objects.create_user(
            username="mek_cap", email="mekcap@pitwall.app", password="pitwall123",
            organization=self.org, role="department_lead", unit=mekanik
        )
        sasi_lider = User.objects.create_user(
            username="sasi_lead", email="sasilead@pitwall.app", password="pitwall123",
            organization=self.org, role="lead", unit=sasi
        )
        bando_uye = User.objects.create_user(
            username="bando_mem", email="bandomem@pitwall.app", password="pitwall123",
            organization=self.org, role="member", unit=bando
        )

        task_teknik = Task.objects.create(organization=self.org, unit=teknik, title="Teknik Plan")
        task_mekanik = Task.objects.create(organization=self.org, unit=mekanik, title="Mekanik Plan")
        task_elektrik = Task.objects.create(organization=self.org, unit=elektrik, title="Elektrik Plan")
        task_bando = Task.objects.create(organization=self.org, unit=bando, title="Bando Repertuvar")
        task_bando.assigned_to.add(bando_uye)

        # 1. Teknik Kaptan Mekanik+Şasi'ye görev açabilir (201), Bando'ya açamaz (403)
        self.client.force_authenticate(user=teknik_kaptan)
        write_units_res = self.client.get('/api/v1/units/?scope=write')
        write_unit_names = [u['name'] for u in write_units_res.data]
        self.assertIn("Teknik", write_unit_names)
        self.assertIn("Mekanik", write_unit_names)
        self.assertIn("Şasi", write_unit_names)
        self.assertIn("Elektrik", write_unit_names)
        self.assertNotIn("Bando", write_unit_names)

        ok_sasi_task = self.client.post('/api/v1/tasks/', {'title': 'Şasi Kontrol', 'unit': sasi.id})
        self.assertEqual(ok_sasi_task.status_code, status.HTTP_201_CREATED)

        denied_bando = self.client.post('/api/v1/tasks/', {'title': 'Bando Yetkisiz', 'unit': bando.id})
        self.assertEqual(denied_bando.status_code, status.HTTP_403_FORBIDDEN)

        # Teknik Kaptan Bando görevini düzenleyemez (403/404) ama Bando görevine yorum yapabilir (201)
        patch_bando = self.client.patch(f'/api/v1/tasks/{task_bando.id}/', {'status': 'done'})
        self.assertIn(patch_bando.status_code, [status.HTTP_403_FORBIDDEN, status.HTTP_404_NOT_FOUND])

        comment_bando = self.client.post(f'/api/v1/tasks/{task_bando.id}/activities/', {
            'content': 'Rollout tarihi için koordinasyon yorumu.'
        })
        self.assertEqual(comment_bando.status_code, status.HTTP_201_CREATED)
        # Bando sorumlusu bu yorumdan bildirim almalı; Teknik Kaptan Bando görevinden bildirim almamalı
        self.assertTrue(Notification.objects.filter(recipient=bando_uye, task=task_bando, type="comment").exists())
        task_bando.assigned_to.add(teknik_kaptan)
        self.assertFalse(Notification.objects.filter(recipient=teknik_kaptan, task=task_bando).exists())

        # 2. Mekanik Kaptanı üst birim Teknik'i veya kardeş Elektrik'i düzenleyemez (403/404), ama Elektrik'e yorum yapabilir (201)
        self.client.force_authenticate(user=mekanik_kaptan)
        self.assertIn(
            self.client.patch(f'/api/v1/tasks/{task_teknik.id}/', {'title': 'Üst Değişim'}).status_code,
            [status.HTTP_403_FORBIDDEN, status.HTTP_404_NOT_FOUND]
        )
        self.assertIn(
            self.client.patch(f'/api/v1/tasks/{task_elektrik.id}/', {'status': 'done'}).status_code,
            [status.HTTP_403_FORBIDDEN, status.HTTP_404_NOT_FOUND]
        )
        ok_cross_comment = self.client.post(f'/api/v1/tasks/{task_elektrik.id}/activities/', {
            'content': 'Kablo demeti şasi braketiyle çakışıyor.'
        })
        self.assertEqual(ok_cross_comment.status_code, status.HTTP_201_CREATED)

        # 3. Şasi Birim Kaptanı (lead) kendi birimini yönetir, üst Mekanik görevini düzenleyemez (403) ve Bando'ya yorum yapamaz (404)
        self.client.force_authenticate(user=sasi_lider)
        sasi_write_units = [u['name'] for u in self.client.get('/api/v1/units/?scope=write').data]
        self.assertEqual(sasi_write_units, ["Şasi"])

        edit_parent_mek = self.client.patch(f'/api/v1/tasks/{task_mekanik.id}/', {'title': 'Üst Müdahale'})
        self.assertEqual(edit_parent_mek.status_code, status.HTTP_403_FORBIDDEN)

        create_parent_mek = self.client.post('/api/v1/tasks/', {'title': 'Üste Görev', 'unit': mekanik.id})
        self.assertEqual(create_parent_mek.status_code, status.HTTP_403_FORBIDDEN)

        comment_foreign_bando = self.client.post(f'/api/v1/tasks/{task_bando.id}/activities/', {
            'content': 'Yetkisiz yorum'
        })
        self.assertEqual(comment_foreign_bando.status_code, status.HTTP_404_NOT_FOUND)

    def test_subtask_detail_get_and_put_and_activity_detail_crud_permissions(self):
        from apps.tasks.models import Subtask, TaskActivity

        subtask = Subtask.objects.create(task=self.task_gomulu, title="Alt adım 1", is_completed=False, order=0)

        # 1. Subtask GET ve PUT (lead)
        self.client.force_authenticate(user=self.lead_gomulu)
        sub_get = self.client.get(f'/api/v1/tasks/{self.task_gomulu.id}/subtasks/{subtask.id}/')
        self.assertEqual(sub_get.status_code, status.HTTP_200_OK)
        self.assertEqual(sub_get.data['title'], "Alt adım 1")

        sub_put = self.client.put(
            f'/api/v1/tasks/{self.task_gomulu.id}/subtasks/{subtask.id}/',
            {'title': 'Güncel Alt Adım', 'is_completed': True, 'order': 2},
            format='json',
        )
        self.assertEqual(sub_put.status_code, status.HTTP_200_OK)
        self.assertEqual(sub_put.data['title'], 'Güncel Alt Adım')
        self.assertTrue(sub_put.data['is_completed'])

        # 2. Subtask PUT (member): sadece is_completed değiştirirse 200, title değiştirirse 403
        self.client.force_authenticate(user=self.member_gomulu)
        member_bad_put = self.client.put(
            f'/api/v1/tasks/{self.task_gomulu.id}/subtasks/{subtask.id}/',
            {'title': 'Yetkisiz İsim', 'is_completed': False, 'order': 2},
            format='json',
        )
        self.assertEqual(member_bad_put.status_code, status.HTTP_403_FORBIDDEN)

        member_ok_put = self.client.put(
            f'/api/v1/tasks/{self.task_gomulu.id}/subtasks/{subtask.id}/',
            {'title': 'Güncel Alt Adım', 'is_completed': False, 'order': 2},
            format='json',
        )
        self.assertEqual(member_ok_put.status_code, status.HTTP_200_OK)
        self.assertFalse(member_ok_put.data['is_completed'])

        # 3. Activity (Yorum) GET / PUT / PATCH / DELETE ve yetki kontrolleri
        comment_res = self.client.post(
            f'/api/v1/tasks/{self.task_gomulu.id}/activities/',
            {'content': 'İlk yorum'},
            format='json',
        )
        self.assertEqual(comment_res.status_code, status.HTTP_201_CREATED)
        comment_id = comment_res.data['id']

        act_get = self.client.get(f'/api/v1/tasks/{self.task_gomulu.id}/activities/{comment_id}/')
        self.assertEqual(act_get.status_code, status.HTTP_200_OK)

        act_put = self.client.put(
            f'/api/v1/tasks/{self.task_gomulu.id}/activities/{comment_id}/',
            {'content': 'Düzenlenmiş yorum'},
            format='json',
        )
        self.assertEqual(act_put.status_code, status.HTTP_200_OK)
        self.assertEqual(act_put.data['content'], 'Düzenlenmiş yorum')

        # Başkasının yorumunu lead düzenleyemez (403) ama silebilir (204)
        self.client.force_authenticate(user=self.lead_gomulu)
        lead_edit_other = self.client.patch(
            f'/api/v1/tasks/{self.task_gomulu.id}/activities/{comment_id}/',
            {'content': 'Başkası değiştirdi'},
            format='json',
        )
        self.assertEqual(lead_edit_other.status_code, status.HTTP_403_FORBIDDEN)

        # Otomatik sistem logu düzenlenemez / silinemez (400)
        system_log = TaskActivity.objects.create(
            task=self.task_gomulu,
            user=self.lead_gomulu,
            activity_type=TaskActivity.ActivityType.STATUS_CHANGE,
            content='Durum değişti.',
        )
        self.assertEqual(
            self.client.patch(
                f'/api/v1/tasks/{self.task_gomulu.id}/activities/{system_log.id}/',
                {'content': 'Değiştir'},
                format='json',
            ).status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        self.assertEqual(
            self.client.delete(
                f'/api/v1/tasks/{self.task_gomulu.id}/activities/{system_log.id}/'
            ).status_code,
            status.HTTP_400_BAD_REQUEST,
        )

        # Lead yorumu silebilir (204)
        lead_del = self.client.delete(f'/api/v1/tasks/{self.task_gomulu.id}/activities/{comment_id}/')
        self.assertEqual(lead_del.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(TaskActivity.objects.filter(pk=comment_id).exists())

        # department_lead başka birimde kendi yazdığı çapraz yorumu PUT ve DELETE yapabilmeli
        dept_lead = User.objects.create_user(
            username='dept_lead_commenter',
            email='dept_comment@pitwall.app',
            password='pitwall123',
            organization=self.org,
            role='department_lead',
            unit=self.gomulu,
        )
        self.client.force_authenticate(user=dept_lead)
        cross_post = self.client.post(
            f'/api/v1/tasks/{self.task_web.id}/activities/',
            {'content': 'Çapraz yorum'},
            format='json',
        )
        self.assertEqual(cross_post.status_code, status.HTTP_201_CREATED)
        cross_id = cross_post.data['id']

        cross_put = self.client.put(
            f'/api/v1/tasks/{self.task_web.id}/activities/{cross_id}/',
            {'content': 'Güncel çapraz yorum'},
            format='json',
        )
        self.assertEqual(cross_put.status_code, status.HTTP_200_OK)
        self.assertEqual(
            self.client.delete(f'/api/v1/tasks/{self.task_web.id}/activities/{cross_id}/').status_code,
            status.HTTP_204_NO_CONTENT,
        )


