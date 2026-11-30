// Normalize catalog and model copy for presentation without changing the source record.
export function displayText(value) {
  return typeof value === 'string' ? value.replace(/[^\S\r\n]*[\u00b7\u318d][^\S\r\n]*/gu, ', ') : value;
}
