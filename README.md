# AI HOME: uyni noldan loyihalash

Telegram bot va Mini App: uyning rejasi, tashqi ko'rinishi va xonalari. Mijoz butun uyni noldan qiladi yoki faqat keragini tanlaydi, har bo'lim alohida ham ishlaydi.

**Butun uy.** Yer o'lchami, qavat, yotoqxona soni va ko'rinishdan bitta uy modeli tuziladi (`shared/house-maker.ts`). Hamma narsa shu modeldan chiqadi, shuning uchun raqamlar hamma joyda bir xil:

- 2D chizmalar: `shared/drawing.ts` (reja, fasadlar, kesim, yer), ekranda `SheetSvg`, PDF'da `server/pdf/house.ts`
- 3D telefonda: uy va hovli `src/three` da, xonalar `vendor/openplan3d` da (OpenPlan3D asosida). Kompyuterdagi yuqori grafika `server/scene` dan chiqadi, ikkalasi bitta uy modelidan yasaladi
- mijoz tanlovi (reja, o'lcham, shift, devor, pol, eshik, mebel, gilam): `shared/house-look.ts`, `shared/house-edit.ts`
- hovli va undagi binolar: `shared/yard.ts`, `shared/yard-things.ts`, `shared/buildings.ts`
- jadvallar va material miqdori: `shared/house-lists.ts`
- qurilish bosqichlari (yer, xandaq, poydevor, devor, yopma, tom): o'lcham va miqdor `shared/house-stages.ts`, chizmalar `shared/stage-drawings.ts`, 3D rasmlar `src/three/house-stages.ts`

**Uy katalogi.** Ilova umumiy ko'rinishni beradi, hamma tafsilot PDF'da: muqova rasmi, mundarija, hovli va ko'cha, qavatlar, xonalar joylashuvi, isitish, suv va elektr, har xona, fasadlar, deraza va eshiklar yaqindan, bosqichlar, jamlanma. Mijoz buyurtma beradi (`server/services/orders.ts`), rasmlarni serverdan tashqaridagi kompyuter chizadi (`render/README.md`, admin botga `/kompyuter` deb yozadi), oxirida server PDF yig'ib chatga yuboradi. Sahnalar `server/scene` da, bitta uy modelidan yasaladi. Butun uy, faqat interyer, faqat eksteryer, faqat hovli yoki bitta bino (garaj, yozgi oshxona, molxona, tovuqxona, tandir joyi, hovuz) olinadi. Tekshiruv varaqasi, suvni qochirish va ob-havo qoidalari manbalari bilan `shared/site-checks.ts` da. Mundarijadagi har yozuv aniq bitta bet, buni test tekshiradi. Har o'lcham yonida manbasi turadi: `aniq` (uy modelidan), `me'yor` (ShNQ 2.01.03-26, Qo'qon 8 ball), `odatiy` (boshlang'ich qiymat, muhandis tasdiqlaydi). Mustahkamlik hisoblanmaydi.

AI rasmi ishlatilmaydi. Uy javoblari telefonda saqlanadi, bazaga faqat buyurtma bilan yoziladi. Poydevor, armatura va tom o'lchamlari odatiy boshlang'ich qiymat, ularni muhandis tasdiqlaydi. Suv, isitish va elektrning joylashuvi bor, hisobini muhandis qiladi. Ilova buni yozib turadi.

**Hammom.** Mijoz xona o'lchamini, uslubni va smeta darajasini tanlaydi. Dastur material miqdorini va taxminiy narxni hisoblaydi, xona chizmasini chizadi va PDF katalogni chatga yuboradi. Rasm yuborilsa, rozilik bilan Gemini qisqa izoh yozadi.

## Bo'limlar

- **Bosh sahifa** (`/`): ilova shu yerda ochiladi. Uy, yangi loyiha va hamma bo'limga yo'l. Asosiy bo'limlar (`TABS`, `src/components/ui.tsx`) telefonda pastda, kompyuterda tepada turadi: Bosh sahifa, Loyiham, AI chat, Narxlar, Yana.
- **AI chat** (`/chat`): bo'limlardan biri, yagona oyna emas. Har bo'lim chatsiz ham to'liq ishlaydi. Yozishni afzal ko'rgan mijoz esa hamma ishni chatdan chiqmay bitirsa ham bo'ladi.
- **Tayyor ishlar** (`/ishlar`): saqlangan uy, xona, bino, hammom kataloglari, buyurtmalar va PDF lar.
- **Sizga nima kerak?** (`/start`): butun uy, faqat interyer, faqat eksteryer, faqat hovli, bitta bino yoki bitta bo'lim.
- **Loyiham** (`/house`): uy loyihasi 5 qadamda (o'lcham, xonalar, tashqi, hovli, katalog). Alohida xona, bino va hammom kataloglari ham shu yerdan ochiladi.
- **O'zim tuzaman**: 3 savol, keyin 3D ustaxona. Jihoz joyi, eshik, ranglar va har bir jihozning darajasi tanlanadi, narx darhol o'zgaradi.
- **AI tuzib bersin**: o'lcham, istak va byudjet. AI faqat tanlaydi, miqdor va narxni kod hisoblaydi. Rozilik yoki Gemini kaliti bo'lmasa, oddiy qoidalar tanlaydi (`server/services/design.ts`).
- **Narxlar** (narx, do'kon, maslahat), **Kalkulyatorlar** (`shared/calculators.ts`), **Uslublar**, **Maslahatlar**, **Yordam**.
- **Boshqaruv**: katalog buyurtmalari, mijozlar, limitlar (Neon, Gemini, Vercel), eskirgan narxlar, arizalar, mijozlar fikri, do'konlar, narxi yo'q materiallar, ish haqi, statistika.

Mijozlar fikri faqat haqiqiy odamlarniki bo'lsin: mijoz rozilik beradi, admin "Ko'rinadi" qiladi, shundan keyin chiqadi. Rasmlar bazada, videolar Telegram'da turadi (20 MB gacha).

> Bazaga qo'shiladigan boshlang'ich do'konlar, telefonlar va narxlar **o'ylab topilgan namuna**. Haqiqiy mijozga ko'rsatishdan oldin admin sahifasida haqiqiy do'kon qo'shing va namuna do'konlarni yashiring. Ish haqi narxlarini ham o'zgartiring.

## AI chat

- Gemini faqat gapiradi va nimani qidirishni hal qiladi. Har raqam ilovadan keladi: narx, kalkulyator, hammom hisobi, mijozning uyi, kataloglari, maslahatlar (`server/services/chat-tools.ts`).
- Javobda ilova bermagan pul summasi bo'lsa, u mijozga chiqmaydi (`inventedSums`, `server/services/chat.ts`).
- **AI ishni o'zi bajaradi** (menyuda "O'zi qiladi", so'rovda `auto`): uyni va hovlini o'zgartiradi, PDF tayyorlaydi, rasmli katalogni buyurtma qiladi. Serverning o'zi hech narsani o'zgartirmaydi: u nima qilishni va bosqichlarni qaytaradi, ishni ilova bajaradi (`doWork`, `src/lib/chat.ts`). Har o'zgarish kartada qaytariladi. "Avval so'raydi" tanlansa, har ish tugma bo'lib chiqadi. Hammom katalogi doim tugma bilan tuziladi.
- AI bajarmagan ishini "qildim" desa, server uni funksiya chaqirishga majburlaydi, bo'lmasa "bajara olmadim" deb yozadi (`claimsWork`).
- AI matnda tugmani tilga olib, uni qo‘ymagan bo‘lsa, server AI dan yana bir marta so‘raydi. Shunda ham bo‘lmasa, bo‘limni suhbatdagi so‘zlardan o‘zi tanlaydi (`sectionsIn`, `shared/chat.ts`). Uyi yo‘q mijozga bo‘sh ekran emas, loyihani boshlash ochiladi.
- **Chatda boshlangan ish chatning ichida tugaydi.** Javobdagi manzil karta bo'lib chiqadi (`cardOf`, `shared/chat.ts`; `src/pages/chat/Cards.tsx`): uy (loyihaning o'sha qadam ekranlarining o'zi), material miqdori, narxlar, hammom katalogi, tanlov ro'yxatlari, tayyor ishlar, katalog buyurtmasi. Uy qadamlari 1280 px dan keng oynada chat yonida ochiladi (`/chat?och=...`, `src/pages/chat/Panel.tsx`), torroq oynada suhbatdagi kartaning ichida (`InTalk`). Kartadan hech narsa chiqib ketmasligi kerak (`.in-talk`: `position: relative`, `isolation: isolate`). Hamma o'zgarish uchun bitta "Qaytarish" tugmasi bor: qo'lda qilingani ham, AI qilgani ham (`changeHouse`, `undoHouse`, `src/lib/house.ts`). Bo'limlar ro'yxati bitta: `src/Sections.tsx`. Shu ekranlarning o'zi alohida manzilda (`#/house/plan`) chatsiz ochiladi. Bo'lim ekranidagi "AI chat" tugmasi chatga qaysi ekrandan kelinganini aytadi (`/chat?dan=...`).
- **PDF ilovada o'qiladi** (`src/components/PdfView.tsx`, pdf.js): chizmalar va hammom katalogi shu zahoti yasaladi, rasmli katalog Telegram'dan olinadi (buyurtmada uning `file_id` si turadi, 20 MB gacha). Kattarog'i faqat botda.
- Suhbatlar telefonda 15 tagacha saqlanadi.
- Maydon ustidagi tez tugmalar AI ni chaqirmaydi va kunlik savol sonini kamaytirmaydi.
- Yangi bo'lim qo'shsangiz, uni `shared/chat.ts` dagi `CHAT_SECTIONS` va `PLACES` ga ham yozing.
- Rozilik birinchi savol yuborilayotganda so'raladi, AI'siz kartalar rozilik talab qilmaydi. Suhbat faqat telefonda saqlanadi, bazada faqat savollar soni turadi. Bir mijozga kuniga 20 savol (`DAILY_CHAT_LIMIT`).

## Telegram bot

Bot ham AI chatdek gaplashadi (`server/bot/talk.ts`). Javobni ilovadagi chat bilan bitta kod beradi (`server/services/talk.ts`), kunlik savol soni ham umumiy.

- **Suhbat**: birinchi savolda rozilik so'raladi. Oxirgi 12 xabar, botda tuzilgan uy va tugmalarning vazifasi `bot_talks` jadvalida turadi. `/yangi` suhbatni o'chiradi, `/maxfiylik` dagi o'chirish hammasini o'chiradi.
- **Rasm**: hovli, tom, fasad, xona, hammom, farqi yo'q. Birga yuborilgan rasmlarga (4 tagacha) bitta javob keladi, keyingi savollarda ham oxirgi rasm hisobga olinadi. Rasm hammom katalogiga faqat mijoz tugmani bossa qo'shiladi.
- **Rasm o'tmasa**: Gemini rasmni funksiyalar bilan birga qabul qilmasa yoki bo'sh javob bersa, rasmga funksiyalarsiz alohida qaraladi, suhbat o'sha izoh bilan davom etadi (`server/services/chat.ts`, ilovadagi chatda ham). Shunda ham javob bo'lmasa, mijozga Gemini xato kodi ko'rsatiladi, sababi logda `AI chat` so'zi bilan turadi.
- **Ish suhbatning o'zida**: uy so'ralsa, darhol tuziladi va chizmalari rasm bo'lib keladi (`server/bot/pictures.ts`), bitta tugma oldingi holatga qaytaradi. Hovli rejasi, material miqdori, narx, uy va hammom PDF katalogi ham shu yerga keladi. 3D, xona bezash va kalkulyator ilovada ochiladi.
- **Uy ilovada**: botda tuzilgan uy "3D ko'rish" tugmasi bilan ilovaga o'tadi (`src/lib/bot-house.ts`). Ilovada boshqa uy bo'lsa, avval so'raladi. Teskarisi: ilovadan buyurtma qilingan yoki PDF qilib yuborilgan uyni bot ham biladi.
- `/ishlarim` uy va tayyor kataloglarni ko'rsatadi.

## Brauzerda va Telegramda

Bitta ilova ikkala joyda ishlaydi, farqi `src/lib/web.ts` da (`onWeb`):

- **Brauzer**: avval tanishtiruv sahifasi (`/sayt`, `src/pages/LandingPage.tsx`), keyin ilova. Kirmasdan ham loyiha tuzsa bo'ladi. Katalog olish yoki saqlashda Telegram orqali kirish so'raladi (`src/components/SignIn.tsx`): sayt raqam ko'rsatadi, bot shu raqamni tanlashni so'raydi, keyin boshlangan ish o'zi davom etadi. Kod 10 daqiqa yashaydi (`server/services/web-login.ts`). Sessiya 30 kun, adminniki 12 soat.
- **Telegram**: tanishtiruvsiz, darhol ilova ochiladi.
- **To'liq ekran** (`src/lib/fullscreen.ts`): Telegram 8.0 va yangisida hamda brauzerda. iPhone brauzeri buni qo'llamaydi, u yerda tugma chiqmaydi.
- 900 px dan keng oynada va brauzerda tepada bo'limlar paneli bor (`src/components/TopBar.tsx`), telefondagi chatda uning o'rnida chatning o'z paneli.
- 1100 px dan keng oynada suhbatlar menyusi chapda turadi. 900 px dan chizma va sozlamalar yonma-yon chiqadi.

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
   - `GEMINI_API_KEY`: ixtiyoriy, AI dizayner va rasm tahlili uchun. Yana kalit qo'shish: `GEMINI_API_KEY_2`, `GEMINI_API_KEY_3` va hokazo. Birining limiti tugasa yoki kalit ishlamasa, ilova keyingisiga o'tadi. Google limitni loyihaga hisoblaydi, bitta loyihadagi kalitlarning limiti umumiy.
4. Qayta deploy qiling. Jadvallar, namuna narxlar, bot webhook'i va menyu tugmasi yig'ilish paytida o'zi sozlanadi (`scripts/vercel-prepare.ts`).

Vercel'ning bepul Hobby tarifi faqat notijorat foydalanish uchun. Pul ishlay boshlasangiz, Pro tarifi kerak.

## Kompyuterda ishlash

```bash
npm run dev:api      # API, 3001-port
npm run dev:web      # Mini App, /api so'rovlari 3001-portga o'tadi
npm run dev:3d       # xonalar 3D si (vendor/openplan3d), 5174-port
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
- Ilovaning maqsadi bitta gap: uyni yerdan pardozgacha oldindan ko'rish va hisoblash. Asosiy yo'l: yer o'lchami, uy, ko'rinish, PDF katalog. Yangi narsa shu yo'lni uzaytirsa, uni alohida bo'limga qo'ying.
- Uyning hamma ekranida tepada bir xil qadamlar (`src/lib/steps.ts`), pastda "Keyingi" tugmasi. Tartib hamma uchun bir xil: O'lcham, Xonalar, Tashqi, Hovli, Katalog. Faqat tashqi yoki hovli uchun kelgan mijoz o'lchamdan keyin o'sha qadamga o'tadi, qolganlari ham ochiq.
- Orqaga tugmasi boshqa bo'limdan ochilgan ekrandan o'sha yerga qaytadi (`src/lib/back.ts`). Yangi ekranning ota-ekrani haqiqiy bo'lsin, buni test tekshiradi.
- Bitta narsaning nomi hamma joyda bir xil. Gemini kaliti bo'lmasa, "AI" emas, "Dastur" deb yozing (`config.aiEnabled`).
- Ma'lum narsani so'ramang (shahar oldindan tanlangan). Xato yozuvi maydonning tagida chiqadi.
- Chizma va 3D da o'lcham yozilsin va u uy modelidan olinsin, qo'lda yozilmasin.
- Boshqadan olingan qism ham shu qoidalarga bo'ysunadi: nomli tugmalar, bizning ranglar, yorug' va qorong'i rejim.
- O'zi tuzadigan mijoz yo'li: 3 savol (o'lcham, dush yoki vanna, uslub), 3D ustaxona, keyin natija. Smeta darajasi natijada, narx yonida tanlanadi.
- Batafsil ro'yxatlar alohida ekranda. Yangi bo'lim qo'shsangiz, uni `NavRow` qatori qilib qo'shing, natija ekranini uzaytirmang.
- Namuna narx, topilmagan narx, Toshkent narxi va eskirgan sana haqidagi ogohlantirishlarni olib tashlamang.
- Ko'rinish brandbook bo'yicha: chinni fon, oq kartalar, bitta ishqor rang (`#0B6E7F`), terrakota faqat bezakka, shrift Onest, ikonkalar Lucide (`src/styles.css` boshida). Rangni faqat o'sha yerdagi nomlar bilan yozing. Telegram'dan faqat yorug' yoki qorong'i rejim olinadi.
- AI chizgan rasm katta ko'rinsa, ustida shu yozilgan bo'lsin. Umumiy qismlar `src/components/ui.tsx` da.

## Tashqi ko'rinish va hovlini erkin o'zgartirish

- Hisob bitta joyda: `shared/roof-shape.ts` tomni tekisliklardan yig'adi (9 xil tom, fronton, tom derazasi, mo'ri), `shared/outside-look.ts` qoplama, pardoz va ranglarni, `shared/plot-shape.ts` yer shaklini (3-12 burchak), `shared/fence-look.ts` va `shared/fence-blocks.ts` hovli devori va darvozani biladi. Chizma, telefondagi 3D, katalog rasmi va material miqdori shulardan oladi.
- Ekranlar: `src/pages/house/OutsideEditor.tsx` va `YardPages.tsx` ichidagi `YardEditor`. Ikkisi ham AI chat kartasida ishlaydi. So'z bilan o'zgartirish `uyni_ozgartir` orqali, `houseWish` ichidagi `look` va `yardLook`.
- Tom qoplamasining eng kam qiyaligi: SP 17.13330.2017, 4.1-jadval. Boshqa o'lchamlar odatiy qiymat, muhandis tasdiqlaydi.
- Bosib tanlash va tortib o'zgartirish g'oyasi Pascal Editor (MIT) dasturidan olingan, kodi olinmagan.

