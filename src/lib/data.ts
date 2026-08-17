// Single source of truth for flavors and mock order data.
// Colors for flavors shared with the landing page (acerola, laranja-acerola,
// abacaxi-hortela) match ../ladingpage/src/lib/content.ts exactly. "laranja"
// has no landing equivalent and keeps its own orange-family placeholder.

export type FlavorId = "laranja" | "acerola" | "laranja-acerola" | "abacaxi-hortela";

export type SizeId = "300" | "500" | "1000";

export interface FlavorSize {
  id: SizeId;
  label: string;
  price: number;
}

export interface Flavor {
  id: FlavorId;
  name: string;
  description: string;
  color: string;
  sizes: FlavorSize[];
}

export const flavors: Flavor[] = [
  {
    id: "laranja",
    name: "Laranja",
    description: "Suco de laranja 100% natural",
    color: "#F2900C",
    sizes: [
      { id: "300", label: "300ml", price: 9.9 },
      { id: "500", label: "500ml", price: 13.9 },
      { id: "1000", label: "1L", price: 19.9 },
    ],
  },
  {
    id: "acerola",
    name: "Acerola",
    description: "Suco de acerola 100% natural",
    color: "#D81E2C",
    sizes: [
      { id: "300", label: "300ml", price: 9.9 },
      { id: "500", label: "500ml", price: 13.9 },
      { id: "1000", label: "1L", price: 19.9 },
    ],
  },
  {
    id: "laranja-acerola",
    name: "Laranja com Acerola",
    description: "Mistura equilibrada de laranja e acerola",
    color: "#F2711C",
    sizes: [
      { id: "300", label: "300ml", price: 10.9 },
      { id: "500", label: "500ml", price: 14.9 },
      { id: "1000", label: "1L", price: 20.9 },
    ],
  },
  {
    id: "abacaxi-hortela",
    name: "Abacaxi com Hortelã",
    description: "Abacaxi refrescante com toque de hortelã",
    color: "#8BC53F",
    sizes: [
      { id: "300", label: "300ml", price: 11.9 },
      { id: "500", label: "500ml", price: 15.9 },
      { id: "1000", label: "1L", price: 22.9 },
    ],
  },
];

export const flavorById = Object.fromEntries(flavors.map((f) => [f.id, f])) as Record<FlavorId, Flavor>;

export function sizeById(flavorId: FlavorId, sizeId: SizeId): FlavorSize {
  const size = flavorById[flavorId].sizes.find((s) => s.id === sizeId);
  if (!size) throw new Error(`Unknown size ${sizeId} for flavor ${flavorId}`);
  return size;
}

export type OrderStatus = "novo" | "preparo" | "pronto" | "entregue";

export type OrderSource = "site" | "manual";

export interface DeliveryAddress {
  zipCode: string;
  street: string;
  number: string;
  neighborhood: string;
  city: string;
  state: string;
}

export interface OrderItem {
  flavorId: FlavorId;
  sizeId: SizeId;
  qty: number;
}

export interface Order {
  id: string;
  customer: string;
  items: OrderItem[];
  total: number;
  status: OrderStatus;
  createdAt: string;
  source: OrderSource;
  deliveryAddress: DeliveryAddress;
}

export const statusFlow: OrderStatus[] = ["novo", "preparo", "pronto", "entregue"];

export const statusMeta: Record<OrderStatus, { label: string; color: string }> = {
  novo: { label: "Novo", color: "var(--status-novo)" },
  preparo: { label: "Em preparo", color: "var(--status-preparo)" },
  pronto: { label: "Pronto", color: "var(--status-pronto)" },
  entregue: { label: "Entregue", color: "var(--status-entregue)" },
};

export function orderTotal(items: OrderItem[]): number {
  return items.reduce((sum, item) => sum + sizeById(item.flavorId, item.sizeId).price * item.qty, 0);
}
