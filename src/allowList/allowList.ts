const allowlist = new Set<string>();

export function isAllowlisted(key: string): boolean {
  return allowlist.has(key);
}

export function addToAllowlist(key: string): void {
  allowlist.add(key);
}

export function removeFromAllowlist(key: string): void {
  allowlist.delete(key);
}