// The name a 2D plan shows on a piece of furniture (2026-12-14). 집들이 pieces are titled "<set> - <name>"
// ("화이트 오크 - 사각 러그"); the plans used to show only the first word, so every piece read "화이트".
// The set prefix, a room prefix ("안방 ") and the catalog size ("279 × 117cm") are dropped; a piece too
// narrow for the whole name keeps its last words (Korean puts the noun last: "사각 러그" -> "러그").
export function planName(title, maxChars = Infinity) {
  const name = String(title ?? '')
    .replace(/\s*\d+\s*×\s*\d+\s*cm$/, '')
    .replace(/^[^-–]{1,16}\s[-–]\s(?=\S)/, '')
    .replace(/^(안방|서쪽|가운데|동쪽|작은 방 \d)\s/, '')
    .trim();
  if (name.length <= maxChars) return name;
  const words = name.split(/\s+/);
  for (let k = words.length - 1; k >= 1; k--) {
    const tail = words.slice(-k).join(' ');
    if (tail.length <= maxChars) return tail;
  }
  return words.at(-1);
}
