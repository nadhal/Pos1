import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const formatCurrency = (amount: number) => {
  const formatted = new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 0,
  }).format(amount);
  return `Rp. ${formatted}`;
};
