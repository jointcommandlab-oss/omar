export type Lang = 'ar' | 'en';

/** A text in both languages. English may be left empty: Arabic is shown instead. */
export interface L {
  ar: string;
  en: string;
}

export interface MenuType {
  id: string;
  name: L;
  description: L;
  /** Categories shown under this menu, in order. */
  categoryIds: string[];
  hidden?: boolean;
}

export interface Category {
  id: string;
  name: L;
  description: L;
  image?: string;
  /** Icon shown when there is no photo (sample data). */
  icon?: string;
  hidden?: boolean;
}

export interface ModifierOption {
  id: string;
  name: L;
  price: number;
  soldOut?: boolean;
}

export interface ModifierGroup {
  id: string;
  name: L;
  /** 0 = optional. 1 or more = the guest must pick at least this many. */
  min: number;
  /** 1 = choose one. 0 = no limit. */
  max: number;
  options: ModifierOption[];
}

export type AllergenId =
  | 'gluten'
  | 'dairy'
  | 'eggs'
  | 'nuts'
  | 'peanuts'
  | 'fish'
  | 'shellfish'
  | 'soy'
  | 'sesame'
  | 'mustard'
  | 'celery'
  | 'sulphites';

export type BadgeId = 'new' | 'popular' | 'chef' | 'spicy' | 'vegetarian' | 'vegan' | 'glutenFree';

export interface Item {
  id: string;
  categoryId: string;
  name: L;
  description: L;
  price: number;
  /** Full photo (data URL or https URL). */
  image?: string;
  /** Small copy of the photo for the cards. */
  thumb?: string;
  icon?: string;
  allergens: AllergenId[];
  badges: BadgeId[];
  calories?: number;
  modifierGroupIds: string[];
  featured?: boolean;
  soldOut?: boolean;
  hidden?: boolean;
}

export interface DayHours {
  closed: boolean;
  open: string; // "08:00"
  close: string; // "23:30" ("02:00" = after midnight)
}

export type OrderMode = 'order' | 'browse';

export interface Settings {
  name: L;
  tagline: L;
  /** The line written on the welcome screen when a guest opens the menu. Empty = show the name alone. */
  greeting: L;
  address: L;
  logo?: string;
  cover?: string;
  brandColor: string;
  pageColor: string;
  currency: L;
  decimals: 0 | 2;
  /** % added on top of the order, 0 = none. */
  serviceFeePct: number;
  vatPct: number;
  pricesIncludeVat: boolean;
  /** Index 0 = Sunday. */
  hours: DayHours[];
  phone: string;
  whatsapp: string;
  instagram: string;
  facebook: string;
  tiktok: string;
  snapchat: string;
  website: string;
  mapsUrl: string;
  reviewUrl: string;
  goodToKnow: L;
  defaultLang: Lang;
  orderMode: OrderMode;
  /** Table shown on this device when the link has no ?table=. Empty = ask in the order. */
  table: string;
  showWelcome: boolean;
  /** Minutes without a touch before the iPad clears the order and returns to the welcome screen. 0 = never. */
  idleMinutes: number;
  /**
   * The guests' assistant answers from the menu inside the page, for everyone. On: where the
   * guest is signed in to Claude (the café's own iPad, say), Claude answers instead.
   */
  claudeAssistant?: boolean;
  /** Public link of the menu (the one in the QR codes). Empty = this page's own address. */
  publicUrl: string;
  /** Old builds kept the PIN in the menu. It now lives on each device only. */
  adminPin?: string;
}

export interface MenuData {
  schema: 1;
  /** ms timestamp of the last change, used to pick the newest copy. */
  updatedAt: number;
  settings: Settings;
  menus: MenuType[];
  categories: Category[];
  items: Item[];
  modifierGroups: ModifierGroup[];
}

export interface CartLine {
  key: string;
  itemId: string;
  qty: number;
  /** groupId -> chosen option ids */
  choices: Record<string, string[]>;
  note: string;
}
