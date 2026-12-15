import type { AllergenId, BadgeId, Category, Item, MenuData, ModifierGroup, MenuType, Settings } from '../types';

// OFF CAFE starter menu, so the app opens ready to try. Every name, price and
// photo is edited from the admin panel, or replaced in one go by importing
// photos of the café's own menu.

const l = (ar: string, en: string) => ({ ar, en });

const settings: Settings = {
  name: l('أوف كافيه', 'OFF CAFE'),
  tagline: l('قهوة مختصة، ريوق إماراتي، وساندويتشات طازجة', 'Specialty coffee, Emirati breakfast and fresh sandwiches'),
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

const modifierGroups: ModifierGroup[] = [
  {
    id: 'g-egg-style', name: l('طريقة البيض', 'Eggs your way'), min: 1, max: 1,
    options: [opt('o-fried', 'مقلي', 'Fried'), opt('o-scrambled', 'مخفوق', 'Scrambled'), opt('o-poached', 'مسلوق بدون قشر', 'Poached')],
  },
  {
    id: 'g-bread', name: l('نوع الخبز', 'Bread'), min: 1, max: 1,
    options: [opt('o-toast', 'خبز محمّص', 'Toasted bread'), opt('o-sourdough', 'خبز العجين المخمّر', 'Sourdough', 3), opt('o-croissant', 'كرواسون', 'Croissant', 4)],
  },
  {
    id: 'g-breakfast-extras', name: l('إضافات', 'Add-ons'), min: 0, max: 0,
    options: [
      opt('o-avocado', 'أفوكادو', 'Avocado', 7),
      opt('o-halloumi', 'حلومي مشوي', 'Grilled halloumi', 8),
      opt('o-turkey', 'شرائح ديك رومي', 'Turkey slices', 7),
      opt('o-extra-egg', 'بيضة إضافية', 'Extra egg', 5),
    ],
  },
  {
    id: 'g-burger-extras', name: l('أضف إلى البرجر', 'Burger extras'), min: 0, max: 3,
    options: [
      opt('o-cheddar', 'شريحة شيدر', 'Cheddar slice', 3),
      opt('o-jalapeno', 'هالبينو', 'Jalapeños', 3),
      opt('o-bun-egg', 'بيضة مقلية', 'Fried egg', 5),
      opt('o-patty', 'قطعة لحم إضافية', 'Extra beef patty', 14),
    ],
  },
  {
    id: 'g-burger-side', name: l('الطبق الجانبي', 'Side'), min: 1, max: 1,
    options: [opt('o-fries', 'بطاطس مقلية', 'French fries'), opt('o-sweet-fries', 'بطاطس حلوة', 'Sweet potato fries', 4), opt('o-salad-side', 'سلطة خضراء', 'Green salad')],
  },
  {
    id: 'g-size', name: l('الحجم', 'Size'), min: 1, max: 1,
    options: [opt('o-regular', 'عادي', 'Regular'), opt('o-large', 'كبير', 'Large', 4)],
  },
  {
    id: 'g-milk', name: l('نوع الحليب', 'Milk'), min: 0, max: 1,
    options: [
      opt('o-full-milk', 'حليب كامل الدسم', 'Full-fat milk'),
      opt('o-skim', 'حليب قليل الدسم', 'Skimmed milk'),
      opt('o-oat', 'حليب الشوفان', 'Oat milk', 3),
      opt('o-almond', 'حليب اللوز', 'Almond milk', 3),
      opt('o-lactose', 'حليب خالٍ من اللاكتوز', 'Lactose-free milk', 2),
    ],
  },
  {
    id: 'g-coffee-extras', name: l('إضافات القهوة', 'Coffee extras'), min: 0, max: 2,
    options: [
      opt('o-shot', 'شوت إسبريسو إضافي', 'Extra espresso shot', 4),
      opt('o-vanilla', 'نكهة الفانيلا', 'Vanilla syrup', 3),
      opt('o-caramel', 'نكهة الكراميل', 'Caramel syrup', 3),
      opt('o-hazelnut', 'نكهة البندق', 'Hazelnut syrup', 3),
    ],
  },
  {
    id: 'g-sugar', name: l('السكر', 'Sugar'), min: 0, max: 1,
    options: [opt('o-nosugar', 'بدون سكر', 'No sugar'), opt('o-lightsugar', 'سكر خفيف', 'Light sugar'), opt('o-medsugar', 'سكر وسط', 'Medium sugar')],
  },
];

const cat = (id: string, ar: string, en: string, icon: string, dar = '', den = ''): Category => ({
  id, name: l(ar, en), description: l(dar, den), icon,
});

const categories: Category[] = [
  cat('c-eggs', 'أطباق البيض', 'Eggs', 'EggFried', 'تُقدّم مع خبز محمّص طازج', 'Served with freshly toasted bread'),
  cat('c-emirati', 'ريوق إماراتي', 'Emirati breakfast', 'CookingPot', 'أطباق الصباح كما تعوّدنا عليها في البيت', 'Morning dishes the way they are made at home'),
  cat('c-pastries', 'المعجنات والفطائر', 'Pastries & pancakes', 'Croissant', 'تُخبز كل صباح', 'Baked every morning'),
  cat('c-sandwiches', 'الساندويتشات', 'Sandwiches', 'Sandwich', 'بخبز الشباتا والكرواسون الطازج', 'On fresh ciabatta and croissant'),
  cat('c-burgers', 'البرجر', 'Burgers', 'Beef', 'لحم بقري طازج يُفرم يومياً، مع طبق جانبي', 'Fresh beef ground daily, served with a side'),
  cat('c-salads', 'السلطات', 'Salads', 'Salad'),
  cat('c-sides', 'الأطباق الجانبية', 'Sides', 'Popcorn'),
  cat('c-hot-coffee', 'القهوة الساخنة', 'Hot coffee', 'Coffee', 'محمصة محلياً ومختارة بعناية', 'Locally roasted, carefully chosen beans'),
  cat('c-iced-coffee', 'القهوة الباردة', 'Iced coffee', 'Snowflake'),
  cat('c-tea', 'الشاي والكرك', 'Tea & karak', 'Leaf'),
  cat('c-juices', 'العصائر الطازجة', 'Fresh juices', 'Citrus', 'تُعصر عند الطلب', 'Pressed to order'),
  cat('c-mojito', 'الموهيتو والمنعشات', 'Mojitos & refreshers', 'Martini', 'خالية من الكحول', 'Alcohol-free'),
  cat('c-shakes', 'الميلك شيك', 'Milkshakes', 'Milk'),
  cat('c-desserts', 'الحلويات', 'Desserts', 'CakeSlice', 'تُحضّر يومياً في مطبخنا', 'Made daily in our kitchen'),
];

const menus: MenuType[] = [
  {
    id: 'm-breakfast', name: l('الريوق', 'Breakfast'),
    description: l('من 7 صباحاً حتى 12 ظهراً — بيض، ريوق إماراتي ومعجنات طازجة', 'From 7 am to 12 noon — eggs, Emirati breakfast and fresh pastries'),
    categoryIds: ['c-eggs', 'c-emirati', 'c-pastries'],
  },
  {
    id: 'm-food', name: l('الأكل', 'Food'),
    description: l('ساندويتشات وبرجر وسلطات طوال اليوم', 'Sandwiches, burgers and salads all day'),
    categoryIds: ['c-sandwiches', 'c-burgers', 'c-salads', 'c-sides'],
  },
  {
    id: 'm-drinks', name: l('المشروبات', 'Drinks'),
    description: l('قهوة مختصة، كرك بالزعفران، وعصائر تُعصر عند الطلب', 'Specialty coffee, saffron karak and juices pressed to order'),
    categoryIds: ['c-hot-coffee', 'c-iced-coffee', 'c-tea', 'c-juices', 'c-mojito', 'c-shakes'],
  },
  {
    id: 'm-sweets', name: l('الحلا', 'Desserts'),
    description: l('حلويات تُحضّر يومياً، وأجمل ما يرافق قهوتك', 'Made daily, and the best company for your coffee'),
    categoryIds: ['c-desserts'],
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

const HOT = ['g-milk', 'g-coffee-extras', 'g-sugar'];
const ICED = ['g-size', 'g-milk', 'g-coffee-extras'];

const items: Item[] = [
  // ——— الريوق: البيض ———
  it('c-eggs', 'شكشوكة', 'Shakshuka', 'بيض مطهو على نار هادئة في صلصة الطماطم والفلفل الحلو والبصل مع لمسة كمّون، يُقدّم بالخبز المحمّص', 'Eggs gently cooked in a tomato, sweet pepper and onion sauce with a touch of cumin, served with toasted bread', 26, { allergens: ['eggs', 'gluten'], badges: ['popular'], featured: true, icon: 'CookingPot', modifierGroupIds: ['g-breakfast-extras'] }),
  it('c-eggs', 'شكشوكة بالجبن الفيتا', 'Feta shakshuka', 'شكشوكتنا الكلاسيكية يعلوها جبن الفيتا المفتّت والبقدونس الطازج', 'Our classic shakshuka topped with crumbled feta and fresh parsley', 29, { allergens: ['eggs', 'gluten', 'dairy'], badges: ['vegetarian'], icon: 'CookingPot', modifierGroupIds: ['g-breakfast-extras'] }),
  it('c-eggs', 'أومليت بالجبن', 'Cheese omelette', 'ثلاث بيضات مخفوقة محشوة بجبن الشيدر والموزاريلا، مع سلطة صغيرة وخبز محمّص', 'Three eggs folded with cheddar and mozzarella, with a small salad and toast', 25, { allergens: ['eggs', 'dairy', 'gluten'], badges: ['vegetarian'], icon: 'EggFried', modifierGroupIds: ['g-bread', 'g-breakfast-extras'] }),
  it('c-eggs', 'أومليت بالخضار', 'Garden omelette', 'أومليت بالفطر والفلفل الملوّن والسبانخ والبصل، مع خبز محمّص', 'Omelette with mushroom, bell peppers, spinach and onion, with toast', 24, { allergens: ['eggs', 'gluten'], badges: ['vegetarian'], icon: 'EggFried', modifierGroupIds: ['g-bread', 'g-breakfast-extras'] }),
  it('c-eggs', 'بيض على طريقتك', 'Eggs your way', 'بيضتان كما تحبهما — مقلي أو مخفوق أو مسلوق — مع طماطم مشوية وفطر سوتيه', 'Two eggs the way you like them — fried, scrambled or poached — with grilled tomato and sautéed mushroom', 22, { allergens: ['eggs', 'gluten', 'dairy'], icon: 'EggFried', modifierGroupIds: ['g-egg-style', 'g-bread', 'g-breakfast-extras'] }),
  it('c-eggs', 'بيض بنديكت', 'Eggs Benedict', 'بيضتان مسلوقتان بدون قشر على مافن إنجليزي مع شرائح الديك الرومي وصلصة الهولنديز', 'Two poached eggs on an English muffin with turkey slices and hollandaise', 36, { allergens: ['eggs', 'gluten', 'dairy'], badges: ['chef'], icon: 'EggFried' }),
  it('c-eggs', 'توست الأفوكادو بالبيض', 'Avocado toast & poached egg', 'أفوكادو مهروس بالليمون والشطة على خبز العجين المخمّر، مع بيضة مسلوقة وبذور محمّصة', 'Lime-and-chilli smashed avocado on sourdough with a poached egg and toasted seeds', 32, { allergens: ['eggs', 'gluten', 'sesame'], badges: ['new', 'vegetarian'], icon: 'EggFried' }),

  // ——— الريوق: ريوق إماراتي ———
  it('c-emirati', 'بلاليط', 'Balaleet', 'شعيرية محلّاة بالزعفران والهيل وماء الورد، يعلوها أومليت رقيق — حلو ومالح في طبق واحد', 'Sweet vermicelli with saffron, cardamom and rosewater under a thin omelette — sweet and savoury in one plate', 24, { allergens: ['gluten', 'eggs', 'dairy'], badges: ['popular'], featured: true, icon: 'CookingPot' }),
  it('c-emirati', 'رقاق بالبيض والجبن', 'Regag with egg & cheese', 'خبز الرقاق الإماراتي الرقيق المقرمش، محشو بالبيض والجبن الكريمي', 'Thin, crisp Emirati regag bread filled with egg and cream cheese', 18, { allergens: ['gluten', 'eggs', 'dairy'], icon: 'Croissant' }),
  it('c-emirati', 'جباب بالعسل', 'Chebab with honey', 'فطائر إماراتية طرية بالزعفران والهيل، تُقدّم مع العسل ودبس التمر والجبن الكريمي', 'Soft Emirati pancakes with saffron and cardamom, served with honey, date syrup and cream cheese', 22, { allergens: ['gluten', 'eggs', 'dairy'], badges: ['chef'], icon: 'Donut' }),
  it('c-emirati', 'خمير', 'Khameer', 'خبز إماراتي منفوش بالهيل وحبة البركة، مع الجبن الكريمي ودبس التمر', 'Fluffy Emirati bread with cardamom and nigella seeds, with cream cheese and date syrup', 20, { allergens: ['gluten', 'dairy', 'eggs'], icon: 'Croissant' }),
  it('c-emirati', 'بيض وطماط', 'Eggs & tomato', 'بيض مخفوق مع الطماطم والبصل والكركم على الطريقة الإماراتية، مع خبز الرقاق', 'Emirati-style scrambled eggs with tomato, onion and turmeric, with regag bread', 20, { allergens: ['eggs', 'gluten'], icon: 'EggFried' }),
  it('c-emirati', 'باجلا', 'Bajella', 'فول مسلوق بالكمّون والملح والليمون، دافئ ومشبع', 'Warm broad beans boiled with cumin, salt and lemon', 16, { badges: ['vegan'], icon: 'Soup' }),

  // ——— الريوق: المعجنات ———
  it('c-pastries', 'كرواسون بالزبدة', 'Butter croissant', 'كرواسون فرنسي بالزبدة، هش من الخارج وطري من الداخل', 'A flaky, golden French butter croissant', 12, { allergens: ['gluten', 'dairy', 'eggs'], icon: 'Croissant' }),
  it('c-pastries', 'كرواسون بالزعتر والجبن', 'Zaatar & cheese croissant', 'كرواسون محشو بالزعتر وزيت الزيتون والجبن العكاوي', "Croissant filled with za'atar, olive oil and akkawi cheese", 16, { allergens: ['gluten', 'dairy', 'eggs', 'sesame'], icon: 'Croissant' }),
  it('c-pastries', 'كرواسون باللوز', 'Almond croissant', 'كرواسون بكريمة اللوز ورقائق اللوز المحمّصة والسكر الناعم', 'Croissant with almond cream, toasted flaked almonds and icing sugar', 18, { allergens: ['gluten', 'dairy', 'eggs', 'nuts'], icon: 'Croissant' }),
  it('c-pastries', 'كرواسون بالشوكولاتة', 'Chocolate croissant', 'عجينة الكرواسون الهشة مع قطع الشوكولاتة الداكنة', 'Flaky croissant pastry with dark chocolate batons', 15, { allergens: ['gluten', 'dairy', 'eggs', 'soy'], icon: 'Croissant' }),
  it('c-pastries', 'بان كيك بالعسل والتوت', 'Honey & berry pancakes', 'ثلاث طبقات من البان كيك المنفوش مع التوت الطازج والعسل والزبدة', 'A stack of three fluffy pancakes with fresh berries, honey and butter', 28, { allergens: ['gluten', 'dairy', 'eggs'], badges: ['popular'], icon: 'Donut' }),
  it('c-pastries', 'فرنش توست بالكراميل', 'Caramel French toast', 'بريوش مغموس بالبيض والقرفة، محمّر بالزبدة مع صلصة الكراميل والموز', 'Cinnamon-egg brioche, butter-fried, with caramel sauce and banana', 30, { allergens: ['gluten', 'dairy', 'eggs'], icon: 'Croissant' }),

  // ——— الأكل: الساندويتشات ———
  it('c-sandwiches', 'ساندويتش دجاج بيستو', 'Chicken pesto sandwich', 'صدر دجاج مشوي مع صلصة البيستو والموزاريلا والطماطم المجففة في خبز الشباتا', 'Grilled chicken breast with pesto, mozzarella and sun-dried tomato in ciabatta', 32, { allergens: ['gluten', 'dairy', 'nuts'], badges: ['popular'], featured: true, icon: 'Sandwich' }),
  it('c-sandwiches', 'ساندويتش حلومي', 'Halloumi sandwich', 'حلومي مشوي مع الطماطم والخيار والجرجير وصلصة الزعتر، في خبز الشباتا', "Grilled halloumi with tomato, cucumber, rocket and za'atar dressing in ciabatta", 28, { allergens: ['gluten', 'dairy', 'sesame'], badges: ['vegetarian'], icon: 'Sandwich' }),
  it('c-sandwiches', 'كلوب ساندويتش', 'Club sandwich', 'ثلاث طبقات من التوست مع الدجاج والديك الرومي والبيض والجبن والخس والطماطم، مع بطاطس', 'Triple-decker toast with chicken, turkey, egg, cheese, lettuce and tomato, with fries', 36, { allergens: ['gluten', 'eggs', 'dairy'], icon: 'Sandwich' }),
  it('c-sandwiches', 'كرواسون الديك الرومي والجبن', 'Turkey & cheese croissant', 'كرواسون بالزبدة مع شرائح الديك الرومي وجبن الإيمنتال والخردل بالعسل', 'Butter croissant with turkey, emmental and honey mustard', 29, { allergens: ['gluten', 'dairy', 'eggs', 'mustard'], icon: 'Croissant' }),
  it('c-sandwiches', 'تونة ميلت', 'Tuna melt', 'سلطة التونة بالذرة والمايونيز مع جبن الشيدر الذائب على خبز العجين المخمّر', 'Tuna and sweetcorn mayo with melted cheddar on sourdough', 27, { allergens: ['gluten', 'fish', 'eggs', 'dairy'], icon: 'Sandwich' }),
  it('c-sandwiches', 'راب الدجاج الحار', 'Spicy chicken wrap', 'دجاج متبّل بالبابريكا والشطة مع الخس والجبن وصلصة الهالبينو، في خبز التورتيلا', 'Paprika-chilli chicken with lettuce, cheese and jalapeño sauce in a tortilla', 29, { allergens: ['gluten', 'dairy', 'eggs'], badges: ['spicy'], icon: 'Sandwich' }),

  // ——— الأكل: البرجر ———
  it('c-burgers', 'برجر لحم كلاسيك', 'Classic beef burger', 'قطعة لحم بقري طازجة 150 غ مع جبن الشيدر والخس والطماطم والمخلل وصلصة البيت، في خبز البريوش', '150 g fresh beef patty with cheddar, lettuce, tomato, pickles and house sauce in a brioche bun', 39, { allergens: ['gluten', 'dairy', 'eggs', 'sesame', 'mustard'], badges: ['popular'], featured: true, icon: 'Beef', modifierGroupIds: ['g-burger-side', 'g-burger-extras'] }),
  it('c-burgers', 'برجر لحم بالمشروم والجبن السويسري', 'Mushroom & Swiss beef burger', 'لحم بقري مع فطر سوتيه بالزبدة والثوم وجبن سويسري ذائب وصلصة الكريمة', 'Beef patty with garlic-butter mushrooms, melted Swiss cheese and a creamy sauce', 42, { allergens: ['gluten', 'dairy', 'eggs', 'sesame'], icon: 'Beef', modifierGroupIds: ['g-burger-side', 'g-burger-extras'] }),
  it('c-burgers', 'برجر لحم مدخّن', 'Smoky BBQ beef burger', 'لحم بقري مع بصل مكرمل وجبن الشيدر وصلصة الباربكيو المدخّنة وحلقات البصل المقرمشة', 'Beef patty with caramelised onion, cheddar, smoky BBQ sauce and crispy onion rings', 44, { allergens: ['gluten', 'dairy', 'eggs', 'sesame', 'mustard'], badges: ['chef'], icon: 'Beef', modifierGroupIds: ['g-burger-side', 'g-burger-extras'] }),
  it('c-burgers', 'برجر دجاج مقرمش', 'Crispy chicken burger', 'صدر دجاج مقرمش مع الكول سلو والمخلل وصلصة المايونيز بالليمون', 'Crispy chicken breast with coleslaw, pickles and lemon mayo', 36, { allergens: ['gluten', 'eggs', 'sesame'], icon: 'Drumstick', modifierGroupIds: ['g-burger-side', 'g-burger-extras'] }),
  it('c-burgers', 'برجر دجاج حار', 'Spicy chicken burger', 'دجاج مقرمش بالشطة مع الهالبينو وجبن الشيدر وصلصة السريراتشا', 'Hot crispy chicken with jalapeños, cheddar and sriracha mayo', 37, { allergens: ['gluten', 'eggs', 'dairy', 'sesame'], badges: ['spicy'], icon: 'Drumstick', modifierGroupIds: ['g-burger-side', 'g-burger-extras'] }),
  it('c-burgers', 'سلايدرز لحم', 'Beef sliders', 'ثلاث قطع برجر صغيرة بالجبن والبصل المكرمل وصلصة البيت، مع بطاطس', 'Three mini beef burgers with cheese, caramelised onion and house sauce, with fries', 38, { allergens: ['gluten', 'dairy', 'eggs', 'sesame'], icon: 'Beef' }),

  // ——— الأكل: السلطات والجانبيات ———
  it('c-salads', 'سلطة سيزر بالدجاج', 'Chicken Caesar salad', 'خس روماني مع صدر دجاج مشوي وخبز محمّص وجبن البارميزان وصلصة السيزر', 'Romaine with grilled chicken, croutons, parmesan and Caesar dressing', 34, { allergens: ['gluten', 'dairy', 'eggs', 'fish'], icon: 'Salad' }),
  it('c-salads', 'سلطة الكينوا والأفوكادو', 'Quinoa & avocado salad', 'كينوا وأفوكادو وطماطم كرزية وخيار ورمان مع صلصة الليمون وزيت الزيتون', 'Quinoa, avocado, cherry tomato, cucumber and pomegranate with lemon–olive oil dressing', 32, { badges: ['vegan', 'glutenFree'], icon: 'Salad' }),
  it('c-salads', 'سلطة الحلومي والرمان', 'Halloumi & pomegranate salad', 'حلومي مشوي مع الجرجير والرمان والجوز ودبس الرمان', 'Grilled halloumi with rocket, pomegranate, walnuts and pomegranate molasses', 32, { allergens: ['dairy', 'nuts'], badges: ['vegetarian'], icon: 'Salad' }),
  it('c-sides', 'بطاطس مقلية', 'French fries', 'بطاطس ذهبية مقرمشة مع ملح البحر', 'Crispy golden fries with sea salt', 12, { badges: ['vegan'], icon: 'Popcorn' }),
  it('c-sides', 'بطاطس بالجبن والهالبينو', 'Loaded cheese fries', 'بطاطس مقلية مع صلصة الجبن الذائبة والهالبينو', 'Fries with molten cheese sauce and jalapeños', 20, { allergens: ['dairy'], badges: ['spicy'], icon: 'Popcorn' }),
  it('c-sides', 'بطاطس حلوة', 'Sweet potato fries', 'أصابع البطاطس الحلوة المقرمشة مع صلصة المايونيز بالثوم', 'Crispy sweet potato fries with garlic mayo', 16, { allergens: ['eggs'], icon: 'Popcorn' }),
  it('c-sides', 'أصابع الموزاريلا', 'Mozzarella sticks', 'ستة أصابع موزاريلا مقرمشة مع صلصة الطماطم', 'Six crispy mozzarella sticks with tomato dip', 22, { allergens: ['gluten', 'dairy', 'eggs'], badges: ['vegetarian'], icon: 'Popcorn' }),

  // ——— المشروبات: القهوة الساخنة ———
  it('c-hot-coffee', 'سبانش لاتيه', 'Spanish latte', 'إسبريسو مزدوج مع الحليب المبخّر والحليب المكثّف المحلّى — قهوتنا الأكثر طلباً', 'Double espresso with steamed milk and sweetened condensed milk — our most-loved coffee', 20, { allergens: ['dairy'], badges: ['popular'], featured: true, icon: 'Coffee', modifierGroupIds: HOT }),
  it('c-hot-coffee', 'إسبريسو', 'Espresso', 'شوت مزدوج من حبوبنا المختصة، غني ومتوازن', 'A double shot of our specialty beans, rich and balanced', 12, { icon: 'Coffee', modifierGroupIds: ['g-sugar'] }),
  it('c-hot-coffee', 'أمريكانو', 'Americano', 'إسبريسو مزدوج مع الماء الساخن', 'Double espresso topped with hot water', 14, { icon: 'Coffee', modifierGroupIds: ['g-coffee-extras', 'g-sugar'] }),
  it('c-hot-coffee', 'كورتادو', 'Cortado', 'إسبريسو مزدوج مع كمية مساوية من الحليب المبخّر', 'Double espresso cut with an equal part of steamed milk', 16, { allergens: ['dairy'], icon: 'Coffee', modifierGroupIds: HOT }),
  it('c-hot-coffee', 'فلات وايت', 'Flat white', 'إسبريسو مزدوج مع حليب مخملي ورغوة رقيقة', 'Double espresso with velvety microfoam milk', 18, { allergens: ['dairy'], icon: 'Coffee', modifierGroupIds: HOT }),
  it('c-hot-coffee', 'كابتشينو', 'Cappuccino', 'إسبريسو مع حليب مبخّر ورغوة كثيفة', 'Espresso with steamed milk and a thick foam', 18, { allergens: ['dairy'], icon: 'Coffee', modifierGroupIds: HOT }),
  it('c-hot-coffee', 'لاتيه', 'Caffè latte', 'إسبريسو مع الكثير من الحليب المبخّر وطبقة رقيقة من الرغوة', 'Espresso with plenty of steamed milk and a light foam', 18, { allergens: ['dairy'], icon: 'Coffee', modifierGroupIds: HOT }),
  it('c-hot-coffee', 'موكا', 'Mocha', 'إسبريسو مع صلصة الشوكولاتة الداكنة والحليب المبخّر', 'Espresso with dark chocolate sauce and steamed milk', 21, { allergens: ['dairy', 'soy'], icon: 'Coffee', modifierGroupIds: HOT }),
  it('c-hot-coffee', 'قهوة مقطّرة V60', 'V60 pour-over', 'محصول مختص يتغيّر أسبوعياً، يُحضّر يدوياً — اسأل الباريستا عن محصول اليوم', "A weekly-changing single origin, hand-brewed — ask the barista about today's beans", 24, { badges: ['new'], icon: 'Coffee' }),
  it('c-hot-coffee', 'قهوة عربية', 'Arabic coffee', 'دلّة قهوة عربية بالهيل والزعفران، تُقدّم مع التمر', 'A dallah of cardamom and saffron Arabic coffee, served with dates', 25, { icon: 'Coffee' }),

  // ——— المشروبات: القهوة الباردة ———
  it('c-iced-coffee', 'آيس سبانش لاتيه', 'Iced Spanish latte', 'إسبريسو مزدوج مع الحليب البارد والحليب المكثّف على الثلج', 'Double espresso, cold milk and condensed milk over ice', 22, { allergens: ['dairy'], badges: ['popular'], featured: true, icon: 'Snowflake', modifierGroupIds: ICED }),
  it('c-iced-coffee', 'آيس لاتيه', 'Iced latte', 'إسبريسو مزدوج مع الحليب البارد على الثلج', 'Double espresso and cold milk over ice', 20, { allergens: ['dairy'], icon: 'Snowflake', modifierGroupIds: ICED }),
  it('c-iced-coffee', 'آيس أمريكانو', 'Iced Americano', 'إسبريسو مزدوج مع الماء البارد والثلج', 'Double espresso with cold water and ice', 16, { icon: 'Snowflake', modifierGroupIds: ['g-size', 'g-coffee-extras'] }),
  it('c-iced-coffee', 'آيس كراميل ماكياتو', 'Iced caramel macchiato', 'حليب بارد بالفانيلا يعلوه إسبريسو وصلصة الكراميل', 'Vanilla cold milk topped with espresso and caramel drizzle', 23, { allergens: ['dairy'], icon: 'Snowflake', modifierGroupIds: ICED }),
  it('c-iced-coffee', 'كولد برو', 'Cold brew', 'قهوة منقوعة بالماء البارد 18 ساعة، ناعمة وقليلة الحموضة', 'Steeped in cold water for 18 hours — smooth and low in acidity', 20, { icon: 'Snowflake', modifierGroupIds: ['g-size'] }),

  // ——— المشروبات: الشاي والكرك ———
  it('c-tea', 'كرك بالزعفران', 'Saffron karak', 'شاي مطبوخ بالحليب والهيل والزعفران على الطريقة الإماراتية', 'Tea slow-cooked with milk, cardamom and saffron, Emirati style', 8, { allergens: ['dairy'], badges: ['popular'], featured: true, icon: 'Coffee', modifierGroupIds: ['g-sugar'] }),
  it('c-tea', 'شاي أحمر', 'Black tea', 'شاي أسود يُقدّم مع النعناع أو الهيل حسب رغبتك', 'Black tea, served with mint or cardamom as you like', 6, { icon: 'Leaf', modifierGroupIds: ['g-sugar'] }),
  it('c-tea', 'شاي بالنعناع', 'Mint tea', 'إبريق شاي أخضر بأوراق النعناع الطازجة', 'A pot of green tea with fresh mint leaves', 10, { icon: 'Leaf', modifierGroupIds: ['g-sugar'] }),
  it('c-tea', 'ماتشا لاتيه', 'Matcha latte', 'ماتشا يابانية فاخرة مع الحليب، ساخنة أو باردة', 'Premium Japanese matcha with milk, hot or iced', 22, { allergens: ['dairy'], badges: ['new'], icon: 'Leaf', modifierGroupIds: ['g-milk'] }),
  it('c-tea', 'هوت شوكليت', 'Hot chocolate', 'شوكولاتة بلجيكية ذائبة في الحليب، مع رغوة كريمية', 'Belgian chocolate melted into steamed milk with a creamy foam', 18, { allergens: ['dairy', 'soy'], icon: 'Coffee', modifierGroupIds: ['g-milk'] }),

  // ——— المشروبات: العصائر ———
  it('c-juices', 'عصير برتقال', 'Orange juice', 'برتقال طازج يُعصر عند الطلب', 'Fresh oranges, pressed to order', 16, { badges: ['vegan'], icon: 'Citrus', modifierGroupIds: ['g-size'] }),
  it('c-juices', 'ليمون بالنعناع', 'Lemon & mint', 'ليمون طازج ونعناع مخفوقان مع الثلج', 'Fresh lemon and mint blended with ice', 16, { badges: ['vegan', 'popular'], featured: true, icon: 'Citrus', modifierGroupIds: ['g-size', 'g-sugar'] }),
  it('c-juices', 'عصير مانجو', 'Mango juice', 'مانجو ناضج مخفوق، كثيف ومنعش', 'Ripe mango, blended thick and refreshing', 18, { badges: ['vegan'], icon: 'Apple', modifierGroupIds: ['g-size'] }),
  it('c-juices', 'عصير فراولة', 'Strawberry juice', 'فراولة طازجة مخفوقة مع الثلج', 'Fresh strawberries blended with ice', 18, { badges: ['vegan'], icon: 'Cherry', modifierGroupIds: ['g-size'] }),
  it('c-juices', 'أفوكادو بالعسل والمكسرات', 'Avocado, honey & nuts', 'أفوكادو مخفوق مع الحليب والعسل، يعلوه الفستق واللوز', 'Avocado blended with milk and honey, topped with pistachio and almond', 22, { allergens: ['dairy', 'nuts'], icon: 'Apple' }),
  it('c-juices', 'كوكتيل فواكه', 'Layered fruit cocktail', 'طبقات من الأفوكادو والمانجو والفراولة، مع قطع الفواكه الطازجة', 'Layers of avocado, mango and strawberry with fresh fruit pieces', 22, { allergens: ['dairy'], icon: 'Grape' }),

  // ——— المشروبات: الموهيتو ———
  it('c-mojito', 'موهيتو كلاسيك', 'Classic mojito', 'ليمون ونعناع طازج مع الصودا والثلج', 'Lime and fresh mint with soda over ice', 20, { badges: ['vegan'], icon: 'GlassWater' }),
  it('c-mojito', 'موهيتو فراولة', 'Strawberry mojito', 'فراولة مهروسة مع الليمون والنعناع والصودا', 'Crushed strawberry, lime, mint and soda', 22, { badges: ['vegan', 'popular'], icon: 'GlassWater' }),
  it('c-mojito', 'موهيتو باشن فروت', 'Passion fruit mojito', 'باشن فروت استوائي مع الليمون والنعناع والصودا', 'Tropical passion fruit with lime, mint and soda', 22, { badges: ['vegan'], icon: 'GlassWater' }),
  it('c-mojito', 'موهيتو التوت الأزرق', 'Blueberry mojito', 'توت أزرق مع الليمون والنعناع والصودا', 'Blueberries with lime, mint and soda', 22, { badges: ['vegan', 'new'], icon: 'GlassWater' }),

  // ——— المشروبات: الميلك شيك ———
  it('c-shakes', 'ميلك شيك لوتس', 'Lotus milkshake', 'آيس كريم الفانيلا مع زبدة اللوتس وقطع البسكويت المقرمش', 'Vanilla ice cream with Lotus spread and crunchy biscuit pieces', 25, { allergens: ['dairy', 'gluten', 'soy'], badges: ['popular'], icon: 'Milk' }),
  it('c-shakes', 'ميلك شيك أوريو', 'Oreo milkshake', 'آيس كريم الفانيلا مخفوق مع بسكويت الأوريو', 'Vanilla ice cream blended with Oreo cookies', 24, { allergens: ['dairy', 'gluten', 'soy'], icon: 'Milk' }),
  it('c-shakes', 'ميلك شيك شوكولاتة', 'Chocolate milkshake', 'آيس كريم الشوكولاتة مع صلصة الشوكولاتة البلجيكية', 'Chocolate ice cream with Belgian chocolate sauce', 22, { allergens: ['dairy', 'soy'], icon: 'Milk' }),
  it('c-shakes', 'ميلك شيك فراولة', 'Strawberry milkshake', 'آيس كريم الفانيلا مع الفراولة الطازجة', 'Vanilla ice cream with fresh strawberries', 22, { allergens: ['dairy'], icon: 'Milk' }),

  // ——— الحلا ———
  it('c-desserts', 'تشيز كيك سان سباستيان', 'San Sebastián cheesecake', 'تشيز كيك باسكي محروق السطح، كريمي من الداخل، مع صلصة الشوكولاتة الدافئة', 'Burnt Basque cheesecake, creamy inside, with warm chocolate sauce', 28, { allergens: ['dairy', 'eggs', 'gluten'], badges: ['popular'], featured: true, icon: 'CakeSlice' }),
  it('c-desserts', 'لقيمات بالدبس', 'Luqaimat with date syrup', 'كرات عجين إماراتية مقرمشة بالزعفران والهيل، مع دبس التمر والسمسم', 'Crisp Emirati dumplings with saffron and cardamom, drizzled with date syrup and sesame', 18, { allergens: ['gluten', 'sesame', 'dairy'], badges: ['chef'], icon: 'Donut' }),
  it('c-desserts', 'تشيز كيك لوتس', 'Lotus cheesecake', 'تشيز كيك بارد على قاعدة بسكويت اللوتس، مع صلصة اللوتس', 'Chilled cheesecake on a Lotus biscuit base with Lotus sauce', 26, { allergens: ['dairy', 'eggs', 'gluten', 'soy'], icon: 'CakeSlice' }),
  it('c-desserts', 'كيكة الشوكولاتة', 'Chocolate fudge cake', 'كيكة شوكولاتة غنية بطبقات الفدج، تُقدّم دافئة', 'Rich chocolate cake layered with fudge, served warm', 24, { allergens: ['gluten', 'dairy', 'eggs', 'soy'], icon: 'Cake' }),
  it('c-desserts', 'أفوجاتو', 'Affogato', 'كرة آيس كريم الفانيلا يُسكب عليها شوت إسبريسو ساخن', 'A scoop of vanilla ice cream drowned in a hot espresso shot', 20, { allergens: ['dairy'], icon: 'IceCreamCone' }),
  it('c-desserts', 'كوكيز بالشوكولاتة', 'Chocolate chip cookie', 'كوكيز طرية بقطع الشوكولاتة، تُخبز يومياً', 'A soft-baked chocolate chip cookie, baked daily', 10, { allergens: ['gluten', 'dairy', 'eggs', 'soy'], icon: 'Cookie' }),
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
