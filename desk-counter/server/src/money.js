// Money helpers, shared by "today" and the longer periods.

// Shopify sends money as decimal strings ("16.2", "1240.50"). Adding them as
// JavaScript numbers drifts (0.1 + 0.2 = 0.30000000000000004), so we add whole
// thousandths instead. Three decimals covers every currency Shopify supports.
export function toMilli(amount) {
  const negative = amount.startsWith('-');
  const [whole, frac = ''] = amount.replace('-', '').split('.');
  const milli = Number(whole) * 1000 + Number(frac.padEnd(3, '0').slice(0, 3));
  return negative ? -milli : milli;
}

// Let the server do currency formatting: Intl knows that JPY has no decimals
// and where every currency puts its symbol. Doing this in C on the board would
// be a lot of code for no benefit.
export function formatMoney(milli, currency, locale = 'en-US') {
  const formatter = new Intl.NumberFormat(locale, { style: 'currency', currency });
  const digits = formatter.resolvedOptions().maximumFractionDigits;
  const value = milli / 1000;
  return { amount: value.toFixed(digits), display: formatter.format(value) };
}
