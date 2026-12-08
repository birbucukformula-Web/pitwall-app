# PitWall — Faz 4 Uygulama Planı ve Teknik İyileştirme Yol Haritası

Bu dosya; Faz 3'ün tamamlanması, 4 kademeli rol hiyerarşisinin (`c1d2776`) canlıya alınması ve e-posta ile şifre sıfırlama (`bd317fa`) test sürecinin ardından yapılan tam kapsamlı mühendislik incelemesine göre hazırlanmıştır.

**Amaç:** Kaptan ve ekiple görüşülüp karar verilecek güvenlik tercihlerini netleştirmek, vitrindeki yarım/mock ekranları tamamlamak, performans/ölçeklenme risklerini gidermek ve Faz 4 ürün özelliklerini sıraya koymaktır.

---

## 🧭 Mevcut Durum Özeti (Karar Öncesi Tablo)

| Dal (`branch`) | Durum | İçerik |
|---|---|---|
| `main` (`c1d2776`) | Yayında | 4 kademeli hiyerarşi (`captain`, `department_lead`, `lead`, `member`), çapraz birim yorum, atomik kaptanlık devri, birim kısayolları |
| `dev` (`bd317fa`) | Testte | E-posta ile şifre sıfırlama (`/forgot-password`, `/reset-password`) ve Profil → Şifre Değiştir *(Canlı test için Render'da henüz e-posta API key tanımlı değil; kaptan güvenlik kararına göre ayarlanacak)* |

---

## 🤝 Kaptan İle Karar Verilecek Açık Konular

### Karar 1 — Şifre Sıfırlama Güvenlik Modeli
`dev` dalında geliştirilen e-posta sıfırlama akışında **"üye e-postasının çalınması veya dış e-posta servisine (Brevo/Resend) güvenmeme"** riskine karşı aşağıdaki 3 seçenekten biri seçilecek:

| Seçenek | Nasıl Çalışır? | Artısı | Eksisi / Maliyeti |
|---|---|---|---|
| **Seçenek A — Hibrit Güvenlik *(Önerilen)*** | Normal e-posta bağlantısı gider **ama** kritik roller (`captain`, `department_lead`) veya kaptanın belirlediği kişiler için ek olarak **Authenticator 2FA (6 haneli kod)** ya da **Kaptan Onayı** gerekir. Şifre değiştiğinde tüm eski oturumlar düşer ve kaptana uyarı bildirimi gider. | Kullanım kolaylığı + mail çalınsa bile kritik hesaplar ele geçirilemez | Geliştirme süresi biraz daha fazla (TOTP/2FA veya onay kuyruğu) |
| **Seçenek B — Sıfır Dış Servis (Sadece Kaptan Kontrollü)** | `Brevo`/`Resend` hiç kullanılmaz. Üye giriş ekranından sıfırlama talebi yollar → talep **Ayarlar'da Kaptan paneline** düşer → Kaptan tek tıkla 30 dk geçerli tek kullanımlık link/geçici kod üretip üyeye güvenli kanaldan iletir. | Dış servise veri çıkmaz, e-posta çalınma riski sıfırdır | Üye kaptan onaylayana kadar bekler |
| **Seçenek C — Standart E-posta + Hızlı Sertleştirme** | E-posta bağlantısı olduğu gibi kalır (`Brevo`/`Resend` veya takım SMTP); üzerine **eski JWT oturumlarını anında iptal etme + rate limit + kaptana güvenlik uyarısı** eklenir. | En hızlı çözüm, üye kendi işini anında görür | Kişinin kendi mail kutusu ele geçirilirse sıfırlama linkini de alabilir |

**Seçilen seçenek:** *(Kaptan görüşmesi sonrası buraya işlenecek)*

---

### Karar 2 — Yarım / Mock Vitrin Ekranları Stratejisi
- [x] **Seçenek 1 (Tavsiye Edilen):** Backend'i hemen yazılmayacak sekmeler (`Files`, `Wiki`, `Milestones`, `Dashboard Bütçe Kartı`, `ProjectSettings` pasif butonlar) ekibin kafa karışıklığı yaşamaması için geçici olarak gizlensin / **"Yakında"** etiketiyle kilitlensin; önce **Duyurular** gibi en sık kullanılacak modül gerçeğe alınsın. *(Adım 2'de uygulanacak)*
- [ ] **Seçenek 2:** Tüm sekmeler için sırayla backend ve frontend CRUD tamamlanana kadar dokunulmasın.

---

## 🚀 Faz 4 Uygulama Adımları (Öncelik Sırasıyla)

