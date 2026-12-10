export const purchaseOrderCurrencyOptions = [
  { value: 'INR', label: 'INR (₹) - Indian Rupee' },
  { value: 'USD', label: 'USD ($) - US Dollar' },
  { value: 'EUR', label: 'EUR (€) - Euro' },
];

const currencyDetails: Record<string, { code: string; symbol: string; locale: string }> = {
  INR: { code: 'INR', symbol: '₹', locale: 'en-IN' },
  USD: { code: 'USD', symbol: '$', locale: 'en-US' },
  EUR: { code: 'EUR', symbol: '€', locale: 'en-IE' },
};

export const normalizePurchaseOrderCurrency = (value: unknown): string => {
  const currency = String(value ?? '').trim().toUpperCase();
  if (currency === 'RS' || currency === '₹') return 'INR';
  if (currency === '$') return 'USD';
  if (currency === '€') return 'EUR';
  return currency;
};

export const getPurchaseOrderCurrencyLabel = (value: unknown): string => {
  const currency = normalizePurchaseOrderCurrency(value);
  const details = currencyDetails[currency];
  return details ? `${details.code} (${details.symbol})` : currency;
};

const roundMoney = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100;

export const calculatePurchaseOrderLineTotal = (product: {
  quantity?: unknown;
  rate?: unknown;
  pro_freight?: unknown;
  gst?: unknown;
}): string => {
  const quantity = Number(product.quantity) || 0;
  const rate = Number(product.rate) || 0;
  const freight = roundMoney(Number(product.pro_freight) || 0);
  const gstRate = Number(product.gst) || 0;
  const amount = roundMoney(quantity * rate);
  const taxableAmount = roundMoney(amount + freight);
  const gstAmount = roundMoney(taxableAmount * (gstRate / 100));

  return (taxableAmount + gstAmount).toFixed(2);
};

export const formatPurchaseOrderAmount = (amount: unknown, currencyValue: unknown): string => {
  if (amount === null || amount === undefined || amount === '') return '-';

  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount)) return '-';

  const currency = normalizePurchaseOrderCurrency(currencyValue);
  const details = currencyDetails[currency];
  const formattedAmount = details
    ? new Intl.NumberFormat(details.locale, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(numericAmount)
    : numericAmount.toFixed(2);

  return details
    ? `${details.code} (${details.symbol}) ${formattedAmount}`
    : formattedAmount;
};
