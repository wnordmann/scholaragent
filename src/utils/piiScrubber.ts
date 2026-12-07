const CAID_REGEX = /\bCAID[:\s#-]*\d{6,12}\b/gi;
const SSN_REGEX = /\b\d{3}[-\s]?\d{2}[-\s]?\d{4}\b/g;
const PHONE_REGEX = /\b(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}\b/g;
const CARD_OR_ACCOUNT_REGEX = /\b(?:\d[ -]*?){13,19}\b/g;
const EMAIL_REGEX = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;

export function scrubSensitivePII(text: string): string {
  return text
    .replace(CAID_REGEX, '[REDACTED-CAID]')
    .replace(SSN_REGEX, '[REDACTED-ID]')
    .replace(CARD_OR_ACCOUNT_REGEX, '[REDACTED-NUMBER]')
    .replace(PHONE_REGEX, '[REDACTED-PHONE]')
    .replace(EMAIL_REGEX, '[REDACTED-EMAIL]')
    .trim();
}

export function scrubProfileStrings<T>(value: T): T {
  if (typeof value === 'string') {
    return scrubSensitivePII(value) as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => scrubProfileStrings(item)) as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = scrubProfileStrings(v);
    }
    return out as T;
  }
  return value;
}
