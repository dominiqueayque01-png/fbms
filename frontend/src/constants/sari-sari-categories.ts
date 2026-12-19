export interface SariSariCategoryOption {
  value: string;
  label: string;
}

export const SARI_SARI_CATEGORIES: SariSariCategoryOption[] = [
  { value: 'Bath & Personal Care', label: 'Bath & Personal Care (Sabon, Shampoo, Toothpaste)' },
  { value: 'Laundry & Cleaning', label: 'Laundry & Cleaning (Detergent, Fabcon, Dishwashing)' },
  { value: 'Biscuits & Snacks', label: 'Biscuits & Snacks (Crackers, Chips, Bread)' },
  { value: 'Candy & Sweets', label: 'Candy & Sweets (Candies, Chocolates)' },
  { value: 'Drinks & Beverages', label: 'Drinks & Beverages (Softdrinks, Coffee, Juice, Milk)' },
  { value: 'Canned Goods & Noodles', label: 'Canned Goods & Noodles (Sardines, Pancit Canton)' },
  {
    value: 'Cooking & Seasonings',
    label: 'Cooking & Seasonings (Oil, Toyo, Suka, Ginisa Mix)',
  },
  { value: 'Rice & Grains', label: 'Rice & Grains' },
  { value: 'Cigarettes & Tobacco', label: 'Cigarettes & Tobacco' },
  { value: 'Household & School Supplies', label: 'Household & School Supplies' },
  { value: 'Other', label: 'Other (Custom Category)' },
];
