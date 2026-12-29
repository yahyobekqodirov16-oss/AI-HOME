# AI HOME: hammom ta'miri katalogi

Telegram bot va Mini App. Mijoz xona o'lchamini, uslubni va smeta darajasini tanlaydi. Dastur material miqdorini va taxminiy narxni hisoblaydi, xona chizmasini chizadi va PDF katalogni chatga yuboradi. Rasm yuborilsa, rozilik bilan Gemini qisqa izoh yozadi.

## Bo'limlar

- **Bosh sahifa**: mijozlar uylari va fikrlari, nechta odam foydalangani (bazadan sanaladi, adminlar kirmaydi) va katalog tuzishning ikki yo'li.
- **O'zim tuzaman**: 3 savol, keyin 3D ustaxona. Jihoz joyi, eshik, ranglar va har bir jihozning darajasi tanlanadi, narx darhol o'zgaradi.
- **AI tuzib bersin**: o'lcham, istak va byudjet. AI faqat tanlaydi, miqdor va narxni kod hisoblaydi. Rozilik yoki Gemini kaliti bo'lmasa, oddiy qoidalar tanlaydi (`server/services/design.ts`).
- **Kataloglar**, **Xom ashyo** (narx, do'kon, maslahat), **Kalkulyatorlar** (`shared/calculators.ts`), **Uslublar**, **Maslahatlar**, **Yordam**.
- **Boshqaruv**: arizalar, mijozlar fikri, do'konlar, narxi yo'q materiallar, ish haqi, statistika.

Mijozlar fikri faqat haqiqiy odamlarniki bo'lsin: mijoz rozilik beradi, admin "Ko'rinadi" qiladi, shundan keyin chiqadi. Rasmlar bazada, videolar Telegram'da turadi (20 MB gacha).

> Bazaga qo'shiladigan boshlang'ich do'konlar, telefonlar va narxlar **o'ylab topilgan namuna**. Haqiqiy mijozga ko'rsatishdan oldin admin sahifasida haqiqiy do'kon qo'shing va namuna do'konlarni yashiring. Ish haqi narxlarini ham o'zgartiring.

## Tuzilishi

| Papka | Vazifasi |
| --- | --- |
| `shared/` | Hisob qoidalari, xona chizmasi, turlar. Ham server, ham ilova ishlatadi |
| `server/` | API (Hono), bot (grammY), baza (Drizzle), PDF (react-pdf), Gemini |
| `src/` | Mini App (React, Vite) |
| `api/index.ts` | Vercel funksiyasi, `server/` ni ishga tushiradi |
| `drizzle/` | Baza migratsiyalari |

Miqdor va narxni faqat `shared/estimate.ts` hisoblaydi, sun'iy intellekt ularga aralashmaydi.

## Ishga tushirish (Vercel + Neon)

1. Shu repozitoriyni Vercel'ga ulang va loyihaning Storage bo'limida Neon bazasini qo'shing. `DATABASE_URL` o'zi kiritiladi.
2. @BotFather'da bot oching.
3. Vercel'da Settings, Environment Variables bo'limiga kiriting:
   - `BOT_TOKEN`: bot tokeni, faqat Production uchun.
   - `ADMIN_TELEGRAM_IDS`: narxlarni tahrirlaydigan va arizalarni oladigan odamning Telegram ID raqami. Botga `/id` yozsangiz, u raqamni aytadi. Ariza xabari kelishi uchun admin ham botda /start bosgan bo'lishi kerak.
   - `GEMINI_API_KEY`: ixtiyoriy, AI dizayner va rasm tahlili uchun.
4. Qayta deploy qiling. Jadvallar, namuna narxlar, bot webhook'i va menyu tugmasi yig'ilish paytida o'zi sozlanadi (`scripts/vercel-prepare.ts`).

Vercel'ning bepul Hobby tarifi faqat notijorat foydalanish uchun. Pul ishlay boshlasangiz, Pro tarifi kerak.

## Kompyuterda ishlash

```bash
npm run dev:api      # API, 3001-port
npm run dev:web      # Mini App, /api so'rovlari 3001-portga o'tadi
npm run dev:plan     # uy rejasi muharriri (vendor/floorcery), 5174-port
npm run typecheck
TEST_DATABASE_URL=postgres://postgres@localhost:5432/aihome_test npm test
```

`TEST_DATABASE_URL` berilmasa, bazaga bog'liq testlar o'tkazib yuboriladi. Test bazasi har safar tozalanadi, shuning uchun nomi `_test` bilan tugashi shart.

`server/` ichida `.tsx` fayl ishlatmang: Vercel ularni funksiyaga qo'shmaydi.

Boshqa loyihalardan olingan kod: [THIRD_PARTY.md](THIRD_PARTY.md).

## Har kungi ish

- **Arizalar va statistika** (admin): mijoz arizalari, ularning holati va qaysi havoladan qancha mijoz kelgani. Har bir videoga alohida havola bering: `t.me/bot_nomi?start=video1`.
- **Narxlarni jadvaldan yuklash** (admin): jadvalni nusxalang, Excel yoki Google Sheets'da "narx" ustunini to'ldiring va qaytarib qo'ying.

## Ekranlar qoidasi

- Bitta ekranda bitta savol yoki bitta mavzu, pastda bitta asosiy tugma (`Page` ning `action` qismi).
- Ilovaning maqsadi bitta gap: hammom ta'miriga nima kerak va qancha turishini oldindan bilish. Asosiy yo'l: o'lcham, ko'rinish, PDF katalog. Yangi narsa shu yo'lni uzaytirsa, uni alohida bo'limga qo'ying.
- Bitta narsaning nomi hamma joyda bir xil. Gemini kaliti bo'lmasa, "AI" emas, "Dastur" deb yozing (`config.aiEnabled`).
- Ma'lum narsani so'ramang (shahar oldindan tanlangan). Xato yozuvi maydonning tagida chiqadi.
- Boshqadan olingan qism ham shu qoidalarga bo'ysunadi: nomli tugmalar, bizning ranglar, yorug' va qorong'i rejim.
- O'zi tuzadigan mijoz yo'li: 3 savol (o'lcham, dush yoki vanna, uslub), 3D ustaxona, keyin natija. Smeta darajasi natijada, narx yonida tanlanadi.
- Batafsil ro'yxatlar alohida ekranda. Yangi bo'lim qo'shsangiz, uni `NavRow` qatori qilib qo'shing, natija ekranini uzaytirmang.
- Namuna narx, topilmagan narx, Toshkent narxi va eskirgan sana haqidagi ogohlantirishlarni olib tashlamang.
- Ranglar brandbookdan (`src/styles.css` boshida). Telegram'dan faqat yorug' yoki qorong'i rejim olinadi.
- AI chizgan rasm katta ko'rinsa, ustida shu yozilgan bo'lsin. Umumiy qismlar `src/components/ui.tsx` da.

## 3D ko'rinish

3D ustaxona va katalog sahifasi xonani [three.js](https://threejs.org) bilan chizadi (`src/three`). U faqat kerak bo'lganda yuklanadi. PDF uchun 3D rasmni ham telefon chizadi.
Jihozlar modeli (`src/three/models/*.glb`) tayyor holda repoda turadi. Ularni o'zgartirish uchun:

```bash
git clone https://github.com/sudhir9297/pascal-cluster /tmp/pascal-cluster
git -C /tmp/pascal-cluster checkout 357338ddb7e042498fca7b6e6ee2054edbeb70b7
npm run models -- /tmp/pascal-cluster
```
