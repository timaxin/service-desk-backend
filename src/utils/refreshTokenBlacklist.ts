type BlacklistedEntry = {
  expMs: number;
};

const entries = new Map<string, BlacklistedEntry>();

const cleanup = () => {
  const now = Date.now();
  for (const [jti, entry] of entries) {
    if (entry.expMs <= now) {
      entries.delete(jti);
    }
  }
};

export const blacklistRefreshJti = (jti: string, expSeconds: number): void => {
  cleanup();
  entries.set(jti, { expMs: expSeconds * 1000 });
};

export const isRefreshJtiBlacklisted = (jti: string): boolean => {
  cleanup();
  return entries.has(jti);
};
