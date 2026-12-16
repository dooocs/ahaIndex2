// One source for the checkout labels and the price checks in the Edge Function.
export const membershipTerms = [
  { years: 1, price: 1.99, days: 365 },
  { years: 2, price: 298, days: 730 },
  { years: 3, price: 398, days: 1095 },
] as const;
