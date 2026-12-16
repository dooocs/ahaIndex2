// One source for the checkout labels and the price checks in the Edge Function.
export const membershipTerms = [
  { years: 1, price: 1.99, days: 365 },
  { years: 2, price: 19.9, days: 730 },
] as const;
