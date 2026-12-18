export function decimalValue(value) {
  if (value === undefined || value === null) return 0;
  if (typeof value === 'object' && typeof value.toString === 'function') value = value.toString();
  const result = Number(value);
  if (!Number.isFinite(result)) throw new TypeError('Invalid decimal amount');
  return result;
}
export function roundMoney(value) {
  return Math.round((decimalValue(value) + Number.EPSILON) * 100) / 100;
}
export function gstBreakup(taxableValue, gstRate, placeOfSupplyState, companyState) {
  const taxable = roundMoney(taxableValue);
  const rate = roundMoney(gstRate);
  if (rate === 0) return { taxableValue: taxable, cgst: 0, sgst: 0, igst: 0, taxTotal: 0 };
  if (placeOfSupplyState && companyState && placeOfSupplyState.trim().toLowerCase() !== companyState.trim().toLowerCase()) {
    return { taxableValue: taxable, cgst: 0, sgst: 0, igst: roundMoney(taxable * rate / 100), taxTotal: roundMoney(taxable * rate / 100) };
  }
  const split = roundMoney(taxable * rate / 200);
  return { taxableValue: taxable, cgst: split, sgst: split, igst: 0, taxTotal: roundMoney(split * 2) };
}
