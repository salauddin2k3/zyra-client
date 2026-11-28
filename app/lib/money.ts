export function roundHalfUp(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function calculateFinalPrice(regularPrice: number, discountPercent: number): number {
  if (discountPercent <= 0 || discountPercent >= 100) {
    return roundHalfUp(regularPrice);
  }
  return roundHalfUp(regularPrice * (1 - discountPercent / 100));
}

export function calculateDisplayMRP(sellingPrice: number, discountPercent: number): number {
  if (!Number.isFinite(sellingPrice) || sellingPrice <= 0) return 0;
  if (!Number.isFinite(discountPercent) || discountPercent <= 0 || discountPercent >= 100) {
    return roundHalfUp(sellingPrice);
  }
  return roundHalfUp(sellingPrice / (1 - discountPercent / 100));
}

export function formatTaka(amount: number | string): string {
  const formatted = (Number(amount) || 0).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `\u09F3${formatted}`;
}