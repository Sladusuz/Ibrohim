export type ChannelId =
  | "website"
  | "telegram"
  | "instagram"
  | "facebook"
  | "uzum"
  | "olx"
  | "yandex"
  | "wildberries";

/** api = to‘liq API avtomatlashtirish, assisted = yordamchi joylashtirish, planned = hamkor ruxsati kerak */
export type IntegrationMode = "api" | "assisted" | "planned";

export interface Channel {
  id: ChannelId;
  name: string;
  mode: IntegrationMode;
  connected: boolean;
  /** narx ustamasi, % (masalan marketpleys komissiyasi uchun) */
  markup: number;
  note: string;
  lastSync?: string;
}

export type ListingStatus = "draft" | "ready" | "publishing" | "published" | "manual" | "error";

export interface Listing {
  status: ListingStatus;
  allocated: number;
  updatedAt?: string;
  /** Last publish result or error from the channel. */
  detail?: string;
}

export type Lang = "uz" | "ru" | "en";

export interface Product {
  id: string;
  name: string;
  sku: string;
  barcode: string;
  brand: string;
  category: string;
  price: number; // so‘m
  cost: number; // tannarx, so‘m
  stock: number; // markaziy ombor
  description: string;
  language: Lang;
  images: string[]; // data URL
  attributes: Record<string, string>; // umumiy atributlar (hajm, rang...)
  channelAttributes: Partial<Record<ChannelId, Record<string, string>>>;
  listings: Partial<Record<ChannelId, Listing>>;
  content: Partial<Record<string, string>>; // AI studiyada saqlangan kontent
  createdAt: string;
  updatedAt: string;
}

export type OrderStatus = "new" | "confirmed" | "shipped" | "delivered" | "cancelled";

export interface OrderItem {
  productId: string;
  qty: number;
  price: number;
  /** Product name as sent by the channel, when it does not match the catalog. */
  title?: string;
}

export interface Order {
  id: string;
  number: number;
  date: string;
  channel: ChannelId;
  customer: string;
  phone: string;
  items: OrderItem[];
  status: OrderStatus;
  /** Marketplace order id, when imported from a seller API. */
  externalId?: string;
  address?: string;
  note?: string;
  /** Status changes, oldest first (absent on older orders). */
  history?: { status: OrderStatus; at: string }[];
}

export type Role = "owner" | "admin" | "manager" | "content" | "viewer";

export interface Member {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export interface Activity {
  id: string;
  at: string;
  text: string;
  kind: "info" | "success" | "warning";
}

export interface Settings {
  company: string;
  lowStock: number;
  defaultLang: Lang;
  currency: "UZS";
  erpWebhook: string;
  /** Set once the owner has finished the first-run setup of a real account. */
  onboarded?: boolean;
  businessType?: string;
  city?: string;
  phone?: string;
  /** Channels the business sells on (chosen during setup); shown first. */
  focusChannels?: ChannelId[];
  checklistHidden?: boolean;
}

export interface State {
  version: number;
  products: Product[];
  channels: Channel[];
  orders: Order[];
  members: Member[];
  activity: Activity[];
  settings: Settings;
  currentUserId: string;
}
