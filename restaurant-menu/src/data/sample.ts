import type { AllergenId, BadgeId, Category, Item, MenuData, ModifierGroup, MenuType, Settings } from '../types';
import PHOTO_URLS from './photo-urls.json';

// The OFF CAFE menu, built from the café's own dish photos and its point-of-sale
// price list. It is what a fresh install opens with; every name, price and photo
// is then edited from the admin panel.

const l = (ar: string, en: string) => ({ ar, en });

const settings: Settings = {
  name: l('أوف كافيه', 'OFF CAFE'),
  tagline: l('قهوة مختصة، ريوق، برجر ومأكولات بحرية وحلا يُحضَّر يومياً', 'Specialty coffee, breakfast, burgers, seafood and desserts made daily'),
  greeting: l('مرحبا، نوّرت أوف كافيه', 'Welcome, you light up OFF CAFE'),
  address: l('', ''),
  brandColor: '#6e1a2c',
  pageColor: '#f4ede3',
  currency: l('د.إ', 'AED'),
  decimals: 2,
  serviceFeePct: 0,
  vatPct: 5,
  pricesIncludeVat: true,
  hours: [0, 1, 2, 3, 4, 5, 6].map((d) => ({ closed: false, open: '07:00', close: d === 5 || d === 6 ? '01:00' : '00:00' })),
  phone: '',
  whatsapp: '',
  instagram: '',
  facebook: '',
  tiktok: '',
  snapchat: '',
  website: '',
  mapsUrl: '',
  reviewUrl: '',
  goodToKnow: l(
    'جميع الأسعار بالدرهم الإماراتي وتشمل ضريبة القيمة المضافة 5%. إذا كانت لديك حساسية من أي طعام، أخبرنا قبل الطلب.',
    'All prices are in AED and include 5% VAT. If you have a food allergy, please tell us before you order.',
  ),
  defaultLang: 'ar',
  orderMode: 'order',
  table: '',
  showWelcome: true,
  idleMinutes: 5,
  publicUrl: '',
};

const opt = (id: string, ar: string, en: string, price = 0) => ({ id, name: l(ar, en), price });

// Add-ons and their prices are the café's own (from its point-of-sale list).
const modifierGroups: ModifierGroup[] = [
  {
    id: 'g-burger-extras', name: l('إضافات', 'Extras'), min: 0, max: 0,
    options: [
      opt('o-cheese', 'جبن إضافي', 'Extra cheese', 2),
      opt('o-jalapeno', 'هالبينو', 'Jalapeños', 2),
      opt('o-mushroom', 'مشروم', 'Mushrooms', 2),
      opt('o-onion-rings', 'حلقات بصل', 'Onion rings', 3),
      opt('o-cheetos', 'تشيتوس', 'Cheetos crumble', 2),
      opt('o-sauce', 'صوص إضافي', 'Extra sauce', 2),
    ],
  },
  {
    id: 'g-pasta-extras', name: l('إضافات', 'Extras'), min: 0, max: 0,
    options: [
      opt('o-p-chicken', 'دجاج إضافي', 'Extra chicken', 5),
      opt('o-p-shrimp', 'روبيان إضافي', 'Extra shrimp', 10),
      opt('o-p-cheese', 'جبن إضافي', 'Extra cheese', 2),
      opt('o-p-mushroom', 'مشروم', 'Mushrooms', 2),
      opt('o-p-sauce', 'صوص إضافي', 'Extra sauce', 2),
    ],
  },
  {
    id: 'g-spice', name: l('درجة الحرارة', 'Spice level'), min: 0, max: 1,
    options: [opt('o-mild', 'بدون حار', 'Not spicy'), opt('o-medium', 'حار وسط', 'Medium'), opt('o-hot', 'حار', 'Spicy')],
  },
  {
    id: 'g-protein', name: l('اختر النوع', 'Choose one'), min: 1, max: 1,
    options: [opt('o-chicken', 'دجاج', 'Chicken'), opt('o-shrimp', 'روبيان', 'Shrimp')],
  },
  {
    id: 'g-samosa', name: l('الحشوة', 'Filling'), min: 1, max: 1,
    options: [opt('o-s-cheese', 'جبن وتشيتوس', 'Cheese & Cheetos'), opt('o-s-shrimp', 'روبيان', 'Shrimp')],
  },
  {
    id: 'g-seafood-size', name: l('الحجم', 'Size'), min: 1, max: 1,
    options: [opt('o-for-2', 'لشخصين', 'For two'), opt('o-for-4', 'لأربعة أشخاص', 'For four', 70)],
  },
  {
    id: 'g-shot-2', name: l('الشوت', 'Shots'), min: 1, max: 1,
    options: [opt('o-single', 'سنجل', 'Single'), opt('o-double', 'دبل', 'Double', 2)],
  },
  {
    id: 'g-shot-1', name: l('الشوت', 'Shots'), min: 1, max: 1,
    options: [opt('o-single-m', 'سنجل', 'Single'), opt('o-double-m', 'دبل', 'Double', 1)],
  },
  {
    id: 'g-syrup', name: l('أضف نكهة', 'Add a flavour'), min: 0, max: 0,
    options: [opt('o-vanilla', 'فانيلا', 'Vanilla', 5), opt('o-salted-caramel', 'كراميل مملّح', 'Salted caramel', 5), opt('o-pistachio', 'فستق', 'Pistachio', 5)],
  },
  {
    id: 'g-sugar', name: l('السكر', 'Sugar'), min: 0, max: 1,
    options: [opt('o-nosugar', 'بدون سكر', 'No sugar'), opt('o-medsugar', 'سكر وسط', 'Medium sugar')],
  },
  {
    id: 'g-cream', name: l('الكريمة المخفوقة', 'Whipped cream'), min: 0, max: 1,
    options: [opt('o-cream', 'مع كريمة', 'With whipped cream'), opt('o-nocream', 'بدون كريمة', 'No whipped cream')],
  },
  {
    id: 'g-ice-cream', name: l('أضف إلى الحلا', 'Add to your dessert'), min: 0, max: 1,
    options: [opt('o-ice-cream', 'آيس كريم', 'Ice cream', 10)],
  },
];

const cat = (id: string, ar: string, en: string, icon: string, dar = '', den = ''): Category => ({
  id, name: l(ar, en), description: l(dar, den), icon,
});

const categories: Category[] = [
  cat('c-breakfast', 'الريوق', 'Breakfast', 'EggFried', 'بداية يومك على أصولها', 'The right way to start the day'),
  cat('c-soups', 'الشوربات', 'Soups', 'Soup'),
  cat('c-salads', 'السلطات', 'Salads', 'Salad', 'طازجة وتُحضَّر عند الطلب', 'Fresh and made to order'),
  cat('c-starters', 'المقبلات', 'Starters', 'Popcorn', 'للمشاركة قبل الطبق الرئيسي', 'To share before the main dish'),
  cat('c-seafood', 'المأكولات البحرية', 'Seafood', 'Fish'),
  cat('c-burgers', 'البرجر', 'Burgers', 'Beef', 'لحم بقري ودجاج مقرمش في خبز طري', 'Beef and crispy chicken in soft buns'),
  cat('c-sandwiches', 'الساندويتشات', 'Sandwiches', 'Sandwich'),
  cat('c-pasta', 'الباستا والريزوتو', 'Pasta & risotto', 'Utensils'),
  cat('c-rice', 'الأرز والنودلز', 'Rice & noodles', 'CookingPot'),
  cat('c-cakes', 'الكيك والتشيز كيك', 'Cakes & cheesecakes', 'CakeSlice', 'تُحضَّر في مطبخنا', 'Made in our kitchen'),
  cat('c-crepes', 'الكريب والبان كيك والوافل', 'Crêpes, pancakes & waffles', 'Dessert'),
  cat('c-hot', 'القهوة الساخنة', 'Hot coffee', 'Coffee'),
  cat('c-iced', 'القهوة الباردة', 'Iced coffee', 'Snowflake'),
  cat('c-matcha', 'الماتشا', 'Matcha', 'Leaf'),
  cat('c-shakes', 'الميلك شيك والسموذي', 'Milkshakes & smoothies', 'Milk'),
  cat('c-juices', 'العصائر الطازجة', 'Fresh juices', 'Citrus', 'تُعصر عند الطلب', 'Pressed to order'),
  cat('c-mojito', 'الموهيتو والموكتيلات', 'Mojitos & mocktails', 'Martini', 'خالية من الكحول', 'Alcohol-free'),
  cat('c-soft', 'المشروبات الغازية', 'Soft drinks', 'CupSoda'),
];

