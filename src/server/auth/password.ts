// OWASP Password Storage Cheat Sheet minimum for argon2id: m=19 MiB, t=2, p=1. Bun.password
// verifies the PHC strings the old `argon2` package wrote, so existing hashes keep working.
const ARGON2 = { algorithm: 'argon2id', memoryCost: 19456, timeCost: 2 } as const;

export function hashPassword(password: string): Promise<string> {
    return Bun.password.hash(password, ARGON2);
}

export async function verifyPassword(password: string, hash: string | null): Promise<boolean> {
    if (!hash) return false;
    try {
        return await Bun.password.verify(password, hash);
    } catch {
        return false;
    }
}

// Verified against when the user doesn't exist, so a wrong username costs the same time as a
// wrong password and response timing doesn't reveal which accounts exist.
let dummyHash: Promise<string> | undefined;
export async function burnVerifyTime(password: string): Promise<void> {
    dummyHash ??= hashPassword('timing-equaliser');
    await verifyPassword(password, await dummyHash);
}
