// Single source of truth for flavors and mock order data.
// Colors here are fictitious placeholders until real product photos exist —
// swap `color` for a photo-driven token once flavor images are shot.

export type FlavorId = "laranja" | "acerola" | "laranja-acerola" | "abacaxi-hortela";

export interface Flavor {
  id: FlavorId;
  name: string;
  description: string;
  price: number;
  color: string;
}

export const flavors: Flavor[] = [
  {
    id: "laranja",
    name: "Laranja",
    description: "Suco de laranja 100% natural",
    price: 9.9,
    color: "#F2900C",
  },
  {
    id: "acerola",
    name: "Acerola",
    description: "Suco de acerola 100% natural",
    price: 9.9,
    color: "#C31F27",
  },
  {
    id: "laranja-acerola",
    name: "Laranja com Acerola",
    description: "Mistura equilibrada de laranja e acerola",
    price: 10.9,
    color: "#D9662E",
  },
  {
    id: "abacaxi-hortela",
    name: "Abacaxi com Hortelã",
    description: "Abacaxi refrescante com toque de hortelã",
    price: 11.9,
    color: "#6FA33D",
  },
];

export const flavorById = Object.fromEntries(flavors.map((f) => [f.id, f])) as Record<FlavorId, Flavor>;

export type OrderStatus = "novo" | "preparo" | "pronto" | "entregue";

export interface OrderItem {
  flavorId: FlavorId;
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
  return items.reduce((sum, item) => sum + flavorById[item.flavorId].price * item.qty, 0);
}

export const initialOrders: Order[] = [
  {
    id: "P-101",
    customer: "Marina Alves",
    items: [{ flavorId: "laranja", qty: 2 }],
    total: orderTotal([{ flavorId: "laranja", qty: 2 }]),
    status: "preparo",
    createdAt: "09:12",
  },
  {
    id: "P-102",
    customer: "Diego Ferreira",
    items: [
      { flavorId: "acerola", qty: 1 },
      { flavorId: "abacaxi-hortela", qty: 1 },
    ],
    total: orderTotal([
      { flavorId: "acerola", qty: 1 },
      { flavorId: "abacaxi-hortela", qty: 1 },
    ]),
    status: "novo",
    createdAt: "09:24",
  },
  {
    id: "P-103",
    customer: "Bia Nogueira",
    items: [{ flavorId: "laranja-acerola", qty: 3 }],
    total: orderTotal([{ flavorId: "laranja-acerola", qty: 3 }]),
    status: "pronto",
    createdAt: "08:55",
  },
];