### 🔹 F4-Adım 1 — Güvenlik ve Oturum Sertleştirmesi (`P0 — Kritik`)
- [ ] **Karar 1'in uygulanması:** Kaptanla seçilen Şifre Sıfırlama Güvenlik Modelinin (Seçenek A / B / C) tamamlanması ve test edilmesi.
- [x] **API Hız Sınırı (Rate Limiting):** `backend/config/settings.py` içinde `REST_FRAMEWORK` ayarlarına `DEFAULT_THROTTLE_CLASSES` / `DEFAULT_THROTTLE_RATES` ve `NUM_PROXIES` eklendi (`/auth/login/`, `/auth/refresh/`, `/auth/register/`, `/auth/password-reset/` brute-force ve mail spam koruması).
- [x] **JWT Oturum İptali (Token Revocation):** `User.token_version` + `PitwallJWTAuthentication` + `CustomTokenRefreshSerializer` ile şifre sıfırlandığında, şifre değiştirildiğinde veya kaptan bir üyeyi pasife aldığında/rolünü değiştirdiğinde mevcut access/refresh token'lar anında geçersiz kılındı.
- [x] **Kayıt Güvenliği (`UserRegistrationSerializer`):** Kayıt sırasında Django `validate_password` kontrolünün çalıştırılması ve e-posta adresinin küçük harf/boşluk normalizasyonuyla (`strip().lower()`) işlenmesi eklendi.
- [x] **Production `SECRET_KEY` Koruması:** `settings.py` içinde `DEBUG=False` iken env üzerinden güvenli `SECRET_KEY` gelmezse (`test` / `collectstatic` dışında) `ImproperlyConfigured` hatası verdirme eklendi.
- [ ] **Multi-Tenant Kayıt İzolasyonu (Çoklu Takım Planlanıyorsa):** Kayıt olanların organizasyonsuz ortak `pending` havuzunda birikmesi yerine **organizasyon davet kodu / davet linki** sistemine geçilmesi.

---

### 🔹 F4-Adım 2 — Yarım / Mock Ekranların Kapatılması (`P1 — Ürün Bütünlüğü`)
- [ ] **Duyurular (`Announcements.tsx`) → Gerçek Backend API:**
  - Sabit mock liste, hardcoded `"captain"` rolü ve hardcoded `"Lidya Su"` yazarının kaldırılması.
  - `Announcement` modeli, CRUD endpoint'leri ve seçilen departman/birim üyelerine `Notification` (`announcement` tipi) üretimi.
- [ ] **Backend Eksik `GET` / `PUT` Metotlarının ve Yetkilerinin Tamamlanması:**
  - `tasks/{id}/subtasks/{subtask_id}/`: Mevcut `PATCH`/`DELETE` yanına eksik **`GET` ve `PUT`** metotlarının eklenmesi.
  - `tasks/{id}/activities/{activity_id}/`: Tekil yorum/aktivite için **`GET` / `PUT` / `PATCH` / `DELETE`** uçlarının eklenmesi.
  - `presence/ping/` (`PresencePingView`): Salt okuma amaçlı **`GET`** desteğinin eklenmesi (şu an sadece `POST`).
  - `notifications/{id}/`: Tekil bildirim detayı için **`GET`** ucunun eklenmesi (şu an yalnızca `/read/` üzerinde `PUT`/`PATCH` var).
  - `auth/me/` (`UserMeUpdateSerializer`): `PUT`/`PATCH` ile yalnızca `avatar` değil `first_name` / `last_name` alanlarının da güncellenebilmesi.
  - `organizations/{id}/` (`OrganizationViewSet`): Mevcut `PUT`/`PATCH`/`DELETE` işlemlerine `IsCaptain` yetki kısıtının eklenmesi (şu an tüm giriş yapmış üyelere açık).
  - `docs/API.md` ↔ `/api/docs/` senkronizasyonu: Gerçek `GET`/`PUT`/`PATCH`/`POST`/`DELETE` metotlarının (ör. çalışmayan `POST /members/` kaydının düzeltilmesi dahil) dokümanla birebir eşitlenmesi.
- [ ] **Proje Detay Sekmelerinin Netleştirilmesi:**
  - `ProjectDashboardTab.tsx`: Geçici `budgetPreview` sabit verisinin kaldırılması veya gerçek bütçe API'sine bağlanması.
  - `ProjectFilesTab.tsx`, `ProjectWikiTab.tsx`, `ProjectMilestonesTab.tsx`, `ProjectSettingsTab.tsx`: Karar 2 doğrultusunda ya gerçek API'ye bağlanması ya da hazır olana kadar gizlenip/etiketlenmesi.
