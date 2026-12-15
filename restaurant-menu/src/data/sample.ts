import type { AllergenId, BadgeId, Category, Item, MenuData, ModifierGroup, MenuType, Settings } from '../types';

// Sample menu so the app opens ready to try. Everything here is replaced from
// the admin panel (names, prices, photos, colours). Nothing is a real venue.

const l = (ar: string, en: string) => ({ ar, en });

const settings: Settings = {
  name: l('سُفرة', 'Sufra'),
  tagline: l('مطبخ عربي عصري وقهوة مختصة', 'Modern Arabic kitchen & specialty coffee'),
  address: l('دبي، الإمارات العربية المتحدة', 'Dubai, United Arab Emirates'),
  brandColor: '#14595b',
  pageColor: '#f3f2ee',
  currency: l('د.إ', 'AED'),
  decimals: 2,
  serviceFeePct: 0,
  vatPct: 5,
  pricesIncludeVat: true,
  hours: [0, 1, 2, 3, 4, 5, 6].map((d) => ({ closed: false, open: '08:00', close: d === 5 || d === 6 ? '01:00' : '00:00' })),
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
    'جميع الأسعار بالدرهم الإماراتي وتشمل ضريبة القيمة المضافة 5%. أخبر النادل عن أي حساسية غذائية قبل الطلب.',
    'All prices are in AED and include 5% VAT. Please tell your server about any food allergy before you order.',
  ),
  defaultLang: 'ar',
  orderMode: 'order',
  table: '',
  showWelcome: true,
  idleMinutes: 5,
  adminPin: '1234',
};

const modifierGroups: ModifierGroup[] = [
  {
    id: 'g-egg-extras', name: l('إضافات', 'Add-ons'), min: 0, max: 0,
    options: [
      { id: 'o-avocado', name: l('أفوكادو', 'Avocado'), price: 8 },
      { id: 'o-halloumi', name: l('حلومي مشوي', 'Grilled halloumi'), price: 10 },
      { id: 'o-turkey', name: l('شرائح لحم ديك رومي', 'Turkey slices'), price: 9 },
      { id: 'o-egg', name: l('بيضة إضافية', 'Extra egg'), price: 6 },
    ],
  },
  {
    id: 'g-egg-style', name: l('طريقة البيض', 'Eggs style'), min: 1, max: 1,
    options: [
      { id: 'o-fried', name: l('مقلي', 'Fried'), price: 0 },
      { id: 'o-scrambled', name: l('مخفوق', 'Scrambled'), price: 0 },
      { id: 'o-poached', name: l('مسلوق بدون قشر', 'Poached'), price: 0 },
    ],
  },
  {
    id: 'g-doneness', name: l('درجة الاستواء', 'Cooking'), min: 1, max: 1,
    options: [
      { id: 'o-mr', name: l('نصف استواء', 'Medium rare'), price: 0 },
      { id: 'o-m', name: l('متوسط', 'Medium'), price: 0 },
      { id: 'o-wd', name: l('مستوٍ جيداً', 'Well done'), price: 0 },
    ],
  },
  {
    id: 'g-side', name: l('الطبق الجانبي', 'Side'), min: 1, max: 1,
    options: [
      { id: 'o-fries', name: l('بطاطا مقلية', 'Fries'), price: 0 },
      { id: 'o-rice', name: l('أرز بالشعيرية', 'Vermicelli rice'), price: 0 },
      { id: 'o-salad', name: l('سلطة خضراء', 'Green salad'), price: 0 },
      { id: 'o-truffle', name: l('بطاطا بالكمأة', 'Truffle fries'), price: 7 },
    ],
  },
  {
    id: 'g-burger', name: l('أضف إلى البرغر', 'Burger extras'), min: 0, max: 3,
    options: [
      { id: 'o-cheese', name: l('جبنة شيدر', 'Cheddar'), price: 4 },
      { id: 'o-jalapeno', name: l('هالبينو', 'Jalapeño'), price: 3 },
      { id: 'o-bun-egg', name: l('بيضة مقلية', 'Fried egg'), price: 5 },
      { id: 'o-patty', name: l('قطعة لحم إضافية', 'Extra patty'), price: 15 },
    ],
  },
  {
    id: 'g-size', name: l('الحجم', 'Size'), min: 1, max: 1,
    options: [
      { id: 'o-reg', name: l('عادي', 'Regular'), price: 0 },
      { id: 'o-large', name: l('كبير', 'Large'), price: 5 },
    ],
  },
  {
    id: 'g-milk', name: l('نوع الحليب', 'Milk'), min: 0, max: 1,
    options: [
      { id: 'o-full', name: l('حليب كامل الدسم', 'Full-fat milk'), price: 0 },
      { id: 'o-skim', name: l('قليل الدسم', 'Skimmed'), price: 0 },
      { id: 'o-oat', name: l('حليب الشوفان', 'Oat milk'), price: 3 },
      { id: 'o-almond', name: l('حليب اللوز', 'Almond milk'), price: 3 },
    ],
  },
  {
    id: 'g-sugar', name: l('السكر', 'Sugar'), min: 0, max: 1,
    options: [
      { id: 'o-nosugar', name: l('بدون سكر', 'No sugar'), price: 0 },
      { id: 'o-lightsugar', name: l('سكر خفيف', 'Light sugar'), price: 0 },
      { id: 'o-medsugar', name: l('سكر وسط', 'Medium sugar'), price: 0 },
    ],
  },
];

