const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

// Share codes are short, case-insensitive aliases for the UUID used in URLs.
export function matchShareCode(matchId: string) {
  const compact = matchId.replaceAll("-", "").toUpperCase();
  if (/^[0-9A-F]{32}$/.test(compact)) {
    let value = BigInt(`0x${compact}`);
    let code = "";
    while (value > 0n) {
      code = ALPHABET[Number(value % BigInt(ALPHABET.length))] + code;
      value /= BigInt(ALPHABET.length);
    }
    return code.padStart(25, ALPHABET[0]);
  }
  return compact;
}

export function matchIdFromCode(code: string) {
  const normalized = code.trim().replace(/[-\s]/g, "").toUpperCase();
  if (/^[0-9A-F]{32}$/.test(normalized))
    return `${normalized.slice(0, 8)}-${normalized.slice(8, 12)}-${normalized.slice(12, 16)}-${normalized.slice(16, 20)}-${normalized.slice(20)}`.toLowerCase();
  if (!normalized || [...normalized].some((char) => !ALPHABET.includes(char)))
    return null;
  let value = 0n;
  for (const char of normalized)
    value = value * BigInt(ALPHABET.length) + BigInt(ALPHABET.indexOf(char));
  const hex = value.toString(16).padStart(32, "0");
  if (hex.length !== 32) return null;
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function matchSummaryText(log: string[]) {
  const entries = log.filter(Boolean);
  if (!entries.length) return "No match actions were recorded.";
  const turns = new Set(entries.map((entry) => entry.match(/^Turn\s+(\d+)/)?.[1]).filter(Boolean));
  const played = entries.filter((entry) => / played /.test(entry)).length;
  const attacks = entries.filter((entry) => / attacked /.test(entry)).length;
  return `${entries.length} actions across ${turns.size || 1} turns, including ${played} cards played and ${attacks} attacks.`;
}
