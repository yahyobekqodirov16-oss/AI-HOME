/** Short advice pages. General rules only: the master on site and the text on the pack have the last word. */
export interface Guide {
  id: string;
  title: string;
  about: string;
  parts: { title: string; items: string[] }[];
}
export const GUIDES: Guide[] = [
  {
    id: 'olchash',
    title: 'Xonani qanday o‘lchash kerak',
    about: 'Ruletka bilan 5 daqiqa',
    parts: [
      {
        title: 'O‘lchang',
        items: [
          'Uzunlik va enini poldan emas, devorning o‘rtasidan o‘lchang.',
          'Har bir tomonni ikki joydan o‘lchab, kichigini yozing.',
          'Balandlikni ikki burchakda tekshiring.',
          'Eshikning ochiq joyini o‘lchang, romini emas.',
        ],
      },
      { title: 'Yozib qo‘ying', items: ['Suv va oqava quvuri qaysi devorda.', 'Deraza, isitish quvuri va gaz kolonkasi joyi.'] },
    ],
  },
  {
    id: 'usta',
    title: 'Usta bilan kelishish',
    about: 'Pul berishdan oldin',
    parts: [
      {
        title: 'Oldin so‘rang',
        items: [
          'Oxirgi ikki-uch ishini rasmda emas, joyida ko‘rsatsin.',
          'Qaysi ishlar narxga kiradi: buzish, axlat chiqarish, tekislash, choklar.',
          'Necha kunda tugatadi va kechiksa nima bo‘ladi.',
        ],
      },
      {
        title: 'Qog‘ozga yozing',
        items: [
          'Ishlar ro‘yxati, narxi, muddati va kafolat.',
          'Pulni bosqichma-bosqich bering, hammasini oldindan bermang.',
          'Har bir to‘lovni ikkalangiz imzo qo‘yib yozib boring.',
        ],
      },
    ],
  },
  {
    id: 'xarid',
    title: 'Material sotib olish',
    about: 'Ortiqcha pul ketmasligi uchun',
    parts: [
      {
        title: 'Do‘konda',
        items: [
          'Katalogdagi ro‘yxatni ko‘rsatib, kamida uchta do‘kondan narx so‘rang.',
          'Plitka, oboy va bo‘yoqning partiya raqami bir xil bo‘lsin.',
          'Ochilmagan qutini qaytarish mumkinmi, chekka yozdirib oling.',
          'Yetkazib berish narxini oldindan so‘rang.',
        ],
      },
      { title: 'Uyda', items: ['Qutilarni qabul qilishda sinig‘ini tekshiring.', 'Sement va quruq qorishmani namdan saqlang.'] },
    ],
  },
  {
    id: 'nam',
    title: 'Suv sizib chiqmasligi uchun',
    about: 'Hammomdagi eng qimmat xato',
    parts: [
      {
        title: 'Tashlab ketmang',
        items: [
          'Gidroizolyatsiya plitka tagida bo‘ladi: plitkaning o‘zi suvni to‘liq to‘smaydi.',
          'Pol va devor burchagiga lenta yopishtiring.',
          'Plitkadan oldin polga suv quyib, bir sutka kuzating.',
          'Quvurlarni devor yopilishidan oldin bosim bilan sinating va rasmga oling.',
        ],
      },
    ],
  },
  {
    id: 'xavfsizlik',
    title: 'Xavfsizlik',
    about: 'Bularni o‘zingiz qilmang',
    parts: [
      {
        title: 'Faqat mutaxassis',
        items: [
          'Gaz quvuri va kolonka: faqat gaz xizmati.',
          'Elektr ulash, hammomda himoya avtomati va yerga ulash: faqat elektrik.',
          'Devor buzish: ko‘taruvchi devor emasligini mutaxassis tasdiqlasin.',
        ],
      },
      {
        title: 'Ish paytida',
        items: ['Plitka kesganda ko‘zoynak va respirator taqing.', 'Bo‘yoq va silikon bilan ishlaganda derazani oching.'],
      },
    ],
  },
  {
    id: 'byudjet',
    title: 'Pulni rejalash',
    about: 'Qayerda tejash mumkin, qayerda mumkin emas',
    parts: [
      {
        title: 'Tejamang',
        items: [
          'Gidroizolyatsiya, quvur, kabel va oqava: keyin ochib tuzatish ancha qimmat.',
          'Usta: arzon usta qayta ish degani bo‘lishi mumkin.',
        ],
      },
      {
        title: 'Tejasa bo‘ladi',
        items: [
          'Bezak plitkani faqat bitta devorga qo‘ying.',
          'Oddiy shakldagi unitaz va rakovinani tanlang.',
          'Kran va oynani keyin yangilash oson.',
        ],
      },
      { title: 'Zaxira', items: ['Umumiy summaning 10–15 foizini kutilmagan ishlarga qoldiring.'] },
    ],
  },
];
