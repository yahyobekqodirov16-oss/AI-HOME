/** Short local advice for the time of year. General rules only; the pack and the master have the last word. */
export function seasonAdvice(city: string, now: Date): string[] {
  const month = new Date(now.getTime() + 5 * 3600_000).getUTCMonth() + 1;
  const list: string[] = [];
  if (month >= 11 || month <= 3) {
    list.push(
      'Qish: ko‘p plitka yelimi va gidroizolyatsiya +5 °C dan past haroratda ishlatilmaydi. Xonani isitib turing, aniq chegara qadoqda yozilgan.',
      'Sovuqda qorishma sekinroq quriydi, ustani keyingi bosqichga shoshirmang.',
    );
  } else if (month >= 6 && month <= 8) {
    list.push(
      'Yoz: issiqda yelim tez quriydi. Uni oz-ozdan qoring va devorga kichik bo‘laklab surting.',
      'Yelimning eng yuqori ish harorati qadoqda yozilgan. Plitkani salqin paytda terish yaxshiroq.',
    );
  } else {
    list.push('Bahor va kuz ta’mir uchun qulay, lekin tunda sovuq tushsa, xona +5 °C dan past bo‘lib qolmasin.');
  }
  if (/farg|qo.?qon|marg.?ilon|quva|rishton|andijon|namangan|vodiy/i.test(city)) {
    list.push(
      'Vodiyning ayrim joylarida yer osti suvi yuqori. Birinchi qavatda usta pol va devor namligini gidroizolyatsiyadan oldin tekshirsin.',
    );
  }
  return list;
}
