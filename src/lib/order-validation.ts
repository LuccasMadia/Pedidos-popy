import { flavorById, type DeliveryAddress, type FlavorId, type SizeId } from "@/lib/data";

export interface OrderItemInput {
  flavorId: FlavorId;
  sizeId: SizeId;
  qty: number;
}

export function isValidOrderItem(item: unknown): item is OrderItemInput {
  if (typeof item !== "object" || item === null) return false;
  const { flavorId, sizeId, qty } = item as Record<string, unknown>;
  if (typeof flavorId !== "string" || !flavorById[flavorId as FlavorId]) return false;
  if (typeof sizeId !== "string" || !flavorById[flavorId as FlavorId].sizes.some((size) => size.id === sizeId)) {
    return false;
  }
  return typeof qty === "number" && qty > 0 && Number.isInteger(qty);
}

export function isValidDeliveryAddress(delivery: unknown): delivery is DeliveryAddress {
  if (typeof delivery !== "object" || delivery === null) return false;
  const { zipCode, street, number, neighborhood, city, state } = delivery as Record<string, unknown>;
  return [zipCode, street, number, neighborhood, city, state].every(
    (value) => typeof value === "string" && value.trim() !== "",
  );
}

export function trimDeliveryAddress(delivery: DeliveryAddress): DeliveryAddress {
  return {
    zipCode: delivery.zipCode.trim(),
    street: delivery.street.trim(),
    number: delivery.number.trim(),
    neighborhood: delivery.neighborhood.trim(),
    city: delivery.city.trim(),
    state: delivery.state.trim(),
  };
}
