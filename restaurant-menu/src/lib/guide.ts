// The built-in menu guide: it answers a guest's question from the menu itself, inside the
// page, with no outside service and no account. It reads the question for what the guest is
// after (a meal, a mood, a budget, something to avoid), scores every dish, and answers in the
// form the assistant screen draws: a short line, then dish ids as [[id]] markers (the cards).
import type { AllergenId, Item, L, Lang, MenuData } from '../types';
import { norm, openState, price } from './format';
import { ALLERGENS } from './icons';

// ---------------------------------------------------------------- words

const DIGITS = '٠١٢٣٤٥٦٧٨٩';
/** Lower case, Arabic letter forms folded, accents and punctuation out, Arabic digits as 0-9. */
const plain = (s: string) =>
  norm(s.replace(/[٠-٩]/g, (d) => String(DIGITS.indexOf(d))))
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
/** A word without the Arabic article or an English plural: «البرجر» meets «برجر», "burgers" meets "burger". */
const stem = (w: string) => {
  const x = w.replace(/^(وال|بال|كال|فال|لل|ال)(?=.{2,})/, '');
  return /^[a-z]{3,}s$/.test(x) && !x.endsWith('ss') ? x.slice(0, -1) : x;
};
const wordsOf = (s: string) => plain(s).split(' ').filter(Boolean).map(stem);
/** Words between spaces, so a term is found only as whole words. */
const spaced = (s: string) => ` ${wordsOf(s).join(' ')} `;
const terms = (list: string[]) => list.map((t) => spaced(t));
const hasAny = (text: string, list: string[]) => list.some((t) => text.includes(t));

interface Doc {
  item: Item;
  /** Name, section (category and menu) and description, each as spaced words in both languages. */
  name: string;
  sec: string;
  desc: string;
  menuId: string;
  order: number;
  /** Words in the shorter of the two names. */
  size: number;
}

