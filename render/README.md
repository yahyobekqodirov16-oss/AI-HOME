# Katalog rasmlarini chizadigan dastur

Mijoz ilovada katalog buyurtma qiladi. Shu dastur kompyuterda ishlab, navbatdagi uylarni oladi, rasmlarini Blender (Cycles) bilan chizadi va serverga qaytaradi. Server PDF yig'ib, mijozga Telegramda yuboradi.

## Windows'da ishga tushirish

1. Papkani istalgan joyga oching, masalan `D:\ai-home-rasm`.
2. Botga `/kompyuter` deb yozing. Kelgan `sozlama.txt` faylini shu papkaga qo'ying. Uni hech kimga bermang: ichida kalit bor.
3. `boshlash.bat` ustiga ikki marta bosing. Birinchi marta kerakli dasturlar yuklanadi (1 GB atrofida), keyin darrov ishlaydi.

Kuniga bir marta yoqib, "Navbat bo'sh" degan yozuv chiqquncha qoldirish yetadi. Oynani yopsangiz, qolgan rasmlar keyingi safar davom etadi.

Har safar avval bitta kichik sinov rasmi chiziladi. U chiqmasa, dastur buyurtmalarga tegmasdan to'xtaydi va sababini yozadi. Windows'da Microsoft Visual C++ qo'shimchasi yetishmasa, `boshlash.bat` uni Microsoft saytidan o'zi o'rnatadi (Windows ruxsat so'raydi).

Videokarta drayveri yangi bo'lsin. Videokarta ishlamasa, dastur protsessorda chizadi, faqat sekinroq.

## Fayllar

- `worker.py`: navbat bilan gaplashadi. `python worker.py bir` navbat bo'shashi bilan to'xtaydi.
- `blender.py`: sahnani Blender bilan chizadi.
- `draw.py`: xuddi shu sahnani Mitsuba 3 bilan chizadi. Videokartasiz server uchun zaxira: `pip install mitsuba pyoidn`.
- `get_assets.py`: material va modellarni Poly Haven'dan (CC0) yuklaydi. Tayyor mebel modellari (nomi `abo-` bilan boshlanadi, CC BY 4.0) buyurtmada uchraganda bittalab yuklanadi.
- `plants.py`: daraxt va gullar.

Sahna fayli bitta joyda, serverda tayyorlanadi. Shuning uchun keyin boshqa kompyuter yoki pullik serverga ko'chirish uchun faqat shu papka va `sozlama.txt` kerak.
