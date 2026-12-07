# PitWall Mobil (Flutter) — Faz 1 Dosya Sahiplik Planı

Mobil klasör: `mobile/flutter/`. Branch: `feat/mobile-flutter`.

## Kurallar

- Her dosyanın bir **sahibi** var. Sahip değiştirmek için kendi PR'ını açar.
- Her PR'ı **diğer kişi** inceler ve onaylar.
- Kişi 2'nin işi ekran çizmek değil, Kişi 1'in ekranlarına bağlanacak hazır veriyi sağlamaktır.
- Modeller ve repository'ler değişirse, ekranı etkileyen kısım Kişi 1'e bildirilir.

## Mobil dosya sahipliği

| Dosya / klasör | Sahip | Gözden geçiren | Not |
|---|---|---|---|
| `lib/ui/theme/`, `lib/ui/widgets/` | Kişi 1 | Kişi 2 | Tema, TaskCard, durum ve gecikti rozetleri, avatar grubu |
| `lib/ui/screens/` | Kişi 1 | Kişi 2 | Ana sayfa, görev listesi, detay, oluştur/düzenle formu, profil, arama |
| `lib/ui/states/` | Kişi 1 | Kişi 2 | Yükleniyor, boş, hata, "sunucu uyanıyor" ekranları |
| `lib/app/router.dart` | Kişi 1 | Kişi 2 | go_router ve navbar. Auth yönlendirmesini Kişi 2 inceler |
| `lib/data/models/` | Kişi 2 | Kişi 1 | `Task`, `Project`, `User`, `Unit`. Toleranslı alanlar, nullable kararları |
| `lib/data/repositories/` | Kişi 2 | Kişi 1 | `TasksRepository` vb. |
| `lib/data/api/` | Kişi 2 | Kişi 1 | dio, interceptor, hata sınıfları |
| `lib/data/storage/` | Kişi 2 | Kişi 1 | flutter_secure_storage |
| `lib/data/providers/` | Kişi 2 | Kişi 1 | Riverpod sağlayıcıları. Kişi 1 bunları ekranda kullanır |
| `test/data/` | Kişi 2 | Kişi 1 | Token yenileme ve repository testleri |
| `test/ui/` | Kişi 1 | Kişi 2 | Widget testleri |
| `pubspec.yaml` | Kişi 2 | Kişi 1 | Paket eklemeleri ortak onayla |
| `mobile/flutter/README.md` | Kişi 2 | Kişi 1 | |

## Yük dengesi

Kişi 2'de veri katmanı, token yenileme, rol kontrolü, CI ve QA birikiyor. Kişi 1'de tasarım ve tüm ekran işleri var. Kişi 2 yetişemezse Kişi 1 sahte veriyle ilerleyebilir.