function docs(d: MenuData): Doc[] {
  const out: Doc[] = [];
  const seen = new Set<string>();
  let order = 0;
  for (const m of d.menus.filter((x) => !x.hidden)) {
    for (const cid of m.categoryIds) {
      const c = d.categories.find((x) => x.id === cid && !x.hidden);
      if (!c) continue;
      for (const item of d.items) {
        if (item.categoryId !== c.id || item.hidden || seen.has(item.id)) continue;
        seen.add(item.id);
        out.push({
          item,
          name: spaced(`${item.name.ar} ${item.name.en}`),
          sec: spaced(`${c.name.ar} ${c.name.en} ${m.name.ar} ${m.name.en}`),
          desc: spaced(`${item.description.ar} ${item.description.en}`),
          menuId: m.id,
          order: order++,
          size: Math.max(1, Math.min(wordsOf(item.name.ar).length || 99, wordsOf(item.name.en).length || 99)),
        });
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------- what a guest may be after

interface Concept {
  id: string;
  /** Words in the question that call for it. */
  ask: string[];
  /** A dish answers it when its section or name holds one of these… */
  has?: string[];
  /** Phrases that hold one of those words and mean something else («بان كيك» is not «كيك»). */
  drop?: string[];
  /** …or when this says so. */
  test?: (x: Doc) => boolean;
  /** How the answer opens. */
  say: L;
}

const badge = (x: Doc, ...ids: string[]) => x.item.badges.some((b) => ids.includes(b));
const SPICY = terms(['حار', 'حاره', 'spicy', 'ديناميت', 'dynamite', 'مكسيكي', 'مكسيكيه', 'mexican', 'هالبينو', 'jalapeno', 'سبايسي']);
const isSpicy = (x: Doc) => badge(x, 'spicy') || hasAny(x.name + x.desc, SPICY);
const CAFFEINE = terms(['قهوه', 'coffee', 'اسبريسو', 'espresso', 'لاتيه', 'latte', 'ماتشا', 'matcha', 'موكا', 'mocha', 'كابتشينو', 'cappuccino', 'امريكانو', 'americano', 'فلات وايت', 'flat white', 'كورتادو', 'cortado', 'فرابيه', 'frappe', 'v60', 'ريد بل', 'red bull', 'تركيه', 'turkish', 'ديرتي', 'dirty']);
const DRINKS = terms(['مشروبات', 'drink']);
const isDrink = (x: Doc) => hasAny(x.sec, DRINKS);

const on = (list: string[]) => {
  const t = terms(list);
  return (x: Doc) => hasAny(x.sec + x.name, t);
};
const within = (list: string[]) => {
  const t = terms(list);
  return (x: Doc) => hasAny(x.name + x.desc, t);
};

const CONCEPTS: Concept[] = [
  { id: 'breakfast', ask: ['ريوق', 'فطور', 'افطار', 'صبوح', 'الصبح', 'صباح', 'breakfast', 'brunch', 'morning'], has: ['ريوق', 'فطور', 'breakfast'], say: { ar: 'للريوق أنصحك بهذي:', en: 'For breakfast, I’d go for:' } },
  { id: 'soup', ask: ['شوربه', 'شوربات', 'حساء', 'soup'], has: ['شوربه', 'شوربات', 'soup'], say: { ar: 'شوربة دافية؟ عندنا:', en: 'A warm soup? We have:' } },
  { id: 'salad', ask: ['سلطه', 'سلطات', 'salad'], has: ['سلطه', 'سلطات', 'salad'], say: { ar: 'سلطاتنا تُحضَّر عند الطلب، جرّب:', en: 'Our salads are made to order. Try:' } },
  { id: 'starter', ask: ['مقبلات', 'مقبل', 'سناك', 'سناكات', 'تصبيره', 'starter', 'appetizer', 'appetiser', 'snack'], has: ['مقبلات', 'starter'], say: { ar: 'للمقبلات أنصحك بـ:', en: 'To start, I’d suggest:' } },
  { id: 'seafood', ask: ['بحري', 'بحريه', 'سمك', 'اسماك', 'سي فود', 'سيفود', 'seafood', 'fish'], has: ['بحريه', 'seafood', 'سي فود', 'روبيان', 'shrimp', 'سلمون', 'salmon', 'لوبستر', 'lobster', 'كراب', 'crab', 'بلح البحر', 'mussel'], say: { ar: 'لمحبّي البحري:', en: 'For seafood lovers:' } },
  { id: 'burger', ask: ['برجر', 'برقر', 'همبرجر', 'burger', 'hamburger'], has: ['برجر', 'burger'], say: { ar: 'من برجراتنا:', en: 'From our burgers:' } },
  { id: 'sandwich', ask: ['ساندويتش', 'ساندويتشات', 'سندويش', 'سندويتش', 'ساندوتش', 'sandwich'], has: ['ساندويتش', 'ساندويتشات', 'sandwich'], say: { ar: 'من الساندويتشات:', en: 'From the sandwiches:' } },
  { id: 'pasta', ask: ['باستا', 'مكرونه', 'معكرونه', 'pasta'], has: ['باستا', 'pasta', 'ريزوتو', 'risotto'], say: { ar: 'للباستا والريزوتو:', en: 'For pasta and risotto:' } },
  { id: 'rice', ask: ['رز', 'ارز', 'عيش', 'rice'], has: ['ارز', 'rice', 'نودلز', 'noodle', 'اندومي', 'indomie', 'رامن', 'ramen'], say: { ar: 'من الأرز والنودلز:', en: 'From rice and noodles:' } },
  { id: 'dessert', ask: ['حلو', 'حلا', 'حلى', 'حلويات', 'تحليه', 'dessert', 'sweet', 'treat'], has: ['حلا', 'sweet', 'dessert', 'كيك', 'cake', 'كريب', 'crepe', 'وافل', 'waffle', 'بان كيك', 'pancake', 'براونيز', 'brownie', 'بودنغ', 'pudding'], say: { ar: 'للحلا، هذي أطيب خياراتنا:', en: 'For something sweet:' } },
  { id: 'cake', ask: ['كيك', 'كيكه', 'cake'], has: ['كيك', 'cake'], drop: ['بان كيك'], say: { ar: 'من الكيك والتشيز كيك:', en: 'From the cakes and cheesecakes:' } },
  { id: 'coffee', ask: ['قهوه', 'كوفي', 'coffee', 'كافيين', 'caffeine'], has: ['قهوه', 'coffee'], say: { ar: 'من قهوتنا المختصة:', en: 'From our specialty coffee:' } },
  { id: 'matcha', ask: ['ماتشا', 'matcha'], has: ['ماتشا', 'matcha'], say: { ar: 'لمحبّي الماتشا:', en: 'For matcha lovers:' } },
  { id: 'juice', ask: ['عصير', 'عصاير', 'عصائر', 'juice', 'فريش'], has: ['عصير', 'عصائر', 'juice'], say: { ar: 'عصائرنا تُعصر عند الطلب:', en: 'Our juices are pressed to order:' } },
  { id: 'shake', ask: ['ميلك شيك', 'ملك شيك', 'شيك', 'milkshake', 'shake'], has: ['ميلك شيك', 'milkshake', 'سموذي', 'smoothie'], say: { ar: 'من الميلك شيك والسموذي:', en: 'From the milkshakes and smoothies:' } },
  { id: 'mocktail', ask: ['موكتيل', 'موكتيلات', 'كوكتيل', 'mocktail', 'cocktail'], has: ['موهيتو', 'mojito', 'موكتيل', 'موكتيلات', 'mocktail', 'كوكتيل', 'cocktail', 'ريد بل', 'red bull'], say: { ar: 'من الموهيتو والموكتيلات (خالية من الكحول):', en: 'From the mojitos and mocktails (alcohol-free):' } },
  { id: 'soft', ask: ['غازي', 'غازيه', 'soda', 'soft drink'], has: ['غازيه', 'soft drink'], say: { ar: 'من المشروبات الغازية:', en: 'From the soft drinks:' } },
  { id: 'cold', ask: ['بارد', 'بارده', 'مثلج', 'مثلجه', 'منعش', 'منعشه', 'ينعش', 'ايس', 'iced', 'ice', 'cold', 'refreshing', 'chilled', 'عطشان', 'thirsty', 'حر'], test: (x) => isDrink(x) && hasAny(x.sec + x.name, COLD), say: { ar: 'شي بارد ومنعش؟ جرّب:', en: 'Something cold and refreshing? Try:' } },
  { id: 'hot', ask: ['ساخن', 'ساخنه', 'سخن', 'دافي', 'دافئ', 'warm', 'hot'], has: ['ساخنه', 'hot'], say: { ar: 'شي دافي يعدّل المزاج:', en: 'Something warm:' } },
  { id: 'drink', ask: ['مشروب', 'مشروبات', 'اشرب', 'شراب', 'drink', 'beverage'], test: isDrink, say: { ar: 'من مشروباتنا:', en: 'From our drinks:' } },
  { id: 'spicy', ask: ['حار', 'حاره', 'حراق', 'سبايسي', 'spicy', 'فلفل', 'chili', 'chilli'], test: (x) => isSpicy(x) && !isDrink(x), say: { ar: 'لمحبّي الحار:', en: 'If you like it spicy:' } },
  { id: 'vegetarian', ask: ['نباتي', 'نباتيه', 'نباتيين', 'vegetarian', 'veggie', 'vegan', 'meatless', 'صيامي'], test: (x) => badge(x, 'vegetarian', 'vegan') && !isDrink(x), say: { ar: 'أطباق نباتية من منيونا:', en: 'Vegetarian choices from our menu:' } },
  { id: 'light', ask: ['خفيف', 'خفيفه', 'صحي', 'صحيه', 'دايت', 'رجيم', 'لايت', 'light', 'healthy', 'diet'], test: on(['سلطات', 'salad', 'شوربات', 'soup', 'عصائر', 'juice', 'اساي', 'acai', 'افوكادو', 'avocado', 'كينوا', 'quinoa', 'لبنه', 'labneh']), say: { ar: 'شي خفيف وصحي:', en: 'Something light:' } },
  { id: 'hungry', ask: ['جوعان', 'جوعانه', 'جوع', 'مشبع', 'وجبه', 'غدا', 'غداء', 'عشا', 'عشاء', 'رئيسي', 'hungry', 'starving', 'filling', 'lunch', 'dinner', 'main', 'meal'], test: on(['برجر', 'burger', 'باستا', 'pasta', 'ارز', 'rice', 'بحريه', 'seafood', 'ساندويتشات', 'sandwich']), say: { ar: 'وجبة تشبّع؟ هذي لك:', en: 'A proper meal? These will do it:' } },
  { id: 'sharing', ask: ['مشاركه', 'نتشارك', 'جماعه', 'عايله', 'عائله', 'شباب', 'شخصين', 'اثنين', 'اربعه', 'اشخاص', 'share', 'sharing', 'group', 'family', 'friends', 'for two', 'for four', 'couple'], test: within(['لشخصين', 'for two', 'لاربعه', 'for four', 'مشاركه', 'to share', 'sharing', 'صحن', 'platter', 'كومبو', 'combo', 'شنطه', 'suitcase']), say: { ar: 'للمشاركة مع الجماعة:', en: 'Good for sharing:' } },
  { id: 'kids', ask: ['اطفال', 'طفل', 'عيال', 'ولدي', 'بنتي', 'صغار', 'kid', 'child', 'children'], test: (x) => !isSpicy(x) && hasAny(x.name, KIDS), say: { ar: 'يحبّها الصغار:', en: 'Kids love these:' } },
  { id: 'new', ask: ['جديد', 'جديده', 'new', 'latest'], test: (x) => badge(x, 'new'), say: { ar: 'جديدنا:', en: 'New on the menu:' } },
  {
    id: 'popular',
    ask: ['الاكثر طلبا', 'اكثر طلب', 'اكثر', 'مميز', 'مشهور', 'افضل', 'احسن', 'احلى', 'الذ', 'تنصح', 'تنصحني', 'تنصحوني', 'تنصحونا', 'نصيحه', 'ترشح', 'تقترح', 'اقترح', 'اقتراح', 'اقتراحك', 'popular', 'best', 'recommend', 'recommendation', 'suggest', 'suggestion', 'signature', 'special', 'favourite', 'favorite', 'top', 'ترند'],
    test: (x) => !!x.item.featured || badge(x, 'popular', 'chef'),
    say: { ar: 'هذي من أكثر ما يحبّه ضيوفنا:', en: 'These are favourites with our guests:' },
  },
];
const COLD = terms(['بارده', 'iced', 'ايس', 'مثلج', 'مثلجه', 'عصائر', 'عصير', 'juice', 'موهيتو', 'mojito', 'موكتيل', 'ميلك شيك', 'milkshake', 'سموذي', 'smoothie', 'فرابيه', 'frappe', 'غازيه', 'soft drink']);
const KIDS = terms(['ستربس', 'strip', 'ميني', 'mini', 'موزاريلا', 'mozzarella', 'ميلك شيك', 'milkshake', 'بان كيك', 'pancake', 'وافل', 'waffle', 'عصير', 'juice']);
const BY_ID = new Map(CONCEPTS.map((c) => [c.id, c]));
const ASK = CONCEPTS.map((c) => ({ id: c.id, ask: terms(c.ask) }));
const HAS = new Map(CONCEPTS.filter((c) => c.has).map((c) => [c.id, terms(c.has!)]));
const DROP = new Map(CONCEPTS.filter((c) => c.drop).map((c) => [c.id, terms(c.drop!)]));
/** Kinds of dish: asking for two of these means one of each, not a dish that is both. */
const KINDS = new Set(['breakfast', 'soup', 'salad', 'starter', 'seafood', 'burger', 'sandwich', 'pasta', 'rice', 'dessert', 'cake', 'coffee', 'matcha', 'juice', 'shake', 'mocktail', 'soft', 'drink']);
const DRINK_KINDS = ['coffee', 'matcha', 'juice', 'shake', 'mocktail', 'soft'];

/** How well a dish answers a concept: 1 when its section is about it, less when only its name says so, 0 when not. */
const fit = (id: string, x: Doc) => {
  const c = BY_ID.get(id);
  if (!c) return 0;
  if (c.test) return c.test(x) ? 1 : 0;
  const has = HAS.get(id) ?? [];
  const drop = DROP.get(id);
  const clear = (text: string) => (drop ? drop.reduce((t, d) => t.split(d).join(' '), text) : text);
  return hasAny(clear(x.sec), has) ? 1 : hasAny(clear(x.name), has) ? 0.6 : 0;
};
const answers = (id: string, x: Doc) => fit(id, x) > 0;

// Things a guest may want left out.
const AVOID: { id: AllergenId; ask: string[] }[] = [
  { id: 'dairy', ask: ['حليب', 'لبن', 'البان', 'جبن', 'جبنه', 'لاكتوز', 'كريمه', 'dairy', 'milk', 'lactose', 'cheese', 'cream'] },
  { id: 'gluten', ask: ['غلوتين', 'جلوتين', 'قلوتين', 'قمح', 'خبز', 'gluten', 'wheat', 'bread'] },
  { id: 'nuts', ask: ['مكسرات', 'لوز', 'جوز', 'فستق', 'بندق', 'كاجو', 'nut', 'almond', 'pistachio', 'cashew', 'hazelnut', 'walnut'] },
  { id: 'peanuts', ask: ['فول سوداني', 'سوداني', 'peanut'] },
  { id: 'eggs', ask: ['بيض', 'egg'] },
  { id: 'fish', ask: ['سمك', 'fish'] },
  { id: 'shellfish', ask: ['روبيان', 'ربيان', 'جمبري', 'قشريات', 'محار', 'shellfish', 'shrimp', 'prawn', 'crab'] },
  { id: 'sesame', ask: ['سمسم', 'طحينه', 'sesame', 'tahini'] },
  { id: 'soy', ask: ['صويا', 'soy', 'soya'] },
];
const AVOID_T = AVOID.map((a) => ({ id: a.id, ask: terms(a.ask) }));
const NOT = ['بدون', 'بلا', 'من غير', 'مافيه', 'ما فيه', 'ما فيها', 'مو فيه', 'خالي من', 'خاليه من', 'حساسيه من', 'حساسيه', 'without', 'no', 'free of', 'free from', 'allergic to', 'allergy to', 'allergy'].map((t) => wordsOf(t).join(' '));
const NOT_RE = new RegExp(` (?:${NOT.sort((a, b) => b.length - a.length).join('|')}) (\\S+)(?: (\\S+))?`, 'g');

// Dialect and spelling variants, folded to the word the menu uses.
const SAME: Record<string, string> = { دياي: 'دجاج', فراخ: 'دجاج', ربيان: 'روبيان', جمبري: 'روبيان', قريدس: 'روبيان', prawn: 'shrimp', برقر: 'برجر', شوكولا: 'شوكولاته', كاكاو: 'شوكولاته', choco: 'chocolate', تشيزكيك: 'تشيز كيك', بطاط: 'بطاطس', frie: 'بطاطس', كابوتشينو: 'كابتشينو', لاتي: 'لاتيه', اسبرسو: 'اسبريسو', موخيتو: 'موهيتو', كرواسان: 'كرواسون', افوكاتو: 'افوكادو', coke: 'cola', طاقه: 'ريد بل', energy: 'red bull', ريدبول: 'ريد بل', redbull: 'red bull', كوكاكولا: 'كوكا كولا' };

const STOP = new Set(
  wordsOf(
    'ابغى ابغي ابي اريد ابا بغيت ودي عطني اعطني هات جيب لي لو سمحت ممكن شي شيء حاجه وش ايش شنو شو ما هو هي في فيه عندكم عندك هل من على مع او يا اللي الي هذا هذي هذه ذا كذا بس ان انا اني نبي نبغى نريد تكفى اليوم الحين الان حق عن لازم اعرف اعرفه عنه يكون مره جدا كثير شوي وايد زين طيب يناسب يمشي ياكل اكل اطلب نطلب طلب خيار خيارات صنف اصناف طبق اطباق لنا لكم عندنا تبي تبغى ' +
      'i want would like a an the some something anything me my please can could you do have got is are there what whats which with and or for to of in on it that this any give get show need im am looking mood feel feeling about should know go well good nice really very your our us we today now dish item order try one thing how tell be its eat',
  ),
);

// ---------------------------------------------------------------- the conversation

/** What the last answer was about, so "something else" and "cheaper" carry on from it. */
export interface GuideMemory {
  wants: string[];
  words: string[];
  avoid: AllergenId[];
  flags: string[];
  max?: number;
  shown: string[];
}
export const freshMemory = (): GuideMemory => ({ wants: [], words: [], avoid: [], flags: [], shown: [] });

const say = (l: L, lang: Lang) => (lang === 'en' ? l.en : l.ar);
const cards = (list: Doc[]) => list.map((x) => `[[${x.item.id}]]`).join('\n');
const list = (names: string[], lang: Lang) => names.join(lang === 'ar' ? '، ' : ', ');

const MORE = terms(['غيرها', 'غيره', 'غير', 'شي ثاني', 'ثاني', 'ثانيه', 'بعد', 'زياده', 'المزيد', 'كمان', 'something else', 'else', 'more', 'another', 'other', 'others', 'different']);
const CHEAP = terms(['رخيص', 'رخيصه', 'ارخص', 'اقتصادي', 'ميزانيه', 'budget', 'cheap', 'cheaper', 'cheapest', 'affordable']);
const HELLO = terms(['هلا', 'هلا والله', 'مرحبا', 'اهلا', 'اهلين', 'السلام عليكم', 'سلام', 'صباح الخير', 'مساء الخير', 'hi', 'hello', 'hey', 'good morning', 'good evening']);
const THANKS = terms(['شكرا', 'مشكور', 'مشكورين', 'يعطيك العافيه', 'تسلم', 'thanks', 'thank you', 'thx']);
const STAFF = terms(['الحساب', 'فاتوره', 'ادفع', 'الدفع', 'شكوى', 'مدير', 'موظف', 'نادل', 'جرسون', 'واي فاي', 'wifi', 'bill', 'pay', 'payment', 'complaint', 'manager', 'waiter', 'password', 'توصيل', 'delivery', 'حجز', 'booking', 'reservation']);
const HOURS = terms(['متى', 'تفتحون', 'تسكرون', 'تقفلون', 'تغلقون', 'الدوام', 'ساعات العمل', 'اوقات', 'مفتوح', 'مفتوحين', 'open', 'opening', 'close', 'closing', 'hours', 'when']);
const HOW_MUCH = terms(['كم', 'بكم', 'بكام', 'سعر', 'سعره', 'سعرها', 'how much', 'price', 'cost']);
const WHAT_IS = terms(['وش فيه', 'ايش فيه', 'شنو فيه', 'وش فيها', 'مكونات', 'مكوناته', 'يحتوي', 'what is', 'whats in', 'what s in', 'ingredient', 'contain']);
const GOES_WITH = terms(['يناسب مع', 'يناسب معه', 'يمشي مع', 'وش مع', 'goes well with', 'goes with', 'go with', 'pair with']);
const WHAT_HAVE = terms(['وش عندكم', 'ايش عندكم', 'شنو عندكم', 'شو عندكم', 'المنيو', 'what do you have', 'menu', 'what s on']);

/** Words of those phrases: they steer the conversation and are not looked for on the menu. */
const CHAT = new Set([...MORE, ...HELLO, ...THANKS, ...STAFF, ...HOURS, ...HOW_MUCH, ...WHAT_IS, ...GOES_WITH, ...WHAT_HAVE].flatMap((t) => t.trim().split(' ')));

/** The dish a question names, by the longest name found in it. */
function named(q: string, all: Doc[]): Doc | undefined {
  let best: Doc | undefined;
  let size = 0;
  for (const x of all) {
    for (const n of [spaced(x.item.name.ar), spaced(x.item.name.en)]) {
      if (n.length > 3 && n.length > size && q.includes(n)) {
        best = x;
        size = n.length;
      }
    }
  }
  return best;
}

/** Whether a word of the question meets a word of the dish (allowing a suffix: «كيكه» meets «كيك»). */
function meets(word: string, text: string) {
  if (text.includes(` ${word} `)) return true;
  if (word.length < 4) return false;
  return text.split(' ').some((t) => t.length >= 3 && (t.startsWith(word) || (t.length >= 4 && word.startsWith(t))));
}

interface Ask {
  wants: string[];
  /** Named after "with": what the guest already has. */
  beside: string[];
  words: string[];
  avoid: AllergenId[];
  flags: string[];
  max?: number;
}

function read(question: string, vocab: Set<string>): Ask {
  // Join a leading «و» / «ب» / «ل» back to a known word: «وعصير» is «عصير».
  const tokens = wordsOf(plain(question).replace(/([\u0600-\u06ff])(\d)/g, '$1 $2').replace(/(\d)([\u0600-\u06ff])/g, '$1 $2')).map((w) => {
    const same = SAME[w];
    if (same) return same;
    if (vocab.has(w) || w.length < 4 || !/^[وبل]/.test(w)) return w;
    const rest = stem(w.slice(1));
    return vocab.has(rest) ? rest : w;
  });
  let q = ` ${tokens.join(' ')} `;
  const ask: Ask = { wants: [], beside: [], words: [], avoid: [], flags: [] };

  // "without milk", "gluten free", "not spicy", "no sugar", "decaf".
  q = q.replace(/ (\S+) free /g, (m, w: string) => (w === 'sugar' || w === 'caffeine' || AVOID_T.some((a) => a.ask.includes(` ${w} `)) ? ` without ${w} ` : m));
  q = q.replace(/ (?:مو|مب|مش|not) (?:حار|حاره|spicy) /g, ' without spicy ').replace(/ decaf /g, ' without caffeine ');
  q = q.replace(NOT_RE, (m, a: string, b?: string) => {
    for (const t of [b ? ` ${a} ${b} ` : '', ` ${a} `]) {
      if (!t) continue;
      const rest = t === ` ${a} ` && b ? ` ${b}` : '';
      const al = AVOID_T.find((x) => x.ask.includes(t));
      if (al) {
        if (!ask.avoid.includes(al.id)) ask.avoid.push(al.id);
        return rest;
      }
      const flag = { ' سكر ': 'nosugar', ' sugar ': 'nosugar', ' حار ': 'mild', ' حاره ': 'mild', ' spicy ': 'mild', ' كافيين ': 'nocaf', ' caffeine ': 'nocaf', ' قهوه ': 'nocaf', ' لحم ': 'nomeat', ' لحوم ': 'nomeat', ' meat ': 'nomeat' }[t];
      if (flag) {
        ask.flags.push(flag);
        return rest;
      }
    }
    return m;
  });
  if (ask.flags.includes('nomeat')) ask.wants.push('vegetarian');

  // A budget: "under 30", «أقل من 30», «بحدود ٢٥ درهم».
  const cap = / (?:اقل من|تحت|حدود|بحدود|ما يزيد عن|ما يتجاوز|under|below|less than|max|up to|around|within) (\d+(?:\.\d+)?) /.exec(q) ?? / (\d+(?:\.\d+)?) (?:درهم|دراهم|aed|dhs|dh|dirham) /.exec(q) ?? / (?:ب|بـ) (\d+(?:\.\d+)?) /.exec(q);
  if (cap) {
    ask.max = Number(cap[1]);
    q = q.replace(cap[0], ' ');
  }
  q = q.replace(/ (?:درهم|دراهم|aed|dhs|dh|dirham|اقل|من|than) /g, ' ');
  if (hasAny(q, CHEAP)) {
    ask.flags.push('cheap');
    for (const t of CHEAP) q = q.split(t).join(' ');
  }

  // What comes after "with" is what the guest already has, unless it is all they said.
  const cut = Math.max(q.lastIndexOf(' مع '), q.lastIndexOf(' with '));
  for (const c of ASK) {
    for (const t of c.ask) {
      const at = q.indexOf(t);
      if (at < 0) continue;
      (cut >= 0 && at >= cut ? ask.beside : ask.wants).push(c.id);
      break;
    }
  }
  for (const c of ASK) for (const t of c.ask) q = q.split(t).join(' ');
  ask.wants = [...new Set(ask.wants)];
  ask.beside = [...new Set(ask.beside)].filter((id) => !ask.wants.includes(id));
  // «مشروب حار» is a hot drink; "hot and spicy" is about the spice.
  if (ask.wants.includes('spicy') && (ask.wants.includes('drink') || ask.wants.includes('coffee'))) ask.wants = ask.wants.map((w) => (w === 'spicy' ? 'hot' : w));
  if (ask.wants.includes('spicy')) ask.wants = ask.wants.filter((w) => w !== 'hot');
  // "A drink" beside a named kind of drink adds nothing.
  if (ask.wants.some((w) => DRINK_KINDS.includes(w))) ask.wants = ask.wants.filter((w) => w !== 'drink');
  ask.words = [...new Set(q.split(' ').filter((w) => w && !STOP.has(w) && !CHAT.has(w) && !/^\d+$/.test(w) && w.length > 1))];
  return ask;
}

/** What goes with a kind of dish. */
function beside(ids: string[]): string[] {
  if (ids.some((i) => ['coffee', 'hot', 'matcha'].includes(i))) return ['dessert'];
  if (ids.includes('dessert') || ids.includes('cake')) return ['coffee'];
  if (ids.some((i) => ['drink', 'juice', 'cold', 'shake', 'mocktail', 'soft'].includes(i))) return ['dessert', 'starter'];
  return ['mocktail', 'juice', 'soft'];
}

interface Picked {
  list: Doc[];
  /** More dishes answer the same question. */
  more: boolean;
}

function pick(all: Doc[], ask: Ask, skip: Set<string>, now: Date, count = 3): Picked {
  const wants = ask.wants.filter((w) => w !== 'popular');
  const favour = ask.wants.includes('popular');
  const ok = (x: Doc) =>
    !x.item.soldOut &&
    !ask.avoid.some((a) => x.item.allergens.includes(a)) &&
    (ask.max === undefined || x.item.price <= ask.max) &&
    !(ask.flags.includes('mild') && isSpicy(x)) &&
    !(ask.flags.includes('nocaf') && hasAny(x.sec + x.name, CAFFEINE)) &&
    !(ask.flags.includes('nosugar') && !isDrink(x));
  const pool = all.filter(ok);
  // Two kinds of dish ("a burger and a juice") mean one of each; a kind with a mood ("iced coffee") means both at once.
  const kinds = wants.filter((w) => KINDS.has(w));
  const each = kinds.length > 1;
  // A word of the question in a dish's name counts most, and more the more of the name it covers.
  const wordScore = (x: Doc) => {
    let s = 0;
    let inName = 0;
    for (const w of ask.words) {
      if (meets(w, x.name)) {
        s += 4;
        inName++;
      } else if (meets(w, x.sec)) s += 2.5;
      else if (meets(w, x.desc)) s += 1.5;
    }
    return s + 3 * Math.min(1, inName / x.size);
  };
  const scoreOf = (x: Doc, need: string[]) => {
    let s = 0;
    for (const w of need) {
      const f = fit(w, x);
      if (!f) return -1;
      s += 3 * f;
    }
    const ws = wordScore(x);
    if (!need.length && ask.words.length && ws === 0) return -1;
    if (!need.length && !ask.words.length && !favour) return -1;
    s += ws;
    const liked = !!x.item.featured || badge(x, 'popular', 'chef');
    if (favour) {
      // Asked for favourites alone: only those. With a limit (a budget, something to avoid): favourites first.
      if (!need.length && !ask.words.length && !liked && !ask.flags.includes('any')) return -1;
      s += liked ? 4 : 0;
    } else if (liked) s += ask.words.length ? 0.3 : 1;
    return s;
  };
  // When some dishes of the kind carry the guest's own words ("chicken" burger), keep to those.
  const narrowed = (need: string[]) => {
    if (!need.length || !ask.words.length) return pool;
    const hit = pool.filter((x) => need.every((w) => answers(w, x)) && wordScore(x) > 0);
    return hit.length ? hit : pool;
  };
  // Morning leans to breakfast and coffee, late evening to sweets, when the guest names nothing.
  const hour = now.getHours();
  const lean = hour >= 5 && hour < 12 ? ['breakfast', 'coffee'] : hour >= 21 || hour < 5 ? ['dessert', 'drink'] : ['hungry', 'cold'];
  const rank = (need: string[]) =>
    narrowed(need)
      .map((x) => {
        const s = scoreOf(x, need);
        return { x, s: s >= 0 && !wants.length && !ask.words.length && lean.some((l) => answers(l, x)) ? s + 1.5 : s };
      })
      .filter((r) => r.s >= 0 && !skip.has(r.x.item.id))
      .sort((a, b) => (ask.flags.includes('cheap') ? a.x.item.price - b.x.item.price || b.s - a.s : b.s - a.s || a.x.order - b.x.order))
      .map((r) => r.x);

  if (each) {
    const others = wants.filter((w) => !KINDS.has(w));
    const lists = kinds.map((k) => rank([k, ...others]));
    const out: Doc[] = [];
    const want = Math.min(4, kinds.length * 2);
    for (let round = 0; out.length < want && round < want; round++) for (const l of lists) if (l[round] && out.length < want && !out.includes(l[round])) out.push(l[round]);
    return { list: out, more: lists.some((l) => l.length > 2) };
  }
  let ranked = rank(wants);
  // A mood and a kind that no dish joins ("spicy dessert"): fall back to the kind alone.
  if (!ranked.length && wants.length > 1 && kinds.length) ranked = rank(kinds);
  // Spread a broad answer over sections rather than three dishes of one kind.
  const sections = new Set(ranked.map((x) => x.item.categoryId)).size;
  const cap = ask.words.length || ask.flags.includes('cheap') ? count : sections >= 3 ? 1 : sections === 2 ? 2 : count;
  const acrossMenus = favour && !wants.length && !ask.words.length;
  const out: Doc[] = [];
  const perSection = new Map<string, number>();
  const perMenu = new Map<string, number>();
  for (const x of ranked) {
    if (out.length >= count) break;
    const c = perSection.get(x.item.categoryId) ?? 0;
    const m = perMenu.get(x.menuId) ?? 0;
    if (c >= cap || (acrossMenus && m >= 1)) continue;
    out.push(x);
    perSection.set(x.item.categoryId, c + 1);
    perMenu.set(x.menuId, m + 1);
  }
  for (const x of ranked) if (out.length < count && !out.includes(x)) out.push(x);
  return { list: out, more: ranked.length > out.length };
}

const about = (x: Doc, d: MenuData, lang: Lang) => {
  const name = say(x.item.name, lang) || x.item.name.ar;
  const desc = (say(x.item.description, lang) || x.item.description.ar).replace(/[.。]\s*$/, '');
  const al = ALLERGENS.filter((a) => x.item.allergens.includes(a.id)).map((a) => say(a.name, lang));
  const opts = x.item.modifierGroupIds.map((id) => d.modifierGroups.find((g) => g.id === id)).filter((g) => g && g.options.length).map((g) => say(g!.name, lang));
  const parts = [`${name}: ${desc}.`];
  if (al.length) parts.push(lang === 'ar' ? `يحتوي على ${list(al, lang)} حسب المنيو.` : `Per the menu it contains ${list(al, lang)}.`);
  if (opts.length) parts.push(lang === 'ar' ? `وتقدر تختار: ${list([...new Set(opts)], lang)}.` : `You can choose: ${list([...new Set(opts)], lang)}.`);
  return parts.join(' ');
};

/**
 * Answer a guest's question. `memory` is what the conversation was about so far; the answer
 * comes with the memory to pass next time.
 */
export function guideReply(question: string, memory: GuideMemory, d: MenuData, uiLang: Lang, now = new Date()): { text: string; memory: GuideMemory } {
  const lang: Lang = /[؀-ۿ]/.test(question) ? 'ar' : /[a-z]/i.test(question) ? 'en' : uiLang;
  const ar = lang === 'ar';
  const all = docs(d);
  const vocab = new Set<string>();
  for (const x of all) for (const w of (x.name + x.sec + x.desc).split(' ')) if (w) vocab.add(w);
  for (const c of [...ASK, ...AVOID_T]) for (const t of c.ask) for (const w of t.trim().split(' ')) vocab.add(w);
  for (const w of STOP) vocab.add(w);
  const q = spaced(question);
  const s = d.settings;
  const cur = (n: number) => price(n, s, lang);
  const staffNote = ar ? 'للحساسية الشديدة تأكّد من الموظف.' : 'For a serious allergy, please confirm with our staff.';
  const moreNote = ar ? 'تبي غيرها؟ اكتب «غيرها».' : 'Want other ideas? Just say "more".';
  const done = (text: string, m: GuideMemory = memory) => ({ text, memory: m });
  const favourites = () => pick(all, { wants: ['popular'], beside: [], words: [], avoid: [], flags: [] }, new Set(), now).list;

  // "Something else", "cheaper": carry on from the last answer.
  const again = hasAny(q, MORE) && (memory.wants.length > 0 || memory.words.length > 0);
  let ask = read(question, vocab);
  if (again && !ask.wants.length && !ask.words.filter((w) => !MORE.includes(` ${w} `)).length) {
    ask = { ...ask, wants: memory.wants, words: memory.words, avoid: [...new Set([...memory.avoid, ...ask.avoid])], flags: [...new Set([...memory.flags, ...ask.flags])], max: ask.max ?? memory.max };
  } else if (!ask.wants.length && !ask.words.length && (ask.flags.length || ask.avoid.length || ask.max !== undefined) && (memory.wants.length || memory.words.length)) {
    // "cheaper", "without nuts", "under 30" on their own refine the last answer.
    ask = { ...ask, wants: memory.wants, words: memory.words, avoid: [...new Set([...memory.avoid, ...ask.avoid])], flags: [...new Set([...memory.flags, ...ask.flags])], max: ask.max ?? memory.max };
  }

  const dish = named(q, all);
  const asksFood = ask.wants.length > 0 || ask.beside.length > 0 || ask.avoid.length > 0 || ask.max !== undefined || ask.flags.length > 0;

  // A dish by name: its price, what is in it, what goes with it.
  if (dish) {
    const name = say(dish.item.name, lang) || dish.item.name.ar;
    if (hasAny(q, HOW_MUCH) && !hasAny(q, GOES_WITH)) {
      return done(`${ar ? `سعر ${name} ${cur(dish.item.price)}.` : `The ${name} is ${cur(dish.item.price)}.`}\n[[${dish.item.id}]]`);
    }
    const lead = about(dish, d, lang);
    // Just the name, or "what is in it": the dish itself. "What goes with it": what to have beside it.
    if (!hasAny(q, GOES_WITH)) return done(`${lead}\n[[${dish.item.id}]]`);
    const kind = CONCEPTS.filter((c) => KINDS.has(c.id) || c.id === 'hot').filter((c) => answers(c.id, dish)).map((c) => c.id);
    const side = pick(all, { wants: beside(kind), beside: [], words: [], avoid: [], flags: [] }, new Set([dish.item.id]), now);
    return done(`${lead}\n${ar ? 'ويناسب معه:' : 'It goes well with:'}\n${cards(side.list)}`, { ...freshMemory(), wants: beside(kind), shown: side.list.map((x) => x.item.id) });
  }

  if (!asksFood && !ask.words.length) {
    if (hasAny(q, THANKS)) return done(ar ? 'العفو، بالعافية! إذا احتجت أي اقتراح أنا موجود.' : 'You’re welcome, enjoy! I’m here if you’d like another idea.');
    if (hasAny(q, HELLO)) return done(ar ? `هلا وغلا، نوّرت ${s.name.ar || s.name.en}! وش تشتهي اليوم؟ ريوق، قهوة، شي حلو، أو وجبة تشبّع؟` : `Hello and welcome to ${s.name.en || s.name.ar}! What are you in the mood for: breakfast, coffee, something sweet, or a proper meal?`);
  }
  if (!asksFood && hasAny(q, STAFF)) {
    return done(ar ? 'هذا عند الموظفين، نادِ أي واحد منهم وبيخدمك حالاً. وإذا تبي اقتراح من المنيو أنا حاضر.' : 'Our staff will help you with that, just call one of them over. And if you’d like a suggestion from the menu, I’m here.');
  }
  if (!asksFood && hasAny(q, HOURS) && ask.words.length <= 2) {
    const today = s.hours?.[now.getDay()];
    const st = openState(s.hours, now);
    const range = today && !today.closed ? (ar ? `اليوم من ${today.open} إلى ${today.close}.` : `Today we are open ${today.open} to ${today.close}.`) : ar ? 'اليوم مغلق.' : 'We are closed today.';
    const state = st.open ? (ar ? 'مفتوحين الحين.' : 'We are open now.') : st.until ? (ar ? `مسكّرين الحين، نفتح ${st.until}.` : `We are closed now and open at ${st.until}.`) : '';
    return done(`${range} ${state}`.trim());
  }
  if (!asksFood && !ask.words.length && hasAny(q, WHAT_HAVE)) {
    const menus = d.menus.filter((m) => !m.hidden).map((m) => say(m.name, lang) || m.name.ar);
    const fav = favourites();
    return done(`${ar ? `عندنا ${list(menus, lang)}. وهذي من أكثر ما يحبّه ضيوفنا:` : `We have ${list(menus, lang)}. These are favourites with our guests:`}\n${cards(fav)}`, { ...freshMemory(), wants: ['popular'], shown: fav.map((x) => x.item.id) });
  }

  // Only "with coffee", or "a drink with my burger": suggest what goes beside it.
  const goesWith = ask.beside.length > 0 && (!ask.wants.length || (ask.wants.length === 1 && ask.wants[0] === 'drink'));
  if (goesWith) ask = { ...ask, wants: beside(ask.beside) };
  // Nothing to go on: the favourites of this time of day.
  if (!ask.wants.length && !ask.words.length && (asksFood || !q.trim())) ask = { ...ask, wants: ['popular'], flags: [...new Set([...ask.flags, 'any'])] };

  const skip = new Set(again ? memory.shown : []);
  let got = pick(all, ask, skip, now);
  if (!got.list.length && again) {
    return done(ar ? 'هذي كل خياراتنا من هذا النوع. تبي أقترح لك شي ثاني؟ قل لي وش تشتهي.' : 'That’s all we have of that kind. Tell me what else you fancy.', freshMemory());
  }
  if (!got.list.length && ask.words.length && ask.wants.length) got = pick(all, { ...ask, words: [] }, skip, now);

  if (!got.list.length) {
    const fav = favourites();
    const limits = ask.avoid.length || ask.max !== undefined || ask.flags.length;
    const lead = limits
      ? ar
        ? 'ما لقيت في المنيو شي يطابق هذا بالضبط. جرّب تغيّر الطلب، أو شف هذي من أكثر ما يحبّه ضيوفنا:'
        : 'I couldn’t find an exact match on the menu. Try changing the request, or see these guest favourites:'
      : ar
        ? 'ما لقيت هذا في منيونا. اسألني عن الريوق، القهوة، البرجر، الحلا أو المشروبات، أو جرّب هذي:'
        : 'I couldn’t find that on our menu. Ask me about breakfast, coffee, burgers, desserts or drinks, or try these:';
    return done(`${lead}\n${cards(fav)}`, { ...freshMemory(), wants: ['popular'], shown: fav.map((x) => x.item.id) });
  }

  // How the answer opens.
  const first = ask.wants.find((w) => w !== 'popular') ?? ask.wants[0];
  let lead = first ? say(BY_ID.get(first)!.say, lang) : ar ? 'لقيت لك هذي من المنيو:' : 'Here is what I found on the menu:';
  if (!first && hasAny(q, HOW_MUCH)) lead = ar ? 'هذي هي مع أسعارها:' : 'Here they are with their prices:';
  if (first === 'popular' && ask.max !== undefined) lead = ar ? 'من منيونا:' : 'From our menu:';
  if (ask.wants.filter((w) => KINDS.has(w)).length > 1) lead = ar ? 'تفضّل، من كل واحد خيار:' : 'Here you go, one of each:';
  if (goesWith) lead = ar ? 'يمشي معه:' : 'These go well with it:';
  const notes: string[] = [];
  if (ask.max !== undefined) notes.push(ar ? `بحدود ${cur(ask.max)}.` : `Within ${cur(ask.max)}.`);
  if (ask.flags.includes('cheap')) notes.push(ar ? 'من الأرخص إلى الأغلى.' : 'Cheapest first.');
  if (ask.flags.includes('nosugar')) notes.push(ar ? 'اطلب المشروب «بدون سكر» من الخيارات إذا كانت متاحة، أو اطلبها من الموظف.' : 'Choose “No sugar” in the drink’s options where offered, or ask our staff.');
  if (ask.flags.includes('nocaf')) notes.push(ar ? 'بدون قهوة أو ماتشا.' : 'No coffee or matcha.');
  if (ask.avoid.length) {
    const names = ALLERGENS.filter((a) => ask.avoid.includes(a.id)).map((a) => say(a.name, lang));
    notes.push(ar ? `حسب المنيو لا تحتوي على ${list(names, lang)}. ${staffNote}` : `Per the menu these have no ${list(names, lang)}. ${staffNote}`);
  }
  const text = [lead, ...notes].join(' ') + `\n${cards(got.list)}` + (got.more ? `\n${moreNote}` : '');
  return done(text, { wants: ask.wants, words: ask.words, avoid: ask.avoid, flags: ask.flags, max: ask.max, shown: [...(again ? memory.shown : []), ...got.list.map((x) => x.item.id)] });
}
