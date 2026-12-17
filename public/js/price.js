// What a price means for a household. Shared by the server and the browser.

/** Energy tax in öre per kWh before VAT, by calendar year. Source: Skatteverket; 2027 from SFS 2026:1859. */
export const TAX = { 2022: 36, 2023: 39.2, 2024: 42.8, 2025: 43.9, 2026: 36, 2027: 36.2 };
/** Homes in northern municipalities pay this much less (lagen 1994:1776, 11 kap. 9 §). */
export const NORTH = 9.6;
/** The city each price area is named after, when it is in one of those municipalities. */
export const NORTH_ZONES = new Set(['SE1']);

/** Fixed limits in öre per kWh, so that the map means the same thing from one day to the next. */
export const PRICE_LIMITS = [50, 100, 200, 300];
export const PRICE_COLORS = ['#1f3637', '#36423a', '#4f4e35', '#69592f', '#836a2b'];
export const priceColor = (ore) => (ore == null ? '#18303a' : PRICE_COLORS[PRICE_LIMITS.filter((l) => ore >= l).length]);

const year = (t) => new Intl.DateTimeFormat('en', { timeZone: 'Europe/Stockholm', year: 'numeric' }).format(t);

/** Spot price with energy tax and 25% VAT. VAT is charged on the tax too. */
export function withTax(ore, t, north) {
  const tax = TAX[year(t)] ?? Object.values(TAX).at(-1);
  return (ore + tax - (north ? NORTH : 0)) * 1.25;
}

/**
 * How a spot price compares with the average of the last 30 days, from -2 (far below) to 2 (far
 * above). Small differences count as usual, since a percentage means little when power is nearly free.
 */
export function against(ore, average) {
  const gap = ore - average;
  if (Math.abs(gap) < 10 || Math.abs(gap) < Math.abs(average) * 0.15) return 0;
  return Math.sign(gap) * (Math.abs(gap) >= Math.abs(average) * 0.5 ? 2 : 1);
}
