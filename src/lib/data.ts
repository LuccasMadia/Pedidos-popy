// Single source of truth for flavors and mock order data.
// Colors here are fictitious placeholders until real product photos exist —
// swap `color` for a photo-driven token once flavor images are shot.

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
    color: "#C31F27",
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
    color: "#D9662E",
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
    color: "#6FA33D",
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

export const initialOrders: Order[] = [
  {
    id: "P-101",
    customer: "Marina Alves",
    items: [{ flavorId: "laranja", sizeId: "500", qty: 2 }],
    total: orderTotal([{ flavorId: "laranja", sizeId: "500", qty: 2 }]),
    status: "preparo",
    createdAt: "09:12",
  },
  {
    id: "P-102",
    customer: "Diego Ferreira",
    items: [
      { flavorId: "acerola", sizeId: "300", qty: 1 },
      { flavorId: "abacaxi-hortela", sizeId: "1000", qty: 1 },
    ],
    total: orderTotal([
      { flavorId: "acerola", sizeId: "300", qty: 1 },
      { flavorId: "abacaxi-hortela", sizeId: "1000", qty: 1 },
    ]),
    status: "novo",
    createdAt: "09:24",
  },
  {
    id: "P-103",
    customer: "Bia Nogueira",
    items: [{ flavorId: "laranja-acerola", sizeId: "300", qty: 3 }],
    total: orderTotal([{ flavorId: "laranja-acerola", sizeId: "300", qty: 3 }]),
    status: "pronto",
    createdAt: "08:55",
  },
];