- [ ] **Çalışmayan Ayar Kontrollerinin Bağlanması:**
  - `Login.tsx` içindeki **"Beni hatırla"** (`rememberMe`) kutucuğunun `AuthContext.tsx` içinde `localStorage` vs `sessionStorage` ayrımıyla gerçekten çalışması.
  - `Settings.tsx` içindeki bildirim tercihlerinin (`taskNotifications`, `announcementNotifications`, `deadlineNotifications`) veritabanına kaydedilip bildirim üretimini kontrol etmesi.
- [ ] **Takvim (`Calendar.tsx`) Yetki & Kalıntı Temizliği:**
  - `+ Yeni Görev` butonunun yalnızca `writable_unit_ids.length > 0` olan kullanıcılara gösterilmesi.
  - Geliştirme amaçlı `calendarMockTasks` fixture kullanımının prod koddan temizlenmesi.

---

### 🔹 F4-Adım 3 — Performans ve Ölçeklenebilirlik (`P2`)
- [ ] **Dashboard N+1 HTTP İsteğinin Kaldırılması:** `ProjectDashboardTab.tsx` içinde her görev için ayrı `GET /tasks/<id>/activities/` çağrısı yerine tekil `GET /api/v1/activities/?unit=<id>` endpoint'inin oluşturulması.
- [ ] **Sayfalama (Pagination):** `settings.py` içine `DEFAULT_PAGINATION_CLASS` eklenerek `TaskViewSet`, `MemberListView` ve aktivite listelerinin büyüdüğünde API yanıtını kilitlemesinin önlenmesi.
- [ ] **Presence & Bildirim Yük Optimizasyonu:** 35 saniyede bir DB'ye yazan `useActiveUsers.ts` (`/presence/ping/`) ve 30 saniyelik bildirim polling'inin yükünün azaltılması (cache/ETag, sayfa odağı kontrolü; orta vadede SSE/WebSocket).
- [ ] **Avatar & Dosyaların Obje Depolamaya Taşınması:** `User.avatar` alanındaki Base64 `TextField` (`MAX_AVATAR_LENGTH = 400_000`) yapısının PostgreSQL dışına çıkarılıp **Cloudflare R2 / Supabase Storage** üzerine taşınması.

---

### 🔹 F4-Adım 4 — Üretkenlik, Otomasyonlar ve Ergonomi (`Faz 4 Ürün Özellikleri`)
- [ ] **Yaklaşan Teslim Tarihi Hatırlatıcıları:** `Notification` modelindeki hazır `due_date` tipi için günlük zamanlanmış görev (teslim tarihine 24 saat kala otomatik bildirim).
- [ ] **Görev Link & Ek Yönetimi (Attachments):** Görev içine Drive, CAD, GitHub veya fotoğraf/PDF eki ekleme.
- [ ] **Soft Delete / Görev Arşivleme:** Yanlışlıkla silinen görev ve yorum/aktivite geçmişini kaybetmemek için `is_archived` ve geri getirme desteği.
- [ ] **Alt Görev (`Subtask`) Geliştirmesi:** Mevcut alt görev listesine madde bazlı sorumlu (`assigned_to`) ve kart üzeri ilerleme özeti eklenmesi.
- [ ] **Hızlı Görev Ekleme (Inline Quick-Add) & Pano Hızlı Filtreleri:** Kolon altından modal açmadan görev ekleme; tek tıkla *"Bana Atananlar"*, *"Gecikenler"*, *"Bu Hafta Bitenler"* filtresi.
- [ ] **Liste / Tablo Görünümü (List View) & Dahili Wiki (Markdown):** Kanban ve Takvim dışında Excel/Notion benzeri satır görünümü ve gerçek Markdown destekli Takım Wiki'si.

---

### 🔹 F4-Adım 5 — Test, CI/CD ve Repo Hijyeni (`P3`)
- [ ] **GitHub Actions CI Pipeline:** `.github/workflows/ci.yml` eklenerek her push/PR'da otomatik `python manage.py test`, `tsc -b`, `npm run build` ve `eslint` çalıştırılması.
- [ ] **Frontend Test Altyapısı:** `frontend/package.json` içine Vitest + React Testing Library (ve kritik akışlar için E2E test) kurulması.
- [ ] **ESLint Borcu & Kök Dizin Temizliği:** Mevcut dosyalardaki (`Settings.tsx` vb.) birikmiş TypeScript/ESLint hatalarının temizlenmesi; repo kökündeki kullanılmayan eski `src/` klasörü ile kökteki `package-lock.json` kalıntısının temizlenmesi.
