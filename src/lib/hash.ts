export function normalizeVpa(raw: string): string {
  return raw.trim().toLowerCase();
}

export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

export async function hashVpa(raw: string): Promise<string> {
  return sha256Hex(normalizeVpa(raw));
}

export function vpaTokenFromHash(hash: string): string {
  return `VPA-${hash.slice(0, 4).toUpperCase()}-${hash.slice(4, 8).toUpperCase()}`;
}

export function isValidVpa(raw: string): boolean {
  const value = raw.trim();
  if (value.length < 4 || value.length > 100) return false;
  return /^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+$/.test(value);
}
