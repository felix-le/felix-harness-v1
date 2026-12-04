import argon2 from 'argon2';

/** argon2id, core default params (D11). */
export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password);
}

export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}

/** Email uniqueness is case-insensitive (C1 attack case): store and look up lowercased. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}
