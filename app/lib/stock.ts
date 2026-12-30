/** Show the low-stock notice when this many pieces or fewer are left. */
export const LOW_STOCK_THRESHOLD = 5;

type VariantInventory = {
  availableForSale: boolean;
  quantityAvailable?: number | null;
};

export function getLowStockCount(
  variant: VariantInventory | null | undefined,
): number | null {
  const count = variant?.quantityAvailable;
  if (!variant?.availableForSale || count == null) return null;
  return count >= 1 && count <= LOW_STOCK_THRESHOLD ? count : null;
}