const menus: MenuType[] = [
  {
    id: 'm-breakfast', name: l('الريوق', 'Breakfast'),
    description: l('شنط الريوق، الكرواسون والأفوكادو توست', 'Breakfast suitcases, croissants and avocado toast'),
    categoryIds: ['c-breakfast'],
  },
  {
    id: 'm-food', name: l('الأكل', 'Food'),
    description: l('مقبلات، برجر، باستا ومأكولات بحرية', 'Starters, burgers, pasta and seafood'),
    categoryIds: ['c-soups', 'c-salads', 'c-starters', 'c-seafood', 'c-burgers', 'c-sandwiches', 'c-pasta', 'c-rice'],
  },
  {
    id: 'm-sweets', name: l('الحلا', 'Desserts'),
    description: l('تشيز كيك، كريب، بان كيك ووافل', 'Cheesecakes, crêpes, pancakes and waffles'),
    categoryIds: ['c-cakes', 'c-crepes'],
  },
  {
    id: 'm-drinks', name: l('المشروبات', 'Drinks'),
    description: l('قهوة مختصة، ماتشا، ميلك شيك وعصائر طازجة', 'Specialty coffee, matcha, milkshakes and fresh juices'),
    categoryIds: ['c-hot', 'c-iced', 'c-matcha', 'c-shakes', 'c-juices', 'c-mojito', 'c-soft'],
  },
];

// Photos: files beside the app on a normal web host, the artifact's own assets inside Claude.
const urls = PHOTO_URLS as Record<string, string[] | undefined>;
const inArtifact = import.meta.env?.MODE === 'artifact';
const photo = (name: string): { image?: string; thumb?: string } =>
  inArtifact ? { image: urls[name]?.[0], thumb: urls[name]?.[1] } : { image: `photos/${name}.jpg`, thumb: `photos/${name}-t.jpg` };

type Opt = Partial<Pick<Item, 'allergens' | 'badges' | 'calories' | 'modifierGroupIds' | 'featured' | 'soldOut' | 'icon'>>;
/** `slug` names the dish photo and makes the id, so ids stay the same when the list is reordered. */
const it = (categoryId: string, slug: string, ar: string, en: string, dar: string, den: string, price: number, o: Opt = {}): Item => ({
  id: `i-${slug}`,
  categoryId,
  name: l(ar, en),
  description: l(dar, den),
  price,
  ...photo(slug),
  allergens: (o.allergens ?? []) as AllergenId[],
  badges: (o.badges ?? []) as BadgeId[],
  calories: o.calories,
  modifierGroupIds: o.modifierGroupIds ?? [],
  featured: o.featured,
  soldOut: o.soldOut,
  icon: o.icon,
});

const BURGER = ['g-burger-extras'];
const PASTA = ['g-pasta-extras'];
const SYRUP = ['g-syrup', 'g-sugar'];

