# PitWall API Sözleşmesi

Taban URL: `/api/v1/`
Kimlik Doğrulama: `Authorization: Bearer <access>`

Bu belge, güncel uç noktaları (endpoints), desteklenen HTTP metotlarını ve 4 kademeli rol yetki matrisini (`captain`, `department_lead`, `lead`, `member`) listeler.

| Metot | Yol | Yetkili Rol | Açıklama |
|---|---|---|---|
| `GET`, `HEAD` | `/health/` | Herkes | Sistem sağlık ve DB kontrolü → `200 {"status":"healthy","service":"pitwall-backend","database":"connected"}` |
| `POST` | `/auth/register/` | Herkes | Yeni üyelik başvurusu (`is_active=False`, kaptan onayı bekler) |
| `POST` | `/auth/login/` | Herkes | `{username / email, password}` → `{access, refresh}` |
| `POST` | `/auth/refresh/` | Herkes | `{refresh}` → `{access, refresh}` (`token_version` doğrulamalı token rotation) |
| `POST` | `/auth/password-reset/` | Herkes | Şifre sıfırlama bağlantısı gönderme |
| `POST` | `/auth/password-reset/validate/` | Herkes | Sıfırlama token doğrulama |
| `POST` | `/auth/password-reset/confirm/` | Herkes | Yeni şifre belirleme (`token_version` artırır) |
| `POST` | `/auth/change-password/` | Giriş yapmış tümü | Mevcut şifreyle şifre değiştirme (eski oturumları düşürüp yeni token döner) |
| `GET`, `PUT`, `PATCH` | `/auth/me/` | Giriş yapmış tümü | Profil bilgisi (`first_name`, `last_name`, `avatar`, `accessible_unit_ids`, `writable_unit_ids`, `can_comment_all_units`) görüntüleme ve güncelleme |
| `GET` | `/organizations/` | Org üyeleri | Organizasyon listesi |
| `GET`, `PUT`, `PATCH`, `DELETE`, `POST` | `/organizations/{id}/` | Okuma: Tümü · Yazma: `captain` | Organizasyon detay ve yönetim işlemleri |
| `GET` | `/units/` | Org üyeleri | Birimler (`?scope=all`, `?scope=write`) |
| `POST`, `PUT`, `PATCH`, `DELETE` | `/units/`, `/units/{id}/` | `captain` | Birim oluşturma/güncelleme/silme (`?transfer_to=<id>` taşıyarak sil, `?force=true` kalıcı sil) |
| `GET` | `/projects/` | Org üyeleri | Projeler (`?include_archived=true`) |
| `POST`, `PUT`, `PATCH`, `DELETE` | `/projects/`, `/projects/{id}/` | `captain`, `department_lead`, `lead` | Proje oluşturma, güncelleme, arşivleme ve silme |
| `GET` | `/members/` | Org üyeleri | Ekip üyeleri (`?status=pending\|all` sadece `captain` için ek filtreler) |
| `GET`, `PUT`, `PATCH`, `DELETE` | `/members/{id}/` | `captain` | Üye rol/birim güncelleme, onaylama, pasife alma veya bekleyen başvuruyu silme |
| `POST` | `/members/transfer-captain/` | `captain` | Atomik kaptanlık devri |
| `GET` | `/tasks/`, `/tasks/{id}/` | Org üyeleri | Görev listesi (`?status=&unit=&project=&assignee=&overdue=true`) ve detay |
| `POST` | `/tasks/` | `captain`, `department_lead`, `lead` | Kendi yazma kapsamındaki birime görev oluşturma |
| `PUT`, `PATCH` | `/tasks/{id}/` | Yazma yetkili tümü / `member` (`status`, `order`) | Görev güncelleme (`member` yalnızca `status` ve `order` değiştirebilir) |
| `DELETE` | `/tasks/{id}/` | `captain`, `department_lead`, `lead` (kendi yazma kapsamı) | Görev silme |
| `GET`, `POST` | `/tasks/{id}/activities/` | Okuma: Org üyeleri · Yorum `POST`: Yetkili roller + `department_lead` | Görev aktivitelerini listeleme ve yorum ekleme |
| `GET`, `PUT`, `PATCH`, `DELETE` | `/tasks/{id}/activities/{activity_id}/` | Okuma: Org üyeleri · Düzenle: Yorum yazarı · Sil: Yazar veya yazma yetkili rol | Tekil yorumu görüntüleme, düzenleme ve silme |
| `GET`, `POST` | `/tasks/{id}/subtasks/` | Okuma: Org üyeleri · `POST`: Yazma yetkili | Görev alt görevlerini listeleme ve ekleme |
| `GET`, `PUT`, `PATCH`, `DELETE` | `/tasks/{id}/subtasks/{subtask_id}/` | `PUT`/`PATCH`: Yazma yetkili (`member` sadece `is_completed`) · `DELETE`: Yazma yetkili | Tekil alt görevi okuma, güncelleme ve silme |
| `GET` | `/stats/summary/` | Org üyeleri | Pano üstündeki özet sayaçlar (`total`, `todo`, `in_progress`, `review`, `done`, `overdue`) |
| `GET` | `/notifications/` | Giriş yapmış tümü | Kullanıcının erişebildiği bildirimler (`?status=unread`) |
| `GET`, `PUT`, `PATCH` | `/notifications/{id}/`, `/notifications/{id}/read/` | Giriş yapmış tümü | Tekil bildirim okuma ve okundu/okunmadı güncelleme |
| `POST` | `/notifications/mark-all-read/` | Giriş yapmış tümü | Tüm okunmamış bildirimleri okundu işaretleme |
| `GET` | `/notifications/unread-count/` | Giriş yapmış tümü | Okunmamış bildirim sayısı |
| `GET`, `POST` | `/presence/ping/` | Giriş yapmış tümü | `GET`: aktif kullanıcıları salt oku · `POST`: `last_seen_at` güncelle + listele |
| `POST` | `/presence/leave/` | Giriş yapmış tümü | Oturum kapatırken `last_seen_at` temizleme |

*Not: Detaylı JSON/OpenAPI şemasını incelemek veya canlı denemek için backend'deki `/api/docs/` (Swagger UI) ve `/api/schema/` uçlarını kullanabilirsiniz.*
