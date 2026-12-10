export const INVOICE_CURRENCY_OPTIONS = [
  { value: 'INR', label: 'Rs (INR)' },
  { value: 'USD', label: 'USD ($)' },
  { value: 'EUR', label: 'Euro (EUR €)' },
] as const;

export const getInvoiceCurrencySymbol = (currency?: string): string => {
  switch (currency?.trim().toUpperCase()) {
    case 'USD':
      return '$';
    case 'EUR':
      return '€';
    default:
      return '₹';
  }
};