const items: Item[] = [
  // ——— الريوق ———
  it('c-breakfast', 'breakfast-suitcase-2', 'شنطة الريوق لشخصين', 'Breakfast Suitcase for Two', 'ريوق كامل يُقدَّم في شنطة أوف المميّزة: أطباق بيض ساخنة، فول، أجبان ولبنة، زيتون وخضار طازجة مع سلة خبز طازج. تكفي شخصين', 'A full breakfast served in our signature suitcase: hot egg dishes, foul, cheeses and labneh, olives and fresh vegetables with a basket of fresh bread. Serves two', 90, { allergens: ['gluten', 'dairy', 'eggs', 'sesame'], badges: ['chef'], featured: true, icon: 'EggFried' }),
  it('c-breakfast', 'breakfast-suitcase-4', 'شنطة الريوق لأربعة أشخاص', 'Breakfast Suitcase for Four', 'شنطة الريوق بحجم العائلة: أطباق بيض ساخنة، فول، أجبان ولبنة، زيتون وخضار طازجة مع سلة خبز طازج. تكفي أربعة أشخاص', 'The family-size suitcase: hot egg dishes, foul, cheeses and labneh, olives and fresh vegetables with a basket of fresh bread. Serves four', 120, { allergens: ['gluten', 'dairy', 'eggs', 'sesame'], icon: 'EggFried' }),
  it('c-breakfast', 'breakfast-platter', 'صحن الريوق المشكّل', 'Mixed Breakfast Platter', 'فول، شكشوكة، لبنة بالزعتر، بيض مسلوق، فلافل بالطحينة وزيتون، وفي الوسط فواكه طازجة', 'Foul, shakshuka, labneh with za\'atar, boiled eggs, falafel with tahini and olives, with fresh fruit in the centre', 65, { featured: true, allergens: ['gluten', 'dairy', 'eggs', 'sesame'], icon: 'EggFried' }),
  it('c-breakfast', 'avocado-toast', 'أفوكادو توست بالبيض البوشيه', 'Avocado Toast with Poached Eggs', 'توست محمّص مع أفوكادو مهروس، بيض بوشيه، حب الرمان، سمسم أسود ونعناع طازج', 'Toasted bread with smashed avocado, poached eggs, pomegranate seeds, black sesame and fresh mint', 30, { featured: true, allergens: ['gluten', 'eggs', 'sesame'], badges: ['vegetarian'], icon: 'EggFried' }),
  it('c-breakfast', 'croissant-poached', 'كرواسون بالبيض البوشيه', 'Poached Egg Croissant', 'كرواسون زبدة طازج محشو ببيض بوشيه، مع صوص أوف الأحمر', 'A fresh butter croissant filled with poached eggs, finished with our red house sauce', 23, { allergens: ['gluten', 'dairy', 'eggs'], icon: 'Croissant' }),
  it('c-breakfast', 'croissant-scrambled', 'كرواسون بالبيض المخفوق', 'Scrambled Egg Croissant', 'كرواسون زبدة طازج محشو ببيض مخفوق كريمي ومزيّن بالشبت', 'A fresh butter croissant filled with creamy scrambled eggs and a touch of dill', 18, { allergens: ['gluten', 'dairy', 'eggs'], icon: 'Croissant' }),
  it('c-breakfast', 'labneh', 'لبنة بالخيار والنعناع', 'Labneh with Cucumber & Mint', 'لبنة كريمية مع الخيار والأعشاب، زيت زيتون ونعناع طازج', 'Creamy labneh with cucumber and herbs, olive oil and fresh mint', 20, { allergens: ['dairy'], badges: ['vegetarian'], icon: 'Salad' }),
  it('c-breakfast', 'acai-bowl', 'أساي بول', 'Açaí Bowl', 'أساي مثلّج مع الجرانولا، زبدة الفول السوداني، الموز، الفراولة والتوت', 'Frozen açaí with granola, peanut butter, banana, strawberries and berries', 40, { allergens: ['peanuts', 'gluten'], badges: ['vegetarian'], icon: 'Cherry' }),

  // ——— الشوربات ———
  it('c-soups', 'mushroom-soup', 'شوربة كريمة الفطر', 'Cream of Mushroom Soup', 'شوربة فطر كريمية غنية، تُقدَّم ساخنة مع شرائح الفطر الطازج والبقدونس', 'A rich, creamy mushroom soup served hot with fresh mushroom slices and parsley', 28, { allergens: ['dairy'], badges: ['vegetarian'], icon: 'Soup' }),
  it('c-soups', 'seafood-soup', 'شوربة المأكولات البحرية', 'Seafood Soup', 'روبيان وثمار البحر في مرق غني بالخضار والأعشاب', 'Shrimp and seafood in a rich broth with vegetables and herbs', 39, { allergens: ['shellfish', 'fish'], icon: 'Soup' }),

  // ——— السلطات ———
  it('c-salads', 'caesar-salad', 'سلطة سيزر بالدجاج المشوي', 'Grilled Chicken Caesar Salad', 'خس روماني مقرمش، صدر دجاج مشوي، جبن بارميزان وصوص السيزر', 'Crisp romaine, grilled chicken breast, parmesan and Caesar dressing', 25, { featured: true, allergens: ['dairy', 'eggs', 'fish', 'gluten'], icon: 'Salad' }),
  it('c-salads', 'bbq-chicken-salad', 'سلطة دجاج باربكيو', 'BBQ Chicken Salad', 'خس طازج، قطع دجاج بصوص الباربكيو، ذرة وخضار مشكّلة مع صوص كريمي ونعناع', 'Fresh lettuce, BBQ chicken pieces, sweetcorn and mixed vegetables with a creamy dressing and mint', 35, { allergens: ['dairy', 'eggs'], icon: 'Salad' }),
  it('c-salads', 'quinoa-salad', 'سلطة الكينوا', 'Quinoa Salad', 'كينوا مع مكعبات المانجو، حب الرمان، جبن الفيتا وأوراق خضراء صغيرة', 'Quinoa with mango cubes, pomegranate seeds, feta and microgreens', 35, { allergens: ['dairy'], badges: ['vegetarian'], icon: 'Salad' }),
  it('c-salads', 'crab-salad', 'سلطة الكراب', 'Crab Salad', 'أصابع الكراب مع الخس، الذرة والخضار الطازجة وصوص كريمي', 'Crab sticks with lettuce, sweetcorn, fresh vegetables and a creamy dressing', 30, { allergens: ['fish', 'shellfish', 'eggs'], icon: 'Salad' }),
  it('c-salads', 'rocca-salad', 'سلطة الجرجير', 'Rocca (Arugula) Salad', 'أوراق جرجير طازجة مع الشمندر والطماطم المجففة وصوص البيت', 'Fresh arugula leaves with beetroot and sun-dried tomato, tossed in our house dressing', 25, { badges: ['vegetarian'], icon: 'LeafyGreen' }),
  it('c-salads', 'watermelon-feta-salad', 'سلطة البطيخ والفيتا', 'Watermelon & Feta Salad', 'مكعبات بطيخ باردة مع جبن الفيتا، زيتون أسود ونعناع طازج', 'Chilled watermelon cubes with feta, black olives and fresh mint', 22, { allergens: ['dairy'], badges: ['vegetarian'], icon: 'Salad' }),
  it('c-salads', 'arabic-salad', 'سلطة عربية', 'Arabic Salad', 'خيار، طماطم، بصل وبقدونس مع الليمون وزيت الزيتون', 'Cucumber, tomato, onion and parsley with lemon and olive oil', 15, { badges: ['vegan'], icon: 'Salad' }),
  it('c-salads', 'cashew-salad', 'سلطة المانجو والكاجو', 'Mango & Cashew Salad', 'خضار ورقية طازجة مع المانجو، الكاجو المحمّص، الشمندر والطماطم وصوص كريمي', 'Mixed greens with mango, roasted cashews, beetroot and tomato in a creamy dressing', 25, { allergens: ['nuts', 'dairy'], badges: ['vegetarian'], icon: 'Salad' }),

  // ——— المقبلات ———
  it('c-starters', 'dynamite-shrimp', 'روبيان ديناميت', 'Dynamite Shrimp', 'روبيان مقرمش مغطّى بصوص الديناميت الكريمي الحار مع السمسم', 'Crispy shrimp tossed in creamy, spicy dynamite sauce with sesame', 30, { allergens: ['shellfish', 'eggs', 'gluten', 'sesame'], badges: ['spicy'], featured: true, icon: 'Fish' }),
  it('c-starters', 'dynamite-chicken', 'دجاج ديناميت', 'Dynamite Chicken', 'قطع دجاج مقرمشة مغطّاة بصوص الديناميت الكريمي الحار مع السمسم', 'Crispy chicken bites tossed in creamy, spicy dynamite sauce with sesame', 28, { allergens: ['eggs', 'gluten', 'sesame'], badges: ['spicy'], icon: 'Drumstick' }),
  it('c-starters', 'dynamite-shrimp-box', 'بوكس روبيان ديناميت', 'Dynamite Shrimp Box', 'روبيان ديناميت على طبقة من الخس، مع البصل الأخضر والسمسم الأسود', 'Dynamite shrimp on a bed of lettuce with spring onion and black sesame', 30, { allergens: ['shellfish', 'eggs', 'gluten', 'sesame'], badges: ['spicy'], icon: 'Fish' }),
  it('c-starters', 'off-dynamite', 'ديناميت أوف الخاص', 'OFF Signature Dynamite', 'ديناميت أوف على طريقتنا فوق البطاطس المقلية، بالدجاج أو الروبيان حسب اختيارك', 'Our signature dynamite served over fries, with chicken or shrimp as you prefer', 35, { allergens: ['eggs', 'gluten', 'sesame'], badges: ['chef', 'spicy'], modifierGroupIds: ['g-protein'], icon: 'Drumstick' }),
  it('c-starters', 'butterfly-shrimp', 'روبيان بترفلاي', 'Butterfly Shrimp', 'روبيان مفتوح يُقدَّم ساخناً على الصاج بصوص كريمي بالثوم والزبدة', 'Butterflied shrimp served sizzling on a skillet in a creamy garlic butter sauce', 40, { allergens: ['shellfish', 'dairy'], icon: 'Fish' }),
  it('c-starters', 'tempura', 'تمبورا مقرمشة (6 قطع)', 'Crispy Tempura (6 pcs)', 'ست قطع تمبورا ذهبية مقرمشة مع البصل الأخضر وصوص التغميس', 'Six golden, crispy tempura pieces with spring onion and a dipping sauce', 30, { allergens: ['gluten', 'shellfish', 'eggs'], icon: 'Fish' }),
  it('c-starters', 'chicken-strips', 'ستربس دجاج مقرمش', 'Crispy Chicken Strips', 'شرائح دجاج مقرمشة مع البصل الأخضر وصوص الديناميت للتغميس', 'Crispy chicken strips with spring onion and dynamite dip', 25, { allergens: ['gluten', 'eggs', 'sesame'], icon: 'Drumstick' }),
  it('c-starters', 'mozzarella-sticks', 'أصابع الموزاريلا (6 قطع)', 'Mozzarella Sticks (6 pcs)', 'أصابع موزاريلا مقرمشة من الخارج وذائبة من الداخل', 'Mozzarella sticks, crisp outside and melting inside', 30, { allergens: ['dairy', 'gluten', 'eggs'], badges: ['vegetarian'], icon: 'Popcorn' }),
  it('c-starters', 'samosa', 'سمبوسة (بالحبة)', 'Samosa (per piece)', 'سمبوسة مقرمشة تُقلى عند الطلب، بحشوة الجبن والتشيتوس أو الروبيان. السعر للحبة', 'Crispy samosa fried to order, filled with cheese & Cheetos or shrimp. Priced per piece', 3, { allergens: ['gluten', 'dairy'], modifierGroupIds: ['g-samosa'], icon: 'Popcorn' }),

  // ——— المأكولات البحرية ———
  it('c-seafood', 'seafood-boil', 'سي فود أوف مع الأرز', 'OFF Seafood Boil with Rice', 'قبقب وروبيان وذرة في صوص أوف المتبّل، يُقدَّم مع الأرز. اختر الحجم: لشخصين أو لأربعة', 'Crab, shrimp and corn in our spiced house sauce, served with rice. Choose the size: for two or for four', 170, { allergens: ['shellfish', 'dairy'], badges: ['chef'], featured: true, modifierGroupIds: ['g-seafood-size', 'g-spice'], icon: 'Fish' }),
  it('c-seafood', 'seafood-platter', 'طبق المأكولات البحرية مع الأرز', 'Seafood Platter with Rice', 'تشكيلة من ثمار البحر في صوص غني، تُقدَّم مع أرز أبيض', 'A selection of seafood in a rich sauce, served with white rice', 55, { allergens: ['shellfish', 'soy'], icon: 'Fish' }),
  it('c-seafood', 'mussels-lemon', 'بلح البحر بصوص الليمون والزبدة (8 قطع)', 'Lemon Butter Mussels (8 pcs)', 'ثماني حبات من بلح البحر على الصاج بصوص الليمون والزبدة', 'Eight mussels on a hot skillet in lemon butter sauce', 38, { allergens: ['shellfish', 'dairy'], icon: 'Fish' }),
  it('c-seafood', 'mussels-gratin', 'بلح البحر المخبوز بالجبن', 'Baked Cheese Mussels', 'بلح البحر مخبوز في الفرن تحت طبقة ذهبية من الجبن الذائب، يُقدَّم مع الليمون', 'Mussels oven-baked under golden melted cheese, served with lime', 38, { allergens: ['shellfish', 'dairy'], icon: 'Fish' }),
  it('c-seafood', 'mussels-cream', 'بلح البحر بالصوص الكريمي (6 قطع)', 'Creamy Garlic Mussels (6 pcs)', 'ست حبات من بلح البحر بصوص كريمي بالثوم والأعشاب', 'Six mussels in a creamy garlic and herb sauce', 38, { allergens: ['shellfish', 'dairy'], icon: 'Fish' }),

  // ——— البرجر ———
  it('c-burgers', 'burger-classic-beef', 'برجر لحم كلاسيك', 'Classic Beef Burger', 'شريحة لحم بقري مشوية، جبن شيدر ذائب، خس وصوص أوف في خبز بريوش', 'Grilled beef patty, melted cheddar, lettuce and OFF sauce in a brioche bun', 28, { allergens: ['gluten', 'dairy', 'eggs', 'sesame'], modifierGroupIds: BURGER, icon: 'Beef' }),
  it('c-burgers', 'burger-onion-ring', 'برجر لحم بحلقات البصل', 'Onion Ring Beef Burger', 'شريحة لحم بقري، جبن شيدر، حلقات بصل مقرمشة، طماطم وخس', 'Beef patty, cheddar, crispy onion rings, tomato and lettuce', 28, { allergens: ['gluten', 'dairy', 'eggs', 'sesame'], modifierGroupIds: BURGER, icon: 'Beef' }),
  it('c-burgers', 'burger-mexican-beef', 'برجر لحم مكسيكي', 'Mexican Beef Burger', 'شريحة لحم بقري مع الهالبينو، جبن شيدر وصوص مكسيكي حار', 'Beef patty with jalapeños, cheddar and spicy Mexican sauce', 30, { allergens: ['gluten', 'dairy', 'eggs', 'sesame'], badges: ['spicy'], modifierGroupIds: BURGER, icon: 'Beef' }),
  it('c-burgers', 'burger-off', 'برجر أوف', 'OFF Burger', 'برجر أوف الخاص: شريحة لحم بقري، جبن شيدر، بيضة مقلية، طماطم وخس', 'Our signature burger: beef patty, cheddar, a fried egg, tomato and lettuce', 30, { allergens: ['gluten', 'dairy', 'eggs', 'sesame'], badges: ['chef'], modifierGroupIds: BURGER, icon: 'Beef' }),
  it('c-burgers', 'burger-classic-chicken', 'برجر دجاج كلاسيك', 'Classic Chicken Burger', 'صدر دجاج مقرمش، خس وصوص أوف في خبز بريوش', 'Crispy chicken fillet, lettuce and OFF sauce in a brioche bun', 25, { allergens: ['gluten', 'dairy', 'eggs', 'sesame'], modifierGroupIds: BURGER, icon: 'Drumstick' }),
  it('c-burgers', 'burger-cheetos-chicken', 'برجر دجاج تشيتوس', 'Cheetos Chicken Burger', 'صدر دجاج مقرمش، جبن شيدر، طماطم وخس مع رشّة تشيتوس', 'Crispy chicken fillet, cheddar, tomato and lettuce with a Cheetos crumble', 27, { allergens: ['gluten', 'dairy', 'eggs', 'sesame'], modifierGroupIds: BURGER, icon: 'Drumstick' }),
  it('c-burgers', 'burger-tiger-chicken', 'برجر تايجر دجاج', 'Tiger Chicken Burger', 'صدر دجاج مقرمش وجبن شيدر، تعلوه ذرة مشوية بصوص تايجر', 'Crispy chicken fillet and cheddar, crowned with grilled corn in Tiger sauce', 38, { allergens: ['gluten', 'dairy', 'eggs', 'sesame'], badges: ['chef'], modifierGroupIds: BURGER, icon: 'Drumstick' }),
  it('c-burgers', 'burger-tiger-beef', 'برجر تايجر لحم', 'Tiger Beef Burger', 'برج من اللحم البقري وحلقات البصل مع رشّة تشيتوس، يُقدَّم فوق بطاطس بصوص الجبن', 'A tower of beef and onion rings with a Cheetos crumble, served over cheese-sauce fries', 38, { allergens: ['gluten', 'dairy', 'eggs', 'sesame'], badges: ['chef'], featured: true, modifierGroupIds: BURGER, icon: 'Beef' }),
  it('c-burgers', 'burger-truffle', 'برجر الترافل', 'Truffle Burger', 'سلايدر لحم بالجبن يُقدَّم ساخناً على الصاج في صوص الترافل الكريمي', 'Beef and cheese sliders served sizzling on a skillet in creamy truffle sauce', 38, { allergens: ['gluten', 'dairy', 'eggs'], featured: true, modifierGroupIds: BURGER, icon: 'Beef' }),
  it('c-burgers', 'burger-twin-cheese', 'توين برجر بالجبن', 'Twin Cheese Burger', 'قطعتان من البرجر في خبز مطوي مع الخس والطماطم، تُقدَّمان في صوص الشيدر الدافئ', 'Two folded-bun burgers with lettuce and tomato, served in warm cheddar sauce', 35, { allergens: ['gluten', 'dairy', 'eggs', 'sesame'], modifierGroupIds: BURGER, icon: 'Beef' }),

  // ——— الساندويتشات ———
  it('c-sandwiches', 'sandwich-steak', 'ساندويتش ستيك أوف', 'OFF Steak Sandwich', 'شرائح ستيك لحم مع الفلفل، جبن ذائب وخس في خبز محمّص', 'Sliced beef steak with peppers, melted cheese and lettuce in a toasted roll', 32, { allergens: ['gluten', 'dairy', 'eggs'], badges: ['chef'], modifierGroupIds: BURGER, icon: 'Sandwich' }),
  it('c-sandwiches', 'sandwich-mexican-chicken', 'ساندويتش دجاج مكسيكي', 'Mexican Chicken Sandwich', 'قطع دجاج بالتتبيلة المكسيكية، جبن ذائب وخس في خبز طري', 'Mexican-spiced chicken, melted cheese and lettuce in a soft roll', 30, { allergens: ['gluten', 'dairy', 'eggs'], badges: ['spicy'], modifierGroupIds: BURGER, icon: 'Sandwich' }),
  it('c-sandwiches', 'lobster-roll', 'لوبستر رول', 'Lobster Roll', 'لوبستر متبّل بصوص أوف الحار مع الخس في خبز طري، يُقدَّم مع الليمون', 'Lobster in our spicy house sauce with lettuce in a soft roll, served with lemon', 36, { allergens: ['shellfish', 'gluten', 'eggs'], icon: 'Sandwich' }),
  it('c-sandwiches', 'chicken-tortilla', 'تورتيلا راب بالدجاج', 'Chicken Tortilla Wrap', 'لفائف تورتيلا محشوة بالدجاج مع صوص حار', 'Tortilla wrap rolls filled with chicken, finished with a spicy sauce', 25, { allergens: ['gluten', 'dairy'], icon: 'Sandwich' }),

  // ——— الباستا والريزوتو ———
  it('c-pasta', 'pasta-chicken-alfredo', 'بيني ألفريدو بالدجاج', 'Chicken Alfredo Penne', 'بيني بصوص ألفريدو الكريمي مع الدجاج، الفطر وجبن البارميزان', 'Penne in creamy Alfredo sauce with chicken, mushrooms and parmesan', 35, { allergens: ['gluten', 'dairy'], modifierGroupIds: PASTA, icon: 'Utensils' }),
  it('c-pasta', 'pasta-chicken-rose', 'بيني روزيه بالدجاج', 'Chicken Penne Rosé', 'بيني بالدجاج في صوص الروزيه (كريمة وطماطم) مع جبن البارميزان', 'Penne with chicken in rosé sauce (cream and tomato) with parmesan', 35, { allergens: ['gluten', 'dairy'], modifierGroupIds: PASTA, icon: 'Utensils' }),
  it('c-pasta', 'pasta-shrimp-rose', 'بيني روزيه بالروبيان', 'Shrimp Penne Rosé', 'بيني بالروبيان في صوص الروزيه الكريمي مع البقدونس', 'Penne with shrimp in creamy rosé sauce with parsley', 39, { allergens: ['gluten', 'dairy', 'shellfish'], modifierGroupIds: PASTA, icon: 'Utensils' }),
  it('c-pasta', 'pasta-pesto', 'بيني بيستو', 'Pesto Penne', 'بيني بصوص البيستو الأخضر بالريحان وجبن البارميزان', 'Penne in green basil pesto with parmesan', 35, { allergens: ['gluten', 'dairy', 'nuts'], badges: ['vegetarian'], modifierGroupIds: PASTA, icon: 'Utensils' }),
  it('c-pasta', 'pasta-ranch', 'باستا رانش بالصوص الأحمر', 'Ranch Chicken Pasta in Red Sauce', 'باستا بالدجاج في الصوص الأحمر، يعلوها صوص الرانش ورقاقة مقرمشة', 'Pasta with chicken in red sauce, topped with ranch and a crisp tuile', 38, { allergens: ['gluten', 'dairy', 'eggs'], modifierGroupIds: PASTA, icon: 'Utensils' }),
  it('c-pasta', 'pasta-seafood', 'باستا المأكولات البحرية', 'Seafood Pasta', 'بيني مع الروبيان، بلح البحر والكاليماري في صوص كريمي مع البارميزان', 'Penne with shrimp, mussels and calamari in a creamy sauce with parmesan', 50, { allergens: ['gluten', 'dairy', 'shellfish'], modifierGroupIds: PASTA, icon: 'Utensils' }),
  it('c-pasta', 'pasta-salmon', 'باستا ألفريدو بالسلمون', 'Salmon Alfredo Pasta', 'بيني بصوص ألفريدو الأبيض تعلوها شريحة سلمون مشوية مع البارميزان والريحان', 'Penne in white Alfredo sauce topped with a grilled salmon fillet, parmesan and basil', 55, { allergens: ['gluten', 'dairy', 'fish'], badges: ['new'], modifierGroupIds: PASTA, icon: 'Fish' }),
  it('c-pasta', 'risotto-rose', 'ريزوتو روزيه بالدجاج', 'Chicken Risotto Rosé', 'ريزوتو كريمي بالدجاج في صوص الروزيه مع البارميزان', 'Creamy chicken risotto in rosé sauce with parmesan', 40, { allergens: ['dairy'], modifierGroupIds: PASTA, icon: 'Utensils' }),
  it('c-pasta', 'risotto-white', 'ريزوتو كريمي بالدجاج', 'Creamy Chicken Risotto', 'ريزوتو بالدجاج في صوص أبيض كريمي مع البارميزان والأعشاب', 'Chicken risotto in a creamy white sauce with parmesan and herbs', 40, { allergens: ['dairy'], modifierGroupIds: PASTA, icon: 'Utensils' }),

  // ——— الأرز والنودلز ———
  it('c-rice', 'fried-rice-chicken', 'أرز مقلي بالدجاج', 'Chicken Fried Rice', 'أرز مقلي على الطريقة الصينية مع الدجاج، البيض، الخضار والبصل الأخضر', 'Chinese-style fried rice with chicken, egg, vegetables and spring onion', 35, { allergens: ['soy', 'eggs'], modifierGroupIds: ['g-spice'], icon: 'CookingPot' }),
  it('c-rice', 'fried-rice-shrimp', 'أرز مقلي بالروبيان', 'Shrimp Fried Rice', 'أرز مقلي على الطريقة الصينية مع الروبيان، البيض، الخضار والبصل الأخضر', 'Chinese-style fried rice with shrimp, egg, vegetables and spring onion', 40, { allergens: ['soy', 'eggs', 'shellfish'], modifierGroupIds: ['g-spice'], icon: 'CookingPot' }),
  it('c-rice', 'noodles-chicken', 'نودلز بالدجاج', 'Chicken Noodles', 'نودلز مقلية مع الدجاج والخضار بصوص الصويا', 'Stir-fried noodles with chicken and vegetables in soy sauce', 30, { allergens: ['gluten', 'soy', 'eggs'], modifierGroupIds: ['g-spice'], icon: 'CookingPot' }),
  it('c-rice', 'noodles-shrimp', 'نودلز بالروبيان', 'Shrimp Noodles', 'نودلز مقلية مع الروبيان والخضار بصوص حار خفيف', 'Stir-fried noodles with shrimp and vegetables in a lightly spicy sauce', 35, { allergens: ['gluten', 'soy', 'eggs', 'shellfish'], modifierGroupIds: ['g-spice'], icon: 'CookingPot' }),
  it('c-rice', 'indomie-chicken', 'إندومي بالدجاج المقرمش', 'Crispy Chicken Indomie', 'إندومي يعلوه دجاج مقرمش مع الفلفل الحار والبصل الأخضر', 'Indomie noodles topped with crispy chicken, chilli and spring onion', 32, { allergens: ['gluten', 'soy', 'eggs'], modifierGroupIds: ['g-spice'], icon: 'CookingPot' }),
  it('c-rice', 'indomie-shrimp', 'إندومي بالروبيان المقرمش', 'Crispy Shrimp Indomie', 'إندومي يعلوه روبيان مقرمش مع الفلفل الحار والبصل الأخضر', 'Indomie noodles topped with crispy shrimp, chilli and spring onion', 30, { allergens: ['gluten', 'soy', 'eggs', 'shellfish'], modifierGroupIds: ['g-spice'], icon: 'CookingPot' }),
  it('c-rice', 'ramen', 'رامن كريمي حار', 'Creamy Spicy Ramen', 'رامن بصوص كريمي حار مع السمسم وأعشاب البحر', 'Ramen in a creamy, spicy sauce with sesame and seaweed', 28, { allergens: ['gluten', 'soy', 'dairy', 'sesame'], badges: ['spicy'], icon: 'Soup' }),
  it('c-rice', 'ramen-shrimp', 'رامن بالروبيان', 'Shrimp Ramen', 'رامن مع الروبيان، البيض، الفلفل الحار والبصل الأخضر', 'Ramen with shrimp, egg, chilli and spring onion', 28, { allergens: ['gluten', 'soy', 'eggs', 'shellfish'], badges: ['spicy'], icon: 'Soup' }),

  // ——— الكيك والتشيز كيك ———
  it('c-cakes', 'brownies', 'براونيز أوف', 'OFF Brownies', 'براونيز الشوكولاتة الغنية بصوص الشوكولاتة والفراولة، مع رشّة لوتس على الجانب', 'Rich chocolate brownies with chocolate sauce and strawberry, with Lotus crumble on the side', 33, { allergens: ['gluten', 'dairy', 'eggs', 'soy'], badges: ['chef'], featured: true, modifierGroupIds: ['g-ice-cream'], icon: 'Cake' }),
  it('c-cakes', 'cheesecake-strawberry', 'تشيز كيك الفراولة', 'Strawberry Cheesecake', 'تشيز كيك كريمي على قاعدة بسكويت مع صوص الفراولة وحبة فراولة طازجة', 'Creamy cheesecake on a biscuit base with strawberry sauce and a fresh strawberry', 26, { allergens: ['gluten', 'dairy', 'eggs'], icon: 'CakeSlice' }),
  it('c-cakes', 'cheesecake-pistachio', 'تشيز كيك الفستق', 'Pistachio Cheesecake', 'تشيز كيك كريمي مغطّى بصوص الفستق', 'Creamy cheesecake covered in pistachio sauce', 26, { featured: true, allergens: ['gluten', 'dairy', 'eggs', 'nuts'], icon: 'CakeSlice' }),
  it('c-cakes', 'cheesecake-nutella', 'تشيز كيك نوتيلا', 'Nutella Cheesecake', 'تشيز كيك كريمي مغطّى بالنوتيلا وخطوط الشوكولاتة البيضاء', 'Creamy cheesecake covered in Nutella with white chocolate drizzle', 26, { allergens: ['gluten', 'dairy', 'eggs', 'nuts', 'soy'], icon: 'CakeSlice' }),
  it('c-cakes', 'london-cake', 'كيكة لندن', 'London Cake', 'كيكة شوكولاتة غنية بطبقة شوكولاتة لامعة، مع رشّة بسكويت على الجانب', 'A rich chocolate cake with a glossy chocolate layer and biscuit crumble on the side', 25, { allergens: ['gluten', 'dairy', 'eggs', 'soy'], modifierGroupIds: ['g-ice-cream'], icon: 'Cake' }),
  it('c-cakes', 'lava-cake', 'لافا كيك الشوكولاتة', 'Chocolate Lava Cake', 'كيكة شوكولاتة دافئة بقلب سائل، تُقدَّم مع الآيس كريم', 'A warm chocolate cake with a molten centre, served with ice cream', 20, { allergens: ['gluten', 'dairy', 'eggs', 'soy'], icon: 'Cake' }),
  it('c-cakes', 'lotus-cake', 'كيكة اللوتس', 'Lotus Cake', 'كيكة اللوتس مع بسكويت لوتس، صوص الكراميل والتوت', 'Lotus cake with Lotus biscuit, caramel sauce and berries', 25, { allergens: ['gluten', 'dairy', 'eggs', 'soy'], modifierGroupIds: ['g-ice-cream'], icon: 'CakeSlice' }),
  it('c-cakes', 'coconut-cake', 'كيكة جوز الهند', 'Coconut Cake', 'كيكة إسفنجية بالكريمة مغطّاة بجوز الهند المبشور والتوت', 'A cream sponge cake covered in shredded coconut and berries', 25, { allergens: ['gluten', 'dairy', 'eggs'], icon: 'Cake' }),
  it('c-cakes', 'banana-pudding', 'بودينغ الموز', 'Banana Pudding', 'بودينغ الموز الكريمي بصوص الكراميل وحبة توت', 'Creamy banana pudding with caramel sauce and a raspberry', 23, { allergens: ['gluten', 'dairy', 'eggs'], icon: 'Dessert' }),
  it('c-cakes', 'hala-combo', 'هلا كومبو', 'Hala Combo', 'صحن حلا للمشاركة: ميني بان كيك، وافل وكريب مع صوص الشوكولاتة والتوت الطازج', 'A dessert platter to share: mini pancakes, waffles and crêpe with chocolate sauce and fresh berries', 60, { allergens: ['gluten', 'dairy', 'eggs', 'nuts', 'soy'], featured: true, icon: 'Dessert' }),

  // ——— الكريب والبان كيك والوافل ———
  it('c-crepes', 'crepe-nutella-ice-cream', 'كريب نوتيلا مع آيس كريم', 'Nutella Crêpe with Ice Cream', 'كريب مغطّى بالنوتيلا والشوكولاتة البيضاء، مع كرة آيس كريم', 'A crêpe covered in Nutella and white chocolate with a scoop of ice cream', 22, { allergens: ['gluten', 'dairy', 'eggs', 'nuts', 'soy'], icon: 'Dessert' }),
  it('c-crepes', 'crepe-pistachio', 'كريب الفستق', 'Pistachio Crêpe', 'كريب بصوص الفستق والشوكولاتة البيضاء مع فستق مطحون وفراولة', 'A crêpe with pistachio sauce and white chocolate, crushed pistachio and strawberry', 20, { allergens: ['gluten', 'dairy', 'eggs', 'nuts'], modifierGroupIds: ['g-ice-cream'], icon: 'Dessert' }),
  it('c-crepes', 'crepe-lotus', 'كريب اللوتس', 'Lotus Crêpe', 'كريب بصوص اللوتس والشوكولاتة البيضاء مع بسكويت اللوتس المطحون', 'A crêpe with Lotus sauce and white chocolate, finished with crushed Lotus biscuit', 20, { allergens: ['gluten', 'dairy', 'eggs', 'soy'], modifierGroupIds: ['g-ice-cream'], icon: 'Dessert' }),
  it('c-crepes', 'sushi-crepe', 'سوشي كريب', 'Sushi Crêpe', 'لفائف كريب محشوة بالكيك والكريمة ومقطّعة على طريقة السوشي، مع صوص الشوكولاتة', 'Crêpe rolls filled with cake and cream, sliced sushi-style and served with chocolate sauce', 28, { featured: true, allergens: ['gluten', 'dairy', 'eggs', 'soy'], icon: 'Dessert' }),
  it('c-crepes', 'mini-pancakes-nutella', 'ميني بان كيك نوتيلا', 'Nutella Mini Pancakes', 'ميني بان كيك مغطّى بالنوتيلا والشوكولاتة البيضاء مع فراولة', 'Mini pancakes covered in Nutella and white chocolate with a strawberry', 15, { allergens: ['gluten', 'dairy', 'eggs', 'nuts', 'soy'], modifierGroupIds: ['g-ice-cream'], icon: 'Dessert' }),
  it('c-crepes', 'mini-pancakes-pistachio', 'ميني بان كيك الفستق', 'Pistachio Mini Pancakes', 'ميني بان كيك مغطّى بصوص الفستق والشوكولاتة البيضاء مع فراولة', 'Mini pancakes covered in pistachio sauce and white chocolate with a strawberry', 20, { allergens: ['gluten', 'dairy', 'eggs', 'nuts'], modifierGroupIds: ['g-ice-cream'], icon: 'Dessert' }),
  it('c-crepes', 'pancakes', 'بان كيك كلاسيك', 'Classic Pancakes', 'بان كيك طري مع الفواكه الطازجة والتوت، يُقدَّم مع صوص الشوكولاتة', 'Fluffy pancakes with fresh fruit and berries, served with chocolate sauce', 25, { allergens: ['gluten', 'dairy', 'eggs'], modifierGroupIds: ['g-ice-cream'], icon: 'Dessert' }),
  it('c-crepes', 'waffle-nutella', 'وافل نوتيلا', 'Nutella Waffle', 'وافل ذهبي مغطّى بالنوتيلا والشوكولاتة البيضاء مع فراولة', 'A golden waffle covered in Nutella and white chocolate with a strawberry', 25, { allergens: ['gluten', 'dairy', 'eggs', 'nuts', 'soy'], modifierGroupIds: ['g-ice-cream'], icon: 'Dessert' }),

  // ——— القهوة الساخنة ———
  it('c-hot', 'espresso', 'إسبريسو', 'Espresso', 'شوت إسبريسو مركّز بكريما ذهبية. سنجل أو دبل', 'A concentrated espresso shot with golden crema. Single or double', 10, { modifierGroupIds: ['g-shot-2'], icon: 'Coffee' }),
  it('c-hot', 'americano', 'أمريكانو', 'Americano', 'إسبريسو مع الماء الساخن، قهوة سوداء بنكهة ناعمة', 'Espresso with hot water: a smooth black coffee', 16, { modifierGroupIds: SYRUP, icon: 'Coffee' }),
  it('c-hot', 'cappuccino', 'كابتشينو', 'Cappuccino', 'إسبريسو مع حليب مبخّر ورغوة كثيفة', 'Espresso with steamed milk and a thick layer of foam', 18, { allergens: ['dairy'], modifierGroupIds: SYRUP, icon: 'Coffee' }),
  it('c-hot', 'caffe-latte', 'كافيه لاتيه', 'Caffè Latte', 'إسبريسو مع حليب مبخّر ناعم. سنجل أو دبل', 'Espresso with silky steamed milk. Single or double', 17, { allergens: ['dairy'], modifierGroupIds: ['g-shot-2', ...SYRUP], icon: 'Coffee' }),
  it('c-hot', 'flat-white', 'فلات وايت', 'Flat White', 'شوت إسبريسو مزدوج مع طبقة رقيقة من الحليب المخملي', 'A double espresso shot with a thin layer of velvety milk', 20, { allergens: ['dairy'], modifierGroupIds: SYRUP, icon: 'Coffee' }),
  it('c-hot', 'cortado', 'كورتادو', 'Cortado', 'إسبريسو مع كمية مساوية من الحليب المبخّر', 'Espresso cut with an equal part of steamed milk', 20, { allergens: ['dairy'], modifierGroupIds: SYRUP, icon: 'Coffee' }),
  it('c-hot', 'mocha', 'كافيه موكا', 'Caffè Mocha', 'إسبريسو مع الشوكولاتة والحليب المبخّر ورشّة كاكاو. سنجل أو دبل', 'Espresso with chocolate, steamed milk and a dusting of cocoa. Single or double', 20, { allergens: ['dairy', 'soy'], modifierGroupIds: ['g-shot-1', 'g-sugar'], icon: 'Coffee' }),
  it('c-hot', 'caramel-latte', 'لاتيه كراميل', 'Caramel Latte', 'لاتيه ساخن بالكراميل مع الكريمة المخفوقة وصوص الكراميل', 'A hot latte with caramel, whipped cream and caramel sauce', 20, { allergens: ['dairy'], modifierGroupIds: ['g-sugar'], icon: 'Coffee' }),
  it('c-hot', 'turkish-coffee', 'قهوة تركية', 'Turkish Coffee', 'قهوة تركية تُحضَّر في الركوة وتُقدَّم بوجهها', 'Turkish coffee brewed in a cezve and served with its foam', 12, { modifierGroupIds: ['g-sugar'], icon: 'Coffee' }),
  it('c-hot', 'v60', 'قهوة V60 المقطّرة', 'V60 Pour-Over', 'قهوة مختصة مقطّرة يدوياً بطريقة V60', 'Specialty coffee, hand-brewed with the V60 pour-over method', 30, { featured: true, icon: 'Coffee' }),
  it('c-hot', 'v60-flavoured', 'قهوة V60 بالنكهات', 'Flavoured V60', 'قهوة V60 المقطّرة بنكهة التوت', 'V60 pour-over coffee infused with berries', 35, { icon: 'Coffee' }),
  it('c-hot', 'hot-chocolate', 'شوكولاتة ساخنة', 'Hot Chocolate', 'شوكولاتة غنية ودافئة مع الكريمة المخفوقة والمارشميلو', 'Rich hot chocolate with whipped cream and marshmallows', 25, { allergens: ['dairy', 'soy'], icon: 'Coffee' }),

  // ——— القهوة الباردة ———
  it('c-iced', 'iced-americano', 'آيس أمريكانو', 'Iced Americano', 'إسبريسو مع الماء البارد والثلج', 'Espresso with cold water over ice', 18, { modifierGroupIds: SYRUP, icon: 'Snowflake' }),
  it('c-iced', 'iced-latte', 'آيس لاتيه', 'Iced Latte', 'إسبريسو مع الحليب البارد والثلج', 'Espresso with cold milk over ice', 23, { allergens: ['dairy'], modifierGroupIds: SYRUP, icon: 'Snowflake' }),
  it('c-iced', 'iced-spanish-latte', 'آيس سبانش لاتيه', 'Iced Spanish Latte', 'إسبريسو مع الحليب البارد والحليب المكثّف المحلّى', 'Espresso with cold milk and sweetened condensed milk', 25, { allergens: ['dairy'], featured: true, icon: 'Snowflake' }),
  it('c-iced', 'iced-caramel-latte', 'آيس كراميل لاتيه', 'Iced Caramel Latte', 'إسبريسو مع الحليب البارد وصوص الكراميل', 'Espresso with cold milk and caramel sauce', 27, { allergens: ['dairy'], icon: 'Snowflake' }),
  it('c-iced', 'iced-strawberry-latte', 'آيس لاتيه بالفراولة', 'Iced Strawberry Latte', 'إسبريسو مع الحليب البارد وصوص الفراولة الطازجة', 'Espresso with cold milk and fresh strawberry sauce', 25, { allergens: ['dairy'], icon: 'Snowflake' }),
  it('c-iced', 'dirty-coffee', 'ديرتي كوفي', 'Dirty Coffee', 'شوت إسبريسو ساخن يُسكب على حليب بارد كريمي', 'A hot espresso shot poured over cold, creamy milk', 30, { featured: true, allergens: ['dairy'], icon: 'Snowflake' }),
  it('c-iced', 'frappe-caramel', 'فرابيه كراميل', 'Caramel Frappé', 'قهوة مثلّجة مخفوقة مع الكراميل والكريمة المخفوقة', 'Blended iced coffee with caramel and whipped cream', 28, { allergens: ['dairy'], modifierGroupIds: ['g-cream'], icon: 'Snowflake' }),
  it('c-iced', 'frappe-chocolate', 'فرابيه شوكولاتة', 'Chocolate Frappé', 'قهوة مثلّجة مخفوقة مع الشوكولاتة والكريمة المخفوقة', 'Blended iced coffee with chocolate and whipped cream', 28, { allergens: ['dairy', 'soy'], modifierGroupIds: ['g-cream'], icon: 'Snowflake' }),

  // ——— الماتشا ———
  it('c-matcha', 'matcha-latte', 'ماتشا لاتيه', 'Matcha Latte', 'ماتشا يابانية ساخنة مع حليب مبخّر', 'Hot Japanese matcha with steamed milk', 28, { allergens: ['dairy'], icon: 'Leaf' }),
  it('c-matcha', 'iced-matcha-latte', 'آيس ماتشا لاتيه', 'Iced Matcha Latte', 'ماتشا يابانية مع الحليب البارد والثلج', 'Japanese matcha with cold milk over ice', 30, { featured: true, allergens: ['dairy'], icon: 'Leaf' }),
  it('c-matcha', 'iced-coconut-matcha', 'آيس ماتشا بحليب جوز الهند', 'Iced Coconut Milk Matcha', 'ماتشا يابانية مع حليب جوز الهند والثلج', 'Japanese matcha with coconut milk over ice', 32, { icon: 'Leaf' }),
  it('c-matcha', 'coconut-water-matcha', 'ماتشا بماء جوز الهند', 'Coconut Water Matcha', 'طبقة ماتشا يابانية فوق ماء جوز الهند البارد', 'A layer of Japanese matcha over chilled coconut water', 30, { icon: 'Leaf' }),

  // ——— الميلك شيك والسموذي ———
  it('c-shakes', 'milkshake-oreo', 'ميلك شيك أوريو', 'Oreo Milkshake', 'آيس كريم الفانيلا مخفوق مع بسكويت الأوريو والشوكولاتة', 'Vanilla ice cream blended with Oreo cookies and chocolate', 30, { allergens: ['dairy', 'gluten', 'soy'], modifierGroupIds: ['g-cream'], icon: 'Milk' }),
  it('c-shakes', 'milkshake-vanilla', 'ميلك شيك فانيلا', 'Vanilla Milkshake', 'آيس كريم الفانيلا مخفوق مع الحليب والكريمة المخفوقة', 'Vanilla ice cream blended with milk, topped with whipped cream', 25, { allergens: ['dairy'], modifierGroupIds: ['g-cream'], icon: 'Milk' }),
  it('c-shakes', 'milkshake-chocolate', 'ميلك شيك شوكولاتة', 'Chocolate Milkshake', 'آيس كريم الشوكولاتة مخفوق مع صوص الشوكولاتة والكريمة المخفوقة', 'Chocolate ice cream blended with chocolate sauce, topped with whipped cream', 28, { allergens: ['dairy', 'soy'], modifierGroupIds: ['g-cream'], icon: 'Milk' }),
  it('c-shakes', 'milkshake-strawberry', 'ميلك شيك فراولة', 'Strawberry Milkshake', 'آيس كريم مخفوق مع الفراولة الطازجة والكريمة المخفوقة', 'Ice cream blended with fresh strawberries, topped with whipped cream', 25, { allergens: ['dairy'], modifierGroupIds: ['g-cream'], icon: 'Milk' }),
  it('c-shakes', 'milkshake-banana', 'ميلك شيك موز', 'Banana Milkshake', 'آيس كريم مخفوق مع الموز الطازج ورشّة قرفة', 'Ice cream blended with fresh banana and a dusting of cinnamon', 20, { allergens: ['dairy'], icon: 'Milk' }),
  it('c-shakes', 'milkshake-pistachio', 'ميلك شيك فستق', 'Pistachio Milkshake', 'آيس كريم مخفوق مع صوص الفستق', 'Ice cream blended with pistachio sauce', 35, { allergens: ['dairy', 'nuts'], icon: 'Milk' }),
  it('c-shakes', 'acai-smoothie', 'سموذي الأساي', 'Açaí Smoothie', 'أساي مخفوق مع التوت، يعلوه التوت الأزرق والنعناع', 'Açaí blended with berries, topped with blueberries and mint', 35, { icon: 'Cherry' }),

  // ——— العصائر الطازجة ———
  it('c-juices', 'juice-orange', 'عصير برتقال', 'Orange Juice', 'برتقال طازج يُعصر عند الطلب', 'Fresh oranges pressed to order', 15, { badges: ['vegan'], icon: 'Citrus' }),
  it('c-juices', 'juice-strawberry', 'عصير فراولة', 'Strawberry Juice', 'فراولة طازجة مخفوقة مع الثلج', 'Fresh strawberries blended over ice', 15, { badges: ['vegan'], icon: 'Cherry' }),
  it('c-juices', 'juice-mango', 'عصير مانجو', 'Mango Juice', 'مانجو طازجة مخفوقة وباردة', 'Fresh mango, blended and chilled', 15, { badges: ['vegan'], icon: 'Citrus' }),
  it('c-juices', 'juice-lemon-mint', 'ليمون بالنعناع', 'Mint Lemonade', 'ليمون طازج مخفوق مع النعناع والثلج', 'Fresh lemon blended with mint and ice', 15, { badges: ['vegan'], icon: 'Citrus' }),
  it('c-juices', 'juice-avocado', 'عصير أفوكادو', 'Avocado Juice', 'أفوكادو طازج مخفوق مع الحليب', 'Fresh avocado blended with milk', 20, { allergens: ['dairy'], icon: 'Apple' }),

  // ——— الموهيتو والموكتيلات ———
  it('c-mojito', 'mojito-strawberry', 'موهيتو فراولة', 'Strawberry Mojito', 'فراولة طازجة مع الليمون، النعناع والصودا', 'Fresh strawberry with lime, mint and soda', 25, { badges: ['vegan'], icon: 'GlassWater' }),
  it('c-mojito', 'mojito-blueberry', 'موهيتو التوت الأزرق', 'Blueberry Mojito', 'توت أزرق مع الليمون، النعناع والصودا', 'Blueberry with lime, mint and soda', 25, { badges: ['vegan'], icon: 'GlassWater' }),
  it('c-mojito', 'mojito-passion-fruit', 'موهيتو باشن فروت', 'Passion Fruit Mojito', 'باشن فروت مع الليمون، النعناع والصودا', 'Passion fruit with lemon, mint and soda', 25, { featured: true, badges: ['vegan'], icon: 'GlassWater' }),
  it('c-mojito', 'mojito-vimto', 'موهيتو فيمتو', 'Vimto Mojito', 'فيمتو مع التوت، الليمون، النعناع والصودا', 'Vimto with berries, lemon, mint and soda', 17, { badges: ['vegan'], icon: 'GlassWater' }),
  it('c-mojito', 'off-cocktail', 'كوكتيل أوف', 'OFF Cocktail', 'موكتيل أوف الخاص بطبقات ملوّنة منعشة مع الفراولة', 'Our signature layered mocktail, refreshing and finished with strawberry', 23, { badges: ['chef'], icon: 'Martini' }),
  it('c-mojito', 'redbull-strawberry', 'ريد بُل ميكس فراولة', 'Red Bull Strawberry Mix', 'ريد بُل مع نكهة الفراولة والثلج', 'Red Bull with strawberry flavour over ice', 18, { icon: 'Martini' }),
  it('c-mojito', 'redbull-blue', 'ريد بُل ميكس بلو', 'Red Bull Blue Mix', 'ريد بُل مع شراب الحمضيات الأزرق (خالٍ من الكحول) والثلج', 'Red Bull with alcohol-free blue citrus syrup over ice', 20, { icon: 'Martini' }),

  // ——— المشروبات الغازية ———
  it('c-soft', 'pepsi', 'بيبسي', 'Pepsi', 'علبة مثلّجة', 'A chilled can', 4, { icon: 'CupSoda' }),
  it('c-soft', 'pepsi-diet', 'بيبسي دايت', 'Diet Pepsi', 'بدون سكر. علبة مثلّجة', 'Sugar-free. A chilled can', 4, { icon: 'CupSoda' }),
  it('c-soft', 'coca-cola', 'كوكا كولا', 'Coca-Cola', 'الطعم الأصلي. علبة مثلّجة', 'Original taste. A chilled can', 4, { icon: 'CupSoda' }),
  it('c-soft', 'fanta-orange', 'فانتا برتقال', 'Fanta Orange', 'بنكهة البرتقال. علبة مثلّجة', 'Orange flavour. A chilled can', 4, { icon: 'CupSoda' }),
  it('c-soft', '7up-diet', 'سفن أب دايت', 'Diet 7UP', 'ليمون بدون سكر. علبة مثلّجة', 'Lemon-lime, sugar-free. A chilled can', 4, { icon: 'CupSoda' }),
];

/** When this menu was written. A copy saved on a device before then is the old starter menu and gives way to it. */
export const MENU_STAMP = Date.UTC(2026, 11, 15, 18, 0);

export function sampleData(): MenuData {
  return structuredClone({
    schema: 1 as const,
    updatedAt: MENU_STAMP,
    settings,
    menus,
    categories,
    items,
    modifierGroups,
  });
}
