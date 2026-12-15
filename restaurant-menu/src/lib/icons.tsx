import {
  Apple, Bean, Beef, Cake, CakeSlice, Carrot, Citrus, Coffee, CookingPot, Croissant, CupSoda, Dessert, Droplet, Drumstick, Egg,
  EggFried, Fish, Flame, FlaskConical, GlassWater, IceCreamCone, Leaf, LeafyGreen, Milk, Nut, Pizza, Popcorn, Salad, Sandwich,
  Shell, Soup, Sparkles, Sprout, Star, ChefHat, Utensils, Vegan, Wheat, WheatOff, Cookie, Donut, Grape, Cherry, Banana, Snowflake, Martini,
  type LucideIcon,
} from 'lucide-react';
import type { AllergenId, BadgeId, L } from '../types';

/** Icons used when a dish or category has no photo yet. */
export const FOOD_ICONS: Record<string, LucideIcon> = {
  Utensils, EggFried, Egg, Croissant, CookingPot, Soup, Salad, LeafyGreen, Beef, Drumstick, Fish, Sandwich, Pizza, Popcorn,
  CakeSlice, Cake, Cookie, Donut, Dessert, IceCreamCone, Coffee, Snowflake, Leaf, Citrus, Apple, Grape, Cherry, Banana, GlassWater, Martini, CupSoda, Milk,
};

export const foodIcon = (name?: string): LucideIcon => (name && FOOD_ICONS[name]) || Utensils;

export const ALLERGENS: { id: AllergenId; name: L; Icon: LucideIcon }[] = [
  { id: 'gluten', name: { ar: 'غلوتين', en: 'Gluten' }, Icon: Wheat },
  { id: 'dairy', name: { ar: 'ألبان', en: 'Dairy' }, Icon: Milk },
  { id: 'eggs', name: { ar: 'بيض', en: 'Eggs' }, Icon: Egg },
  { id: 'nuts', name: { ar: 'مكسرات', en: 'Tree nuts' }, Icon: Nut },
  { id: 'peanuts', name: { ar: 'فول سوداني', en: 'Peanuts' }, Icon: Bean },
  { id: 'fish', name: { ar: 'سمك', en: 'Fish' }, Icon: Fish },
  { id: 'shellfish', name: { ar: 'قشريات', en: 'Shellfish' }, Icon: Shell },
  { id: 'soy', name: { ar: 'صويا', en: 'Soy' }, Icon: Sprout },
  { id: 'sesame', name: { ar: 'سمسم', en: 'Sesame' }, Icon: Droplet },
  { id: 'mustard', name: { ar: 'خردل', en: 'Mustard' }, Icon: FlaskConical },
  { id: 'celery', name: { ar: 'كرفس', en: 'Celery' }, Icon: Carrot },
  { id: 'sulphites', name: { ar: 'كبريتات', en: 'Sulphites' }, Icon: Grape },
];

export const BADGES: { id: BadgeId; name: L; Icon: LucideIcon; tone: string }[] = [
  { id: 'popular', name: { ar: 'الأكثر طلباً', en: 'Popular' }, Icon: Star, tone: 'brand' },
  { id: 'chef', name: { ar: 'اختيار الشيف', en: "Chef's pick" }, Icon: ChefHat, tone: 'brand' },
  { id: 'new', name: { ar: 'جديد', en: 'New' }, Icon: Sparkles, tone: 'gold' },
  { id: 'spicy', name: { ar: 'حار', en: 'Spicy' }, Icon: Flame, tone: 'red' },
  { id: 'vegetarian', name: { ar: 'نباتي', en: 'Vegetarian' }, Icon: Leaf, tone: 'green' },
  { id: 'vegan', name: { ar: 'نباتي صرف', en: 'Vegan' }, Icon: Vegan, tone: 'green' },
  { id: 'glutenFree', name: { ar: 'خالٍ من الغلوتين', en: 'Gluten-free' }, Icon: WheatOff, tone: 'green' },
];

export const toneClass: Record<string, string> = {
  brand: 'bg-brand text-brand-ink',
  gold: 'bg-[#f1e2bf] text-[#6b4e00]',
  red: 'bg-[#f8ddd8] text-[#962a1c]',
  green: 'bg-[#e3eedd] text-[#2f5d2b]',
};