const cat = (id: string, ar: string, en: string, icon: string, dar = '', den = ''): Category => ({
  id, name: l(ar, en), description: l(dar, den), icon,
});

const categories: Category[] = [
  cat('c-eggs', 'أطباق البيض', 'Eggs', 'EggFried', 'كل الأطباق تقدّم مع خبز محمّص', 'All served with toasted bread'),
  cat('c-arabic-bf', 'فطور عربي', 'Arabic breakfast', 'CookingPot'),
  cat('c-bakery', 'مناقيش ومعجنات', 'Manakish & bakery', 'Croissant', 'تُخبز طازجة كل صباح', 'Baked fresh every morning'),
  cat('c-starters', 'المقبلات', 'Starters', 'Soup'),
  cat('c-salads', 'السلطات', 'Salads', 'Salad'),
  cat('c-grills', 'المشاوي', 'Grills', 'Beef', 'على الفحم، مع خبز عربي وصلصة الثوم', 'Charcoal grilled, with Arabic bread and garlic sauce'),
  cat('c-mains', 'الأطباق الرئيسية', 'Mains', 'Fish'),
  cat('c-burgers', 'البرغر والساندويتشات', 'Burgers & sandwiches', 'Sandwich'),
  cat('c-kids', 'للصغار', 'For kids', 'Popcorn', 'لمن هم دون 12 سنة', 'For guests under 12'),
  cat('c-desserts', 'الحلويات', 'Desserts', 'CakeSlice'),
  cat('c-coffee', 'القهوة', 'Coffee', 'Coffee'),
  cat('c-tea', 'الشاي', 'Tea', 'Leaf'),
  cat('c-juices', 'عصائر طازجة', 'Fresh juices', 'Citrus'),
  cat('c-mocktails', 'موكتيل', 'Mocktails', 'GlassWater'),
  cat('c-soft', 'مياه ومشروبات غازية', 'Water & soft drinks', 'CupSoda'),
];

const menus: MenuType[] = [
  {
    id: 'm-breakfast', name: l('الفطور', 'Breakfast'),
    description: l('يقدّم من 8 صباحاً حتى 12 ظهراً', 'Served 8 am to 12 noon'),
    categoryIds: ['c-eggs', 'c-arabic-bf', 'c-bakery'],
  },
  {
    id: 'm-main', name: l('الغداء والعشاء', 'Lunch & dinner'),
    description: l('أطباق عربية بلمسة عصرية، من الفحم إلى الفرن', 'Arabic plates with a modern touch, from the grill to the oven'),
    categoryIds: ['c-starters', 'c-salads', 'c-grills', 'c-mains', 'c-burgers', 'c-kids', 'c-desserts'],
  },
  {
    id: 'm-drinks', name: l('المشروبات', 'Drinks'),
    description: l('قهوة مختصة، شاي، وعصائر تُعصر عند الطلب', 'Specialty coffee, tea and juices pressed to order'),
    categoryIds: ['c-coffee', 'c-tea', 'c-juices', 'c-mocktails', 'c-soft'],
  },
];