## Uy shakli va xonalarni erkin o'zgartirish

Uy beshta tayyor shakldan boshlanadi, keyin mijoz har bir devorni surib istalgan to'g'ri burchakli shaklni beradi.

- Erkin uy `free.rooms` da turadi: har xona devor o'qlari bo'yicha to'rtburchak. Tashqi devor, eshik, deraza, yuk ko'taruvchi devor, poydevor va tom shulardan kelib chiqadi (`shared/free-plan.ts`, `freeBuilt` `shared/house-maker.ts` da). Mijoz birinchi marta tahrirlaganda tayyor reja o'sha joyida erkin rejaga aylanadi (`toFree`).
- Amallar `shared/free-edit.ts` da: devorni surish, xona qo'shish, bo'lish, birlashtirish, almashtirish, o'chirish, eshik yoki derazani boshqa devorga o'tkazish, qavat qo'shish. Uyni qurib bo'lmaydigan o'zgarish qabul qilinmaydi, sababi mijozga aytiladi (`whyNot`, `stoppedBy`).
- Yo'lak: ko'ndalang, bo'yiga, burilgan, tarmoqli, kalta yoki yo'laksiz (`shared/hall-plan.ts`, `setHall`). Xonalar yangi yo'lak atrofida qayta joylashadi. Ikki yo'lak tutashgan joyda devor ham, eshik ham yo'q (`turnsOf`). Ikki qavatli uyda zina oldida yo'lak qoladi.
- Tashqi devordagi 1,2 m gacha bo'lgan kichik zinapoya bir bosishda tekislanadi (`straighten`), zina xonasi yonidagi xona bilan birga suriladi. Tom bunday zinapoya ustidan to'g'ri o'tadi (`roofed`, `shared/house-shape.ts`).
- Ekran: `src/pages/house/PlanEditor.tsx`. So'z bilan: `uyni_ozgartir` dagi `xonalar` va `uy_shakli` (`shared/room-wish.ts`).
- Xonaning kichik tomoni 5,2 m dan oshmaydi: undan keng xonaga ichki devor yoki to'sin kerak. Chegaralar odatiy qiymat, muhandis tasdiqlaydi.

## 3D ko'rinish

3D ustaxona va katalog sahifasi xonani [three.js](https://threejs.org) bilan chizadi (`src/three`). U faqat kerak bo'lganda yuklanadi. Uy katalogining rasmlari telefonda emas, buyurtma navbatida chiziladi; hammom katalogining rasmini telefon chizadi.
Mebel ikki xil. O'zimiz chizganlari `shared/piece-*.ts` da, ular xonaning mato va yog'och rangini oladi. Tayyorlari (Amazon Berkeley Objects) `public/mebel3d` da, ro'yxati `shared/ready-list.ts` da, ko'paytirish yo'li `scripts/ready-models/lighten.mjs` boshida yozilgan.

Jihozlar modeli (`src/three/models/*.glb`) tayyor holda repoda turadi. Ularni o'zgartirish uchun:

```bash
git clone https://github.com/sudhir9297/pascal-cluster /tmp/pascal-cluster
git -C /tmp/pascal-cluster checkout 357338ddb7e042498fca7b6e6ee2054edbeb70b7
npm run models -- /tmp/pascal-cluster
```
