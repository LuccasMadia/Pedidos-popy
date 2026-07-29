import type { FlavorId, SizeId } from "@/lib/data";

export type CartKey = `${FlavorId}__${SizeId}`;
export type Cart = Partial<Record<CartKey, number>>;

export function cartKey(flavorId: FlavorId, sizeId: SizeId): CartKey {
  return `${flavorId}__${sizeId}`;
}

export function parseCartKey(key: CartKey): { flavorId: FlavorId; sizeId: SizeId } {
  const [flavorId, sizeId] = key.split("__") as [FlavorId, SizeId];
  return { flavorId, sizeId };
}

export function cartEntries(cart: Cart): { flavorId: FlavorId; sizeId: SizeId; qty: number }[] {
  return (Object.entries(cart) as [CartKey, number][])
    .filter(([, qty]) => qty > 0)
    .map(([key, qty]) => ({ ...parseCartKey(key), qty }));
}

export function flavorQtyInCart(cart: Cart, flavorId: FlavorId): number {
  return cartEntries(cart).reduce((sum, entry) => (entry.flavorId === flavorId ? sum + entry.qty : sum), 0);
}
