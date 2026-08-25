export const LOW_STOCK_THRESHOLD = 5;

export function deriveStatus(stock: number): { status_label: string; status_tone: string } {
  if (stock <= 0) return { status_label: "Out of stock", status_tone: "red" };
  if (stock <= LOW_STOCK_THRESHOLD) return { status_label: "Low stock", status_tone: "amber" };
  return { status_label: "In stock", status_tone: "green" };
}