type Opt = Partial<Pick<Item, 'allergens' | 'badges' | 'calories' | 'modifierGroupIds' | 'featured' | 'soldOut' | 'icon'>>;
let n = 0;
const it = (categoryId: string, ar: string, en: string, dar: string, den: string, price: number, o: Opt = {}): Item => ({
  id: `i-${++n}`,
  categoryId,
  name: l(ar, en),
  description: l(dar, den),
  price,
  allergens: (o.allergens ?? []) as AllergenId[],
  badges: (o.badges ?? []) as BadgeId[],
  calories: o.calories,
  modifierGroupIds: o.modifierGroupIds ?? [],
  featured: o.featured,
  soldOut: o.soldOut,
  icon: o.icon,
});

const items: Item[] = [
  // Breakfast
  it('c-eggs', 'شكشوكة سُفرة', 'Sufra shakshuka', 'بيض مطهو في صلصة الطماطم والفلفل الأحمر، مع فيتا مخفوقة وخبز البيتا', 'Eggs baked in tomato and red pepper sauce, whipped feta and pita', 46, { allergens: ['eggs', 'dairy', 'gluten'], badges: ['popular'], calories: 520, modifierGroupIds: ['g-egg-extras'], featured: true, icon: 'EggFried' }),
  it('c-eggs', 'بيض بنديكت بالزعتر', 'Zaatar benedict', 'كرواسون بالزعتر، لبنة، أفوكادو، بيضتان مسلوقتان وصلصة الهولنديز', 'Zaatar croissant, labneh, avocado, two poached eggs and hollandaise', 52, { allergens: ['eggs', 'dairy', 'gluten', 'sesame'], badges: ['chef'], calories: 640, modifierGroupIds: ['g-egg-extras'], icon: 'Egg' }),
  it('c-eggs', 'أومليت بالخضار', 'Garden omelette', 'ثلاث بيضات مع الفطر والسبانخ والطماطم، تقدّم مع بطاطا محمّرة', 'Three eggs with mushroom, spinach and tomato, with roasted potatoes', 42, { allergens: ['eggs', 'dairy'], badges: ['vegetarian'], calories: 480, modifierGroupIds: ['g-egg-extras'], icon: 'EggFried' }),
  it('c-eggs', 'بيض على ذوقك', 'Eggs your way', 'بيضتان كما تحب مع خبز محمّص وزبدة وسلطة جانبية', 'Two eggs as you like them, with toast, butter and side salad', 34, { allergens: ['eggs', 'gluten', 'dairy'], calories: 390, modifierGroupIds: ['g-egg-style', 'g-egg-extras'], icon: 'Egg' }),
  it('c-arabic-bf', 'فول مدمّس', 'Foul medames', 'فول مطهو ببطء مع الكمون وزيت الزيتون والليمون', 'Slow-cooked fava beans with cumin, olive oil and lemon', 28, { badges: ['vegan'], calories: 410, icon: 'CookingPot' }),
  it('c-arabic-bf', 'فطور سُفرة للشخصين', 'Sufra breakfast for two', 'حمص، فول، لبنة، حلومي، زيتون، خضار طازجة، بيض وخبز من الفرن', 'Hummus, foul, labneh, halloumi, olives, fresh vegetables, eggs and oven bread', 115, { allergens: ['dairy', 'eggs', 'gluten', 'sesame'], badges: ['popular'], calories: 1450, featured: true, icon: 'CookingPot' }),
  it('c-arabic-bf', 'بلاليط', 'Balaleet', 'شعيرية حلوة بالزعفران والهيل، تعلوها عجة رقيقة', 'Sweet saffron and cardamom vermicelli topped with a thin omelette', 32, { allergens: ['gluten', 'eggs'], calories: 520, icon: 'CookingPot' }),
  it('c-bakery', 'منقوشة زعتر', 'Zaatar manousheh', 'زعتر بلدي وزيت زيتون على عجين طازج', 'Wild thyme and olive oil on fresh dough', 18, { allergens: ['gluten', 'sesame'], badges: ['vegan'], calories: 430, icon: 'Croissant' }),
  it('c-bakery', 'منقوشة جبنة', 'Cheese manousheh', 'جبنة عكاوي وموزاريلا مذابة', 'Melted akkawi and mozzarella', 22, { allergens: ['gluten', 'dairy'], badges: ['vegetarian'], calories: 560, icon: 'Croissant' }),
  it('c-bakery', 'كرواسون بالزبدة', 'Butter croissant', 'كرواسون فرنسي بالزبدة يقدم مع المربى', 'French butter croissant with jam', 16, { allergens: ['gluten', 'dairy', 'eggs'], calories: 310, icon: 'Croissant' }),
  // Lunch & dinner
  it('c-starters', 'حمص بيروتي', 'Beiruti hummus', 'حمص بالطحينة مع البقدونس والثوم والكمون', 'Hummus with tahini, parsley, garlic and cumin', 26, { allergens: ['sesame'], badges: ['vegan'], calories: 340, icon: 'Soup' }),
  it('c-starters', 'شوربة عدس', 'Lentil soup', 'شوربة عدس أحمر مع الليمون والخبز المحمّص', 'Red lentil soup with lemon and croutons', 24, { allergens: ['gluten', 'celery'], badges: ['vegan'], calories: 260, icon: 'Soup' }),
  it('c-starters', 'كبة مقلية', 'Fried kibbeh', 'أربع قطع كبة باللحم والصنوبر مع اللبن', 'Four beef and pine nut kibbeh with yoghurt', 34, { allergens: ['gluten', 'nuts', 'dairy'], calories: 520, icon: 'Drumstick' }),
  it('c-starters', 'حلومي مشوي', 'Grilled halloumi', 'حلومي مشوي مع دبس الرمان والنعناع', 'Grilled halloumi with pomegranate molasses and mint', 32, { allergens: ['dairy'], badges: ['vegetarian'], calories: 380, icon: 'Soup' }),
  it('c-salads', 'فتوش', 'Fattoush', 'خضار موسمية، خبز محمّص، سماق ودبس رمان', 'Seasonal vegetables, toasted bread, sumac and pomegranate', 30, { allergens: ['gluten'], badges: ['vegan', 'popular'], calories: 290, icon: 'Salad' }),
  it('c-salads', 'تبولة', 'Tabbouleh', 'بقدونس، برغل ناعم، طماطم وليمون', 'Parsley, fine bulgur, tomato and lemon', 28, { allergens: ['gluten'], badges: ['vegan'], calories: 220, icon: 'Salad' }),
  it('c-salads', 'سلطة الكينوا والأفوكادو', 'Quinoa & avocado salad', 'كينوا، أفوكادو، رمان، جرجير وصلصة الليمون', 'Quinoa, avocado, pomegranate, rocket and lemon dressing', 38, { badges: ['vegan', 'glutenFree', 'new'], calories: 410, icon: 'LeafyGreen' }),
  it('c-grills', 'مشاوي مشكلة', 'Mixed grill', 'شيش طاووق، كباب لحم وريش غنم، مع بطاطا وخضار مشوية', 'Shish taouk, lamb kebab and lamb chops, with fries and grilled vegetables', 98, { allergens: ['dairy', 'mustard'], badges: ['popular', 'chef'], calories: 1180, modifierGroupIds: ['g-side'], featured: true, icon: 'Beef' }),
  it('c-grills', 'شيش طاووق', 'Shish taouk', 'دجاج متبّل باللبن والليمون، مع ثومية', 'Chicken marinated in yoghurt and lemon, with garlic sauce', 58, { allergens: ['dairy', 'eggs'], calories: 690, modifierGroupIds: ['g-side'], icon: 'Drumstick' }),
  it('c-grills', 'ستيك ريب آي', 'Rib-eye steak', '300 غرام لحم أسترالي مع صلصة الفلفل', '300 g Australian rib-eye with pepper sauce', 145, { allergens: ['dairy'], calories: 980, modifierGroupIds: ['g-doneness', 'g-side'], icon: 'Beef' }),
  it('c-mains', 'سمك هامور مشوي', 'Grilled hammour', 'فيليه هامور مع الصيادية وصلصة الطحينة', 'Hammour fillet with sayadieh rice and tahini sauce', 92, { allergens: ['fish', 'sesame'], calories: 720, icon: 'Fish' }),
  it('c-mains', 'مجبوس دجاج', 'Chicken machboos', 'أرز بالبهارات الخليجية مع دجاج مطهو ودقوس', 'Gulf-spiced rice with slow-cooked chicken and daqous', 64, { badges: ['popular'], calories: 950, featured: true, icon: 'CookingPot' }),
  it('c-mains', 'باستا بالفطر والكمأة', 'Truffle mushroom pasta', 'فوتوتشيني بصلصة الكريمة والفطر وزيت الكمأة', 'Fettuccine with cream, mushrooms and truffle oil', 62, { allergens: ['gluten', 'dairy', 'eggs'], badges: ['vegetarian'], calories: 840, icon: 'CookingPot' }),
  it('c-mains', 'روبيان بالثوم', 'Garlic prawns', 'روبيان مقلي بالزبدة والثوم والكزبرة مع الأرز', 'Prawns sautéed in butter, garlic and coriander, with rice', 88, { allergens: ['shellfish', 'dairy'], badges: ['spicy'], calories: 640, soldOut: true, icon: 'Fish' }),
  it('c-burgers', 'برغر سُفرة', 'Sufra burger', 'لحم أنغوس، جبنة شيدر، بصل مكرمل وصلصة البيت', 'Angus beef, cheddar, caramelised onion and house sauce', 58, { allergens: ['gluten', 'dairy', 'eggs', 'mustard', 'sesame'], badges: ['popular'], calories: 920, modifierGroupIds: ['g-doneness', 'g-burger'], featured: true, icon: 'Sandwich' }),
  it('c-burgers', 'برغر دجاج حار', 'Spicy chicken burger', 'دجاج مقرمش، صلصة حارة، ملفوف ومخلل', 'Crispy chicken, hot sauce, slaw and pickles', 52, { allergens: ['gluten', 'eggs', 'mustard', 'sesame'], badges: ['spicy'], calories: 860, modifierGroupIds: ['g-burger'], icon: 'Sandwich' }),
  it('c-burgers', 'شاورما دجاج عربي', 'Chicken shawarma plate', 'شاورما مقطّعة بالخبز العربي مع ثومية ومخلل وبطاطا', 'Sliced shawarma in Arabic bread with garlic sauce, pickles and fries', 42, { allergens: ['gluten', 'eggs'], calories: 780, icon: 'Sandwich' }),
  it('c-kids', 'أصابع الدجاج', 'Chicken tenders', 'قطع دجاج مقرمشة مع بطاطا وعصير صغير', 'Crispy chicken with fries and a small juice', 35, { allergens: ['gluten', 'eggs'], calories: 560, icon: 'Drumstick' }),
  it('c-kids', 'ميني برغر', 'Mini burgers', 'قطعتا برغر صغيرتان مع بطاطا', 'Two small burgers with fries', 38, { allergens: ['gluten', 'dairy', 'sesame'], calories: 640, icon: 'Sandwich' }),
  it('c-desserts', 'كنافة بالجبنة', 'Cheese kunafa', 'كنافة ساخنة بالجبنة والقطر والفستق', 'Warm cheese kunafa with syrup and pistachio', 38, { allergens: ['gluten', 'dairy', 'nuts'], badges: ['popular'], calories: 610, featured: true, icon: 'CakeSlice' }),
  it('c-desserts', 'كيكة التمر بالدبس', 'Sticky date cake', 'كيكة تمر دافئة مع صلصة الدبس وآيس كريم الفانيلا', 'Warm date cake, date-molasses toffee and vanilla ice cream', 36, { allergens: ['gluten', 'dairy', 'eggs'], badges: ['chef'], calories: 650, icon: 'Cake' }),
  it('c-desserts', 'آيس كريم عربي', 'Arabic ice cream', 'بوظة بالمستكة والقشطة والفستق', 'Mastic and ashta ice cream with pistachio', 28, { allergens: ['dairy', 'nuts'], calories: 340, icon: 'IceCreamCone' }),
  // Drinks
  it('c-coffee', 'قهوة عربية', 'Arabic coffee', 'دلة قهوة بالهيل والزعفران مع تمر', 'A dallah of cardamom and saffron coffee with dates', 25, { calories: 40, icon: 'Coffee' }),
  it('c-coffee', 'سبانش لاتيه', 'Spanish latte', 'إسبريسو مع الحليب المكثّف المحلّى', 'Espresso with sweetened condensed milk', 24, { allergens: ['dairy'], badges: ['popular'], calories: 260, modifierGroupIds: ['g-size', 'g-milk'], featured: true, icon: 'Coffee' }),
  it('c-coffee', 'كابتشينو', 'Cappuccino', 'إسبريسو مع رغوة الحليب', 'Espresso with milk foam', 20, { allergens: ['dairy'], calories: 140, modifierGroupIds: ['g-size', 'g-milk', 'g-sugar'], icon: 'Coffee' }),
  it('c-coffee', 'قهوة V60', 'V60 pour-over', 'محاصيل مختصة تتغيّر كل أسبوع — اسأل النادل', 'Single-origin beans that change weekly — ask your server', 26, { calories: 5, badges: ['new'], icon: 'Coffee' }),
  it('c-tea', 'شاي كرك', 'Karak tea', 'شاي بالحليب والهيل والزعفران', 'Tea with milk, cardamom and saffron', 12, { allergens: ['dairy'], badges: ['popular'], calories: 180, modifierGroupIds: ['g-sugar'], icon: 'Coffee' }),
  it('c-tea', 'شاي بالنعناع', 'Mint tea', 'إبريق شاي أخضر بالنعناع الطازج', 'A pot of green tea with fresh mint', 18, { calories: 0, modifierGroupIds: ['g-sugar'], icon: 'Leaf' }),
  it('c-juices', 'عصير برتقال', 'Orange juice', 'يُعصر عند الطلب', 'Pressed to order', 20, { badges: ['vegan'], calories: 160, modifierGroupIds: ['g-size'], icon: 'Citrus' }),
  it('c-juices', 'ليمون بالنعناع', 'Lemon mint', 'ليمون طازج ونعناع مثلّج', 'Fresh lemon and mint, blended with ice', 22, { badges: ['vegan', 'popular'], calories: 120, modifierGroupIds: ['g-size', 'g-sugar'], featured: true, icon: 'Citrus' }),
  it('c-juices', 'أفوكادو بالعسل', 'Avocado & honey', 'أفوكادو مخفوق مع الحليب والعسل والمكسرات', 'Avocado blended with milk, honey and nuts', 28, { allergens: ['dairy', 'nuts'], calories: 420, icon: 'Apple' }),
  it('c-mocktails', 'موهيتو الرمان', 'Pomegranate mojito', 'رمان، نعناع، ليمون وصودا', 'Pomegranate, mint, lime and soda', 26, { badges: ['new'], calories: 140, icon: 'GlassWater' }),
  it('c-mocktails', 'باشن فروت سبريتز', 'Passion fruit spritz', 'باشن فروت، برتقال وصودا التونيك', 'Passion fruit, orange and tonic', 26, { calories: 150, icon: 'GlassWater' }),
  it('c-soft', 'مياه معدنية', 'Still water', 'عبوة 500 مل', '500 ml bottle', 8, { calories: 0, icon: 'GlassWater' }),
  it('c-soft', 'مياه غازية', 'Sparkling water', 'عبوة 330 مل', '330 ml bottle', 12, { calories: 0, icon: 'GlassWater' }),
  it('c-soft', 'مشروب غازي', 'Soft drink', 'كولا، كولا دايت، برتقال أو سفن', 'Cola, diet cola, orange or lemon-lime', 10, { calories: 140, icon: 'CupSoda' }),
];

export function sampleData(): MenuData {
  return structuredClone({
    schema: 1 as const,
    updatedAt: 0,
    isSample: true,
    settings,
    menus,
    categories,
    items,
    modifierGroups,
  });
}
