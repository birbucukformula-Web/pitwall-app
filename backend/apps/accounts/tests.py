from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework import status
from apps.accounts.models import User
from apps.organizations.models import Organization


class AccountTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.org = Organization.objects.create(name="1.5 Adana Temren", slug="1-5-adana")
        self.user = User.objects.create_user(
            username="testuser",
            email="test@pitwall.app",
            password="pitwall123",
            first_name="Test",
            last_name="User",
            organization=self.org
        )

    def test_login_returns_tokens(self):
        response = self.client.post('/api/v1/auth/login/', {
            'username': 'testuser',
            'password': 'pitwall123'
        })
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('access', response.data)
        self.assertIn('refresh', response.data)

    def test_members_endpoint_success_and_includes_username(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.get('/api/v1/members/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIsInstance(response.data, list)
        self.assertEqual(len(response.data), 1)
        
        member = response.data[0]
        self.assertEqual(member['username'], 'testuser')
        self.assertEqual(member['email'], 'test@pitwall.app')
        self.assertEqual(member['first_name'], 'Test')
        self.assertEqual(member['last_name'], 'User')

    def test_user_me_endpoint_includes_username(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.get('/api/v1/auth/me/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['username'], 'testuser')
        self.assertEqual(response.data['email'], 'test@pitwall.app')

    def test_login_with_email(self):
        response = self.client.post('/api/v1/auth/login/', {
            'username': 'test@pitwall.app',
            'password': 'pitwall123'
        })
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('access', response.data)
        self.assertIn('refresh', response.data)

    def test_token_refresh(self):
        login_response = self.client.post('/api/v1/auth/login/', {
            'username': 'testuser',
            'password': 'pitwall123'
        })
        refresh_token = login_response.data['refresh']

        refresh_response = self.client.post('/api/v1/auth/refresh/', {
            'refresh': refresh_token
        })
        self.assertEqual(refresh_response.status_code, status.HTTP_200_OK)
        self.assertIn('access', refresh_response.data)

    def test_presence_ping_updates_last_seen_and_returns_count(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.post('/api/v1/presence/ping/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['count'], 1)
        self.assertEqual(len(response.data['users']), 1)
        self.assertEqual(response.data['users'][0]['username'], 'testuser')

        self.user.refresh_from_db()
        self.assertIsNotNone(self.user.last_seen_at)

    def test_presence_organization_isolation(self):
        from django.utils import timezone
        from datetime import timedelta

        # Aynı organizasyonda ikinci bir kullanıcı
        user2 = User.objects.create_user(
            username="teammate",
            email="teammate@pitwall.app",
            password="pitwall123",
            organization=self.org,
            last_seen_at=timezone.now()
        )

        # Farklı organizasyonda bir kullanıcı
        other_org = Organization.objects.create(name="Other Team", slug="other-team")
        user3 = User.objects.create_user(
            username="rival",
            email="rival@pitwall.app",
            password="pitwall123",
            organization=other_org,
            last_seen_at=timezone.now()
        )

        self.client.force_authenticate(user=self.user)
        response = self.client.post('/api/v1/presence/ping/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        # Sadece self.user ve user2 görünmeli (2 kişi)
        self.assertEqual(response.data['count'], 2)
        usernames = [u['username'] for u in response.data['users']]
        self.assertIn('testuser', usernames)
        self.assertIn('teammate', usernames)
        self.assertNotIn('rival', usernames)

    def test_presence_offline_threshold(self):
        from django.utils import timezone
        from datetime import timedelta

        # Süresi dolmuş (inaktif) kullanıcı
        old_user = User.objects.create_user(
            username="inactive_user",
            email="inactive@pitwall.app",
            password="pitwall123",
            organization=self.org,
            last_seen_at=timezone.now() - timedelta(minutes=10)
        )

        self.client.force_authenticate(user=self.user)
        response = self.client.post('/api/v1/presence/ping/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        # inactive_user sayılmamalı
        usernames = [u['username'] for u in response.data['users']]
        self.assertNotIn('inactive_user', usernames)

    def test_presence_leave_clears_last_seen(self):
        from django.utils import timezone
        self.user.last_seen_at = timezone.now()
        self.user.save()

        self.client.force_authenticate(user=self.user)
        response = self.client.post('/api/v1/presence/leave/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['status'], 'left')

        self.user.refresh_from_db()
        self.assertIsNone(self.user.last_seen_at)

    def test_captain_can_update_member_role_and_unit(self):
        from apps.organizations.models import Unit
        unit = Unit.objects.create(name="Yeni Ekip", organization=self.org)
        captain = User.objects.create_user(
            username="captain_user",
            email="captain@pitwall.app",
            password="pitwall123",
            role="captain",
            organization=self.org
        )

        self.client.force_authenticate(user=captain)
        response = self.client.patch(f'/api/v1/members/{self.user.id}/', {
            'role': 'lead',
            'unit_id': unit.id
        })
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.user.refresh_from_db()
        self.assertEqual(self.user.role, 'lead')
        self.assertEqual(self.user.unit_id, unit.id)

    def test_member_cannot_update_member_role(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.patch(f'/api/v1/members/{self.user.id}/', {
            'role': 'captain'
        })
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_captain_can_filter_pending_and_approve_member(self):
        pending_user = User.objects.create_user(
            username="newbie",
            email="newbie@pitwall.app",
            password="pitwall123",
            organization=None,
            is_active=False
        )
        captain = User.objects.create_user(
            username="captain_boss",
            email="boss@pitwall.app",
            password="pitwall123",
            role="captain",
            organization=self.org
        )

        self.client.force_authenticate(user=captain)
        # Pending listeleme
        response = self.client.get('/api/v1/members/?status=pending')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        usernames = [u['username'] for u in response.data]
        self.assertIn('newbie', usernames)
        self.assertNotIn('captain_boss', usernames)

        # Onaylama (is_active=True yapma ve organizasyona bağlama)
        patch_res = self.client.patch(f'/api/v1/members/{pending_user.id}/', {
            'is_active': True,
            'role': 'member'
        })
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK)
        pending_user.refresh_from_db()
        self.assertTrue(pending_user.is_active)
        self.assertEqual(pending_user.organization, self.org)

    def test_user_registration_via_api(self):
        response = self.client.post('/api/v1/auth/register/', {
            'email': 'applicant@pitwall.app',
            'first_name': 'Ali',
            'last_name': 'Kaya',
            'password': 'StrongPassword123!'
        })
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        registered_user = User.objects.get(email='applicant@pitwall.app')
        self.assertFalse(registered_user.is_active)
        self.assertIsNone(registered_user.organization)

    def test_captain_reject_pending_member_deletes_application(self):
        pending_user = User.objects.create_user(
            username="rejected_applicant",
            email="rejected@pitwall.app",
            password="pitwall123",
            organization=None,
            is_active=False
        )
        captain = User.objects.create_user(
            username="captain_judge",
            email="judge@pitwall.app",
            password="pitwall123",
            role="captain",
            organization=self.org
        )

        self.client.force_authenticate(user=captain)
        del_res = self.client.delete(f'/api/v1/members/{pending_user.id}/')
        self.assertEqual(del_res.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(User.objects.filter(id=pending_user.id).exists())

    def test_captain_deactivate_active_member_does_not_fall_into_pending_queue(self):
        active_member = User.objects.create_user(
            username="active_racer",
            email="racer@pitwall.app",
            password="pitwall123",
            organization=self.org,
            is_active=True
        )
        captain = User.objects.create_user(
            username="captain_lead",
            email="lead_boss@pitwall.app",
            password="pitwall123",
            role="captain",
            organization=self.org
        )

        self.client.force_authenticate(user=captain)
        # Aktif üyeyi sil/pasife al
        del_res = self.client.delete(f'/api/v1/members/{active_member.id}/')
        self.assertEqual(del_res.status_code, status.HTTP_204_NO_CONTENT)

        # Üye kalıcı silinmemeli, pasif olmalı ve organizasyonunu korumalı
        active_member.refresh_from_db()
        self.assertFalse(active_member.is_active)
        self.assertEqual(active_member.organization, self.org)

        # Pending listesinde görünmemeli
        pending_res = self.client.get('/api/v1/members/?status=pending')
        self.assertEqual(pending_res.status_code, status.HTTP_200_OK)
        pending_usernames = [u['username'] for u in pending_res.data]
        self.assertNotIn("active_racer", pending_usernames)

    def test_captain_cannot_deactivate_self(self):
        captain = User.objects.create_user(
            username="captain_self",
            email="self@pitwall.app",
            password="pitwall123",
            role="captain",
            organization=self.org
        )
        self.client.force_authenticate(user=captain)
        del_res = self.client.delete(f'/api/v1/members/{captain.id}/')
        self.assertEqual(del_res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_notification_endpoints_and_read_status(self):
        from apps.accounts.models import Notification

        n1 = Notification.objects.create(
            recipient=self.user,
            type="announcement",
            title="Duyuru 1",
            message="Test mesajı",
            is_read=False
        )
        n2 = Notification.objects.create(
            recipient=self.user,
            type="task_assigned",
            title="Görev 1",
            message="Görev atandı",
            is_read=False
        )

        self.client.force_authenticate(user=self.user)

        # 1. Unread count endpoint
        count_res = self.client.get('/api/v1/notifications/unread-count/')
        self.assertEqual(count_res.status_code, status.HTTP_200_OK)
        self.assertEqual(count_res.data['unread_count'], 2)

        # 2. List notifications
        list_res = self.client.get('/api/v1/notifications/')
        self.assertEqual(list_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(list_res.data), 2)

        # 3. Mark single notification as read
        patch_res = self.client.patch(f'/api/v1/notifications/{n1.id}/read/', {'is_read': True})
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK)
        n1.refresh_from_db()
        self.assertTrue(n1.is_read)

        # Verify unread count is now 1
        count_res2 = self.client.get('/api/v1/notifications/unread-count/')
        self.assertEqual(count_res2.data['unread_count'], 1)

        # 4. Mark all as read
        mark_all_res = self.client.post('/api/v1/notifications/mark-all-read/')
        self.assertEqual(mark_all_res.status_code, status.HTTP_200_OK)
        self.assertEqual(mark_all_res.data['status'], 'success')

        n2.refresh_from_db()
        self.assertTrue(n2.is_read)

        count_res3 = self.client.get('/api/v1/notifications/unread-count/')
        self.assertEqual(count_res3.data['unread_count'], 0)

    def test_task_signals_trigger_notifications(self):
        from apps.tasks.models import Task, TaskActivity
        from apps.accounts.models import Notification

        # Görev oluştur
        task = Task.objects.create(
            organization=self.org,
            title="Batarya Kutusu Tasarımı",
            description="CAD çizimlerini tamamla",
            status="todo"
        )

        # 1. Göreve kullanıcı ata -> m2m_changed sinyali bildirim üretmeli
        task.assigned_to.add(self.user)
        notif = Notification.objects.filter(recipient=self.user, task=task, type="task_assigned").first()
        self.assertIsNotNone(notif)
        self.assertIn("Batarya Kutusu Tasarımı", notif.title)

        # 2. Durum güncelle -> post_save sinyali bildirim üretmeli
        task.status = "in_progress"
        task.save()
        status_notif = Notification.objects.filter(recipient=self.user, task=task, type="task_updated").first()
        self.assertIsNotNone(status_notif)
        self.assertIn("Durum Güncellendi", status_notif.title)

        # 3. İkinci bir kullanıcı yorum yapsın -> post_save TaskActivity sinyali ilk kullanıcıya bildirim üretmeli
        other_user = User.objects.create_user(
            username="mechanic_dev",
            email="mech@pitwall.app",
            password="pitwall123",
            first_name="Can",
            last_name="Yılmaz",
            organization=self.org
        )
        TaskActivity.objects.create(
            task=task,
            user=other_user,
            activity_type=TaskActivity.ActivityType.COMMENT,
            content="Statik analiz tamamlandı, üretime hazır."
        )

        comment_notif = Notification.objects.filter(recipient=self.user, task=task, type="comment").first()
        self.assertIsNotNone(comment_notif)
        self.assertIn("Can Yılmaz", comment_notif.title)

    def test_user_avatar_update_and_validation(self):
        self.client.force_authenticate(user=self.user)

        # 1. Standart preset avatar kaydetme
        res_preset = self.client.patch('/api/v1/auth/me/', {'avatar': 'red'}, format='json')
        self.assertEqual(res_preset.status_code, status.HTTP_200_OK)
        self.assertEqual(res_preset.data['avatar'], 'red')

        # 2. Yüklenen fotoğraf (data URL) kaydetme
        sample_data_url = 'data:image/jpeg;base64,/9j/4AAQSkZJRg=='
        res_custom = self.client.patch('/api/v1/auth/me/', {'avatar': sample_data_url}, format='json')
        self.assertEqual(res_custom.status_code, status.HTTP_200_OK)
        self.assertEqual(res_custom.data['avatar'], sample_data_url)

        # 3. Geçersiz format (örn. SVG veya rastgele string) reddedilmeli
        res_invalid = self.client.patch('/api/v1/auth/me/', {'avatar': 'data:image/svg+xml;base64,PHN2Zz4='}, format='json')
        self.assertEqual(res_invalid.status_code, status.HTTP_400_BAD_REQUEST)

        # 4. Avatar temizleme
        res_clear = self.client.patch('/api/v1/auth/me/', {'avatar': ''}, format='json')
        self.assertEqual(res_clear.status_code, status.HTTP_200_OK)
        self.assertEqual(res_clear.data['avatar'], '')

    def test_captain_transfer_and_last_captain_protection(self):
        from apps.organizations.models import Unit

        captain = User.objects.create_user(
            username="cap_old",
            email="cap_old@pitwall.app",
            password="pitwall123",
            role="captain",
            organization=self.org
        )
        other_org = Organization.objects.create(name="Diğer Takım", slug="diger-takim")
        foreign_unit = Unit.objects.create(name="Dış Birim", organization=other_org)
        foreign_user = User.objects.create_user(
            username="foreign_cap",
            email="foreign@pitwall.app",
            password="pitwall123",
            role="member",
            organization=other_org
        )

        # 1. Tek aktif kaptan kendini düşüremez (400)
        self.client.force_authenticate(user=captain)
        self_demote = self.client.patch(f'/api/v1/members/{captain.id}/', {'role': 'lead'})
        self.assertEqual(self_demote.status_code, status.HTTP_400_BAD_REQUEST)

        # 2. Başka organizasyondan birim ataması reddedilmeli (400)
        bad_unit = self.client.patch(f'/api/v1/members/{self.user.id}/', {'unit_id': foreign_unit.id})
        self.assertEqual(bad_unit.status_code, status.HTTP_400_BAD_REQUEST)

        # 3. Kaptan kendi organizasyon dışındaki kullanıcıya yetki devredemez (400)
        bad_transfer = self.client.post('/api/v1/members/transfer-captain/', {
            'new_captain_id': foreign_user.id,
            'demote_role': 'lead',
        })
        self.assertEqual(bad_transfer.status_code, status.HTTP_400_BAD_REQUEST)

        # 4. Normal üye devir endpointini çağıramaz (403)
        self.client.force_authenticate(user=self.user)
        forbidden_transfer = self.client.post('/api/v1/members/transfer-captain/', {
            'new_captain_id': self.user.id,
        })
        self.assertEqual(forbidden_transfer.status_code, status.HTTP_403_FORBIDDEN)

        # 5. Geçerli kaptanlık devri (cap_old -> self.user)
        self.client.force_authenticate(user=captain)
        ok_transfer = self.client.post('/api/v1/members/transfer-captain/', {
            'new_captain_id': self.user.id,
            'demote_role': 'lead',
        })
        self.assertEqual(ok_transfer.status_code, status.HTTP_200_OK)
        captain.refresh_from_db()
        self.user.refresh_from_db()
        self.assertEqual(self.user.role, 'captain')
        self.assertEqual(captain.role, 'lead')

        # 6. Eski kaptan artık yeni birimde yönetici değişikliği yapamaz (403), yeni kaptan yapabilir (200)
        old_attempt = self.client.patch(f'/api/v1/members/{self.user.id}/', {'role': 'member'})
        self.assertEqual(old_attempt.status_code, status.HTTP_403_FORBIDDEN)

        self.client.force_authenticate(user=self.user)
        promote_co_captain = self.client.patch(f'/api/v1/members/{captain.id}/', {'role': 'captain'})
        self.assertEqual(promote_co_captain.status_code, status.HTTP_200_OK)
        # Artık 2 aktif kaptan olduğu için biri kendi rolünü düşürebilir
        step_down = self.client.patch(f'/api/v1/members/{self.user.id}/', {'role': 'member'})
        self.assertEqual(step_down.status_code, status.HTTP_200_OK)
        self.user.refresh_from_db()
        self.assertEqual(self.user.role, 'member')

    def test_password_reset_email_flow_single_use_and_origin_safety(self):
        import re
        from unittest.mock import patch
        from django.core import mail
        from django.test import override_settings

        # 1. Bilinmeyen e-posta -> yine 200 nötr yanıt döner ve mail gönderilmez (user enumeration koruması)
        unknown_res = self.client.post('/api/v1/auth/password-reset/', {'email': 'yok@pitwall.app'})
        self.assertEqual(unknown_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mail.outbox), 0)

        # 2. Pasif bekleyen kullanıcı için mail gitmemeli
        User.objects.create_user(
            username="pending_pw",
            email="pending_pw@pitwall.app",
            password="pitwall123",
            is_active=False,
        )
        pending_res = self.client.post('/api/v1/auth/password-reset/', {'email': 'pending_pw@pitwall.app'})
        self.assertEqual(pending_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mail.outbox), 0)

        # 3. Geçerli kullanıcı + izinli ve izinsiz Origin testi
        with override_settings(
            FRONTEND_URL='',
            CORS_ALLOWED_ORIGINS=['https://pitwall-test.onrender.com', 'https://pitwall-app-frontend.onrender.com'],
        ):
            evil_res = self.client.post(
                '/api/v1/auth/password-reset/',
                {'email': 'TEST@PITWALL.APP'},
                HTTP_ORIGIN='https://evil.com',
            )
            self.assertEqual(evil_res.status_code, status.HTTP_200_OK)
            self.assertEqual(len(mail.outbox), 1)
            self.assertIn('https://pitwall-test.onrender.com/reset-password?', mail.outbox[0].body)
            self.assertNotIn('evil.com', mail.outbox[0].body)

            allowed_res = self.client.post(
                '/api/v1/auth/password-reset/',
                {'email': 'test@pitwall.app'},
                HTTP_ORIGIN='https://pitwall-app-frontend.onrender.com',
            )
            self.assertEqual(allowed_res.status_code, status.HTTP_200_OK)
            self.assertEqual(len(mail.outbox), 2)
            self.assertIn('https://pitwall-app-frontend.onrender.com/reset-password?', mail.outbox[1].body)

        match = re.search(r'uid=([^&\s]+)&token=([^\s]+)', mail.outbox[1].body)
        self.assertIsNotNone(match)
        uid, token = match.group(1), match.group(2)

        # 4. Token doğrulama
        val_ok = self.client.post('/api/v1/auth/password-reset/validate/', {'uid': uid, 'token': token})
        self.assertEqual(val_ok.status_code, status.HTTP_200_OK)
        self.assertTrue(val_ok.data['valid'])

        val_bad = self.client.post('/api/v1/auth/password-reset/validate/', {'uid': uid, 'token': 'wrong-token'})
        self.assertEqual(val_bad.status_code, status.HTTP_400_BAD_REQUEST)

        # 5. Zayıf şifre reddedilmeli (400)
        weak_confirm = self.client.post('/api/v1/auth/password-reset/confirm/', {
            'uid': uid,
            'token': token,
            'new_password': '123',
        })
        self.assertEqual(weak_confirm.status_code, status.HTTP_400_BAD_REQUEST)

        # 6. Güçlü şifre ile sıfırlama başarılı olmalı ve aynı token tekrar kullanılmamalı
        ok_confirm = self.client.post('/api/v1/auth/password-reset/confirm/', {
            'uid': uid,
            'token': token,
            'new_password': 'NewStrongPassword2026!',
        })
        self.assertEqual(ok_confirm.status_code, status.HTTP_200_OK)

        reuse_val = self.client.post('/api/v1/auth/password-reset/validate/', {'uid': uid, 'token': token})
        self.assertEqual(reuse_val.status_code, status.HTTP_400_BAD_REQUEST)

        # 7. Eski şifreyle giriş reddedilmeli, yeni şifreyle başarılı olmalı
        old_login = self.client.post('/api/v1/auth/login/', {'username': 'testuser', 'password': 'pitwall123'})
        self.assertEqual(old_login.status_code, status.HTTP_401_UNAUTHORIZED)
        new_login = self.client.post('/api/v1/auth/login/', {'username': 'testuser', 'password': 'NewStrongPassword2026!'})
        self.assertEqual(new_login.status_code, status.HTTP_200_OK)

        # 8. E-posta altyapısı yapılandırılmadığında 503 dönmeli
        with patch('apps.accounts.views.is_email_delivery_configured', return_value=False):
            unconfigured = self.client.post('/api/v1/auth/password-reset/', {'email': 'test@pitwall.app'})
            self.assertEqual(unconfigured.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)

    def test_authenticated_change_password(self):
        # Yetkisiz istek 401
        unauth = self.client.post('/api/v1/auth/change-password/', {
            'current_password': 'pitwall123',
            'new_password': 'UpdatedPassword2026!',
        })
        self.assertEqual(unauth.status_code, status.HTTP_401_UNAUTHORIZED)

        self.client.force_authenticate(user=self.user)

        # Yanlış mevcut şifre 400
        wrong_cur = self.client.post('/api/v1/auth/change-password/', {
            'current_password': 'wrongpass',
            'new_password': 'UpdatedPassword2026!',
        })
        self.assertEqual(wrong_cur.status_code, status.HTTP_400_BAD_REQUEST)

        # Aynı şifre reddedilmeli 400
        same_pw = self.client.post('/api/v1/auth/change-password/', {
            'current_password': 'pitwall123',
            'new_password': 'pitwall123',
        })
        self.assertEqual(same_pw.status_code, status.HTTP_400_BAD_REQUEST)

        # Geçerli şifre değişimi 200
        ok_change = self.client.post('/api/v1/auth/change-password/', {
            'current_password': 'pitwall123',
            'new_password': 'UpdatedPassword2026!',
        })
        self.assertEqual(ok_change.status_code, status.HTTP_200_OK)

        login_res = self.client.post('/api/v1/auth/login/', {
            'username': 'testuser',
            'password': 'UpdatedPassword2026!',
        })
        self.assertEqual(login_res.status_code, status.HTTP_200_OK)

    def test_token_revocation_on_password_change_reset_and_role_or_active_update(self):
        from django.core import mail
        from django.test import override_settings
        import re

        # 1. İlk giriş ve token doğrulaması
        login_res = self.client.post('/api/v1/auth/login/', {
            'username': 'testuser',
            'password': 'pitwall123',
        })
        self.assertEqual(login_res.status_code, status.HTTP_200_OK)
        old_access = login_res.data['access']
        old_refresh = login_res.data['refresh']

        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {old_access}')
        self.assertEqual(self.client.get('/api/v1/auth/me/').status_code, status.HTTP_200_OK)

        # 2. Şifre değişikliği: yeni oturum döner, eski access ve eski refresh ölür
        change_res = self.client.post('/api/v1/auth/change-password/', {
            'current_password': 'pitwall123',
            'new_password': 'Phase4StrongPassword!',
        })
        self.assertEqual(change_res.status_code, status.HTTP_200_OK)
        self.assertIn('access', change_res.data)
        self.assertIn('refresh', change_res.data)

        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {old_access}')
        self.assertEqual(self.client.get('/api/v1/auth/me/').status_code, status.HTTP_401_UNAUTHORIZED)

        self.client.credentials()
        old_refresh_res = self.client.post('/api/v1/auth/refresh/', {'refresh': old_refresh})
        self.assertEqual(old_refresh_res.status_code, status.HTTP_401_UNAUTHORIZED)

        # Yeni dönen access ve refresh çalışmalı
        new_access = change_res.data['access']
        new_refresh = change_res.data['refresh']
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {new_access}')
        self.assertEqual(self.client.get('/api/v1/auth/me/').status_code, status.HTTP_200_OK)

        # 3. Şifre sıfırlama sonrası tüm mevcut tokenlar ölür
        self.client.credentials()
        with override_settings(CORS_ALLOWED_ORIGINS=['https://pitwall-test.onrender.com']):
            self.client.post('/api/v1/auth/password-reset/', {'email': 'test@pitwall.app'})
        match = re.search(r'uid=([^&\s]+)&token=([^\s]+)', mail.outbox[-1].body)
        self.assertIsNotNone(match)
        confirm_res = self.client.post('/api/v1/auth/password-reset/confirm/', {
            'uid': match.group(1),
            'token': match.group(2),
            'new_password': 'AnotherStrongPassword2026!',
        })
        self.assertEqual(confirm_res.status_code, status.HTTP_200_OK)

        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {new_access}')
        self.assertEqual(self.client.get('/api/v1/auth/me/').status_code, status.HTTP_401_UNAUTHORIZED)
        self.client.credentials()
        self.assertEqual(
            self.client.post('/api/v1/auth/refresh/', {'refresh': new_refresh}).status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

        # 4. Kaptan rol değiştirdiğinde veya pasife aldığında üyenin tokenları ölür
        relogin = self.client.post('/api/v1/auth/login/', {
            'username': 'testuser',
            'password': 'AnotherStrongPassword2026!',
        })
        member_access = relogin.data['access']
        member_refresh = relogin.data['refresh']

        captain = User.objects.create_user(
            username='cap_revoke',
            email='cap_revoke@pitwall.app',
            password='pitwall123',
            role='captain',
            organization=self.org,
        )
        self.client.force_authenticate(user=captain)
        role_patch = self.client.patch(f'/api/v1/members/{self.user.id}/', {'role': 'lead'})
        self.assertEqual(role_patch.status_code, status.HTTP_200_OK)

        self.client.force_authenticate(user=None)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {member_access}')
        self.assertEqual(self.client.get('/api/v1/auth/me/').status_code, status.HTTP_401_UNAUTHORIZED)
        self.client.credentials()
        self.assertEqual(
            self.client.post('/api/v1/auth/refresh/', {'refresh': member_refresh}).status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

    def test_auth_endpoints_rate_limiting_and_proxy_ip_resolution(self):
        from copy import deepcopy
        from django.conf import settings as django_settings
        from django.core.cache import cache
        from django.test import override_settings

        cache.clear()
        custom_rf = deepcopy(django_settings.REST_FRAMEWORK)
        custom_rf['DEFAULT_THROTTLE_RATES'] = {
            **custom_rf['DEFAULT_THROTTLE_RATES'],
            'auth_login': '2/minute',
            'auth_register': '2/minute',
            'auth_password_reset': '2/minute',
        }

        try:
            with override_settings(REST_FRAMEWORK=custom_rf):
                # X-Forwarded-For soldan spoof edilse bile sağdaki proxy IP'si (NUM_PROXIES=1) esas alınmalı
                r1 = self.client.post(
                    '/api/v1/auth/login/',
                    {'username': 'testuser', 'password': 'wrong'},
                    HTTP_X_FORWARDED_FOR='1.1.1.1, 203.0.113.5',
                )
                r2 = self.client.post(
                    '/api/v1/auth/login/',
                    {'username': 'testuser', 'password': 'wrong'},
                    HTTP_X_FORWARDED_FOR='9.9.9.9, 203.0.113.5',
                )
                r3 = self.client.post(
                    '/api/v1/auth/login/',
                    {'username': 'testuser', 'password': 'wrong'},
                    HTTP_X_FORWARDED_FOR='8.8.8.8, 203.0.113.5',
                )
                self.assertEqual(r1.status_code, status.HTTP_401_UNAUTHORIZED)
                self.assertEqual(r2.status_code, status.HTTP_401_UNAUTHORIZED)
                self.assertEqual(r3.status_code, status.HTTP_429_TOO_MANY_REQUESTS)

                # Register throttle
                for idx in range(2):
                    res = self.client.post('/api/v1/auth/register/', {
                        'email': f'throttle{idx}@pitwall.app',
                        'first_name': 'Ali',
                        'last_name': 'Veli',
                        'password': 'StrongPassword2026!',
                    }, HTTP_X_FORWARDED_FOR='198.51.100.7')
                    self.assertEqual(res.status_code, status.HTTP_201_CREATED)
                reg_blocked = self.client.post('/api/v1/auth/register/', {
                    'email': 'throttle2@pitwall.app',
                    'first_name': 'Ali',
                    'last_name': 'Veli',
                    'password': 'StrongPassword2026!',
                }, HTTP_X_FORWARDED_FOR='198.51.100.7')
                self.assertEqual(reg_blocked.status_code, status.HTTP_429_TOO_MANY_REQUESTS)

                # Password reset throttle
                for _ in range(2):
                    pr = self.client.post(
                        '/api/v1/auth/password-reset/',
                        {'email': 'nobody@pitwall.app'},
                        HTTP_X_FORWARDED_FOR='198.51.100.8',
                    )
                    self.assertEqual(pr.status_code, status.HTTP_200_OK)
                pr_blocked = self.client.post(
                    '/api/v1/auth/password-reset/',
                    {'email': 'nobody@pitwall.app'},
                    HTTP_X_FORWARDED_FOR='198.51.100.8',
                )
                self.assertEqual(pr_blocked.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        finally:
            cache.clear()

    def test_registration_enforces_password_strength_and_normalizes_email(self):
        # 1. Zayıf / tamamen sayısal / kısa şifreler reddedilmeli
        for weak_pw in ('123', '12345678', 'password'):
            res = self.client.post('/api/v1/auth/register/', {
                'email': 'weak@pitwall.app',
                'first_name': 'Zeynep',
                'last_name': 'Demir',
                'password': weak_pw,
            })
            self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

        # 2. Büyük/küçük harf ve boşluk içeren e-posta normalize edilmeli
        ok_res = self.client.post('/api/v1/auth/register/', {
            'email': '  New.Member@PitWall.APP  ',
            'first_name': '  Can  ',
            'last_name': '  Yılmaz ',
            'password': 'StrongFormula2026!',
        })
        self.assertEqual(ok_res.status_code, status.HTTP_201_CREATED)
        created = User.objects.get(email='new.member@pitwall.app')
        self.assertEqual(created.username, 'new.member@pitwall.app')
        self.assertEqual(created.first_name, 'Can')
        self.assertEqual(created.last_name, 'Yılmaz')

        # 3. Aynı e-postanın farklı büyük harfli hali tekrar kayıt olamamalı
        dup_res = self.client.post('/api/v1/auth/register/', {
            'email': 'NEW.MEMBER@pitwall.app',
            'first_name': 'Can',
            'last_name': 'Yılmaz',
            'password': 'StrongFormula2026!',
        })
        self.assertEqual(dup_res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_resolve_secret_key_production_guard(self):
        from django.core.exceptions import ImproperlyConfigured
        from config.settings import INSECURE_DEFAULT_SECRET_KEY, resolve_secret_key

        with self.assertRaises(ImproperlyConfigured):
            resolve_secret_key('', False, ['gunicorn'])

        with self.assertRaises(ImproperlyConfigured):
            resolve_secret_key(INSECURE_DEFAULT_SECRET_KEY, False, ['gunicorn'])

        self.assertEqual(
            resolve_secret_key('prod-super-secret-value-1234567890', False, ['gunicorn']),
            'prod-super-secret-value-1234567890',
        )
        self.assertEqual(
            resolve_secret_key('', False, ['manage.py', 'collectstatic']),
            INSECURE_DEFAULT_SECRET_KEY,
        )
        self.assertEqual(
            resolve_secret_key('', True, ['manage.py', 'runserver']),
            INSECURE_DEFAULT_SECRET_KEY,
        )

    def test_get_put_methods_for_presence_notifications_and_me_profile(self):
        from apps.accounts.models import Notification

        # 1. GET /api/v1/presence/ping/ son görülme zamanını güncellemeden aktif kullanıcıları döner
        self.client.force_authenticate(user=self.user)
        self.assertIsNone(self.user.last_seen_at)
        presence_get = self.client.get('/api/v1/presence/ping/')
        self.assertEqual(presence_get.status_code, status.HTTP_200_OK)
        self.assertEqual(presence_get.data['count'], 0)
        self.user.refresh_from_db()
        self.assertIsNone(self.user.last_seen_at)

        # 2. GET/PUT /api/v1/notifications/<id>/ ve /read/
        notif = Notification.objects.create(
            recipient=self.user,
            type="announcement",
            title="Test bildirimi",
            message="Detay metni",
            is_read=False,
        )
        n_get = self.client.get(f'/api/v1/notifications/{notif.id}/')
        self.assertEqual(n_get.status_code, status.HTTP_200_OK)
        self.assertFalse(n_get.data['is_read'])

        n_put = self.client.put(f'/api/v1/notifications/{notif.id}/', {'is_read': True}, format='json')
        self.assertEqual(n_put.status_code, status.HTTP_200_OK)
        self.assertTrue(n_put.data['is_read'])

        n_read_get = self.client.get(f'/api/v1/notifications/{notif.id}/read/')
        self.assertEqual(n_read_get.status_code, status.HTTP_200_OK)
        self.assertTrue(n_read_get.data['is_read'])

        # 3. PUT /api/v1/auth/me/ ile ad/soyad ve avatar güncelleme
        me_put = self.client.put(
            '/api/v1/auth/me/',
            {'first_name': '  Ali  ', 'last_name': '  Can  ', 'avatar': 'blue'},
            format='json',
        )
        self.assertEqual(me_put.status_code, status.HTTP_200_OK)
        self.assertEqual(me_put.data['first_name'], 'Ali')
        self.assertEqual(me_put.data['last_name'], 'Can')
        self.assertEqual(me_put.data['avatar'], 'blue')

        bad_me_put = self.client.put('/api/v1/auth/me/', {'first_name': '   '}, format='json')
        self.assertEqual(bad_me_put.status_code, status.HTTP_400_BAD_REQUEST)





