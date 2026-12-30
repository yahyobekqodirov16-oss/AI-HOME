import { metres } from './drawing.js';
import { APRON } from './yard-things.js';
import { NORM, NORM_URL, type Stage } from './house-stages.js';

/** Where the site rules come from; every page that uses them names its source. */
export const SOURCES = {
  norm: { name: NORM, url: NORM_URL },
  hot: { name: 'NRMCA, CIP 12: issiq havoda beton', url: 'https://www.nrmca.org/wp-content/uploads/2021/01/12pr.pdf' },
  cold: { name: 'NRMCA, CIP 27: sovuq havoda beton', url: 'https://www.nrmca.org/wp-content/uploads/2021/01/27pr.pdf' },
  water: { name: 'SNiP 2.02.01-83 qo‘llanmasi, 3.182 va 4.30-band', url: 'https://www.normacs.info/answers/3742' },
  loess: { name: 'Sharqiy O‘zbekiston lyossi tadqiqoti, 2026', url: 'https://www.extrica.com/article/26013' },
  rishton: { name: 'Kun.uz, 2026-yil 10-iyun, Rishton', url: 'https://kun.uz/ru/news/2026/06/10/vnutri-doma-rastyot-trava-kak-vyglyadyat-obrazsovyye-doma-v-rishtane-96bf4d' },
} as const;


export interface SiteCheck {
  id: Stage['id'];
  /** The master and the customer look at these together and tick them. */
  look: string[];
  /** What is covered afterwards and cannot be seen again. */
  photo: string;
  /** Work does not go on when this happens. */
  stop: string;
}
export const SITE_CHECKS: SiteCheck[] = [
  {
    id: 'yer',
    look: ['Geolog xulosasi qo‘lda: tuproq cho‘kuvchanligi va yer osti suvi yozilgan', 'Ikki diagonal bir xil', 'Yomg‘ir suvi hovlidan qayerga ketishi belgilangan'],
    photo: 'Qoziq va iplar, ruletka bilan',
    stop: 'Tuproq tekshirilmagan bo‘lsa, xandaq qazilmaydi.',
  },
  {
    id: 'qazish',
    look: ['Chuqurlik va en 4 burchakda o‘lchandi', 'Tagi quruq va yumshoq joyi yo‘q', 'Yostiq shibbalangan, oyoq izi qolmaydi'],
    photo: 'Xandaq tagi va yostiq, reyka bilan',
    stop: 'Suv yig‘ilgan yoki ivigan bo‘lsa, beton quyilmaydi.',
  },
  {
    id: 'poydevor',
    look: ['Armatura soni va diametri chizmadagidek', 'Karkas tagida 40 mm joy bor', 'Beton hujjatida B20 sinfi va jo‘nagan vaqti yozilgan', 'Quyilgandan keyin usti yopilib, nam saqlanyapti'],
    photo: 'Armatura quyishdan oldin, beton hujjati',
    stop: 'Beton qorilganiga 1,5 soatdan oshsa, unga suv qo‘shib yumshatilmaydi.',
  },
  {
    id: 'devor',
    look: ['G‘isht va qorishma yopishishi sinovi qog‘ozi bor (212-band)', 'Burchak to‘rlari qo‘yilgan', 'O‘zak armaturasi poydevordan chiqqan va ulangan', 'Eshik va deraza o‘lchami chizmadagidek'],
    photo: 'Har bir to‘r va o‘zak, yopilishidan oldin',
    stop: 'Sinov qog‘ozi bo‘lmasa, devor terilmaydi.',
  },
  {
    id: 'yopma',
    look: ['Belbog‘ armaturasi burchakda uzilmagan', 'Plita armaturasi tagida himoya qatlami bor', 'Mauerlat ankerlari belbog‘da turibdi', 'Muhandis dalolatnomaga imzo qo‘ygan'],
    photo: 'Belbog‘ burchaklari va plita to‘ri',
    stop: 'Muhandis ko‘rmaguncha beton quyilmaydi.',
  },
  {
    id: 'tom',
    look: ['Tom qismlari belbog‘ga mahkamlangan', 'Yog‘och olov va chirishdan ishlangan', 'Tarnov suvi uydan uzoqqa oqadi', 'Shlangdan suv quyib ko‘rildi, shiftda dog‘ yo‘q'],
    photo: 'Ankerlar va gidroizolyatsiya, yopilishidan oldin',
    stop: 'Tarnov va suv yo‘li tayyor bo‘lmaguncha uy topshirilmaydi.',
  },
];

export interface Weather {
  name: string;
  when: string;
  rules: string[];
  source: keyof typeof SOURCES;
}
export const WEATHER: Weather[] = [
  {
    name: 'Issiq kunda',
    when: 'Issiq, quruq havo, shamol yoki kuchli quyosh',
    rules: [
      'Eng issiq soatlarda quymang. Odam va asbob beton kelishidan oldin tayyor tursin.',
      'Quyishdan oldin tuproq, qolip va armaturani namlang, ko‘lmak qoldirmang.',
      'Qorilganiga 1,5 soatdan oshgan betonga suv qo‘shmang: mustahkamligi tushadi.',
      'Pol betonining yuziga suv sepib silliqlamang.',
      'Tekislash tugashi bilan ho‘l mato va plyonka yoping. Kamida 3 kun, biz 7 kun tavsiya qilamiz.',
    ],
    source: 'hot',
  },
  {
    name: 'Sovuq kunda',
    when: 'Kunlik o‘rtacha 3 kundan ko‘p vaqt 5 °C dan past',
    rules: [
      'Muzlagan yerga quymang. Qolip va armaturada qor yoki muz bo‘lmasin.',
      'Qalinligi 300 mm gacha joyga quyilayotgan beton harorati 13 °C atrofida bo‘lsin.',
      'Birinchi 2 kun muzlatmang: muzlagan beton mustahkamligining yarmidan ko‘pini yo‘qotishi mumkin.',
      'Usti va burchaklarini issiq yopqich bilan o‘rang, suv sepmang.',
      'Qolipni shoshilib olmang: sovuq 10 °C ga tushsa, qotish taxminan 2 baravar cho‘ziladi.',
    ],
    source: 'cold',
  },
];

/** Water under the foundation is what spoils houses on settling ground. */
export const WATER: { what: string; how: string }[] = [
  { what: 'Otmostka eni', how: `Kamida ${metres(APRON.width, 1)} m. Kuchli cho‘kadigan tuproqda (II tur) kamida ${APRON.wide / 1000} m` },
  { what: 'Otmostka qiyaligi', how: `Uydan tashqariga kamida ${APRON.slope * 100}%: har 1 metrda ${APRON.slope * 1000} mm pasayadi` },
  { what: 'Otmostka tagi', how: `Shibbalangan mahalliy tuproq, kamida ${APRON.base} mm` },
  { what: 'Otmostka cheti', how: `Hovli sathidan kamida ${APRON.edge} mm baland` },
  { what: 'Tom suvi', how: 'Tarnov bilan yig‘iladi va ariq yoki quvurga yetkaziladi, devor tagiga tushmaydi' },
  { what: 'Hovlidagi jo‘mrak', how: 'Tagiga nov qo‘yiladi, suv otmostkadan narida oqadi' },
  { what: 'Suv va kanalizatsiya quvuri', how: 'Ko‘mishdan oldin bosim bilan sinaladi. Sizgan quvur poydevor tagini ivitadi' },
  { what: 'Ekin va daraxt sug‘orish', how: 'Egat uy devoriga taqab ochilmaydi, otmostkadan tashqarida bo‘ladi' },
];
