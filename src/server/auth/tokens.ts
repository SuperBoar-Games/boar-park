import { createHash, randomBytes } from 'node:crypto';
import { and, eq, gt } from 'drizzle-orm';
import { db } from '../db/client';
import { passwordResets } from '../db/schema';

// One-use password links (reset and invite). Only the SHA-256 is stored, so a database read
// can't be turned into a working link.
const TTL_MS = 60 * 60 * 1000;
const hash = (token: string) => createHash('sha256').update(token).digest('hex');

export async function issuePasswordToken(userId: number): Promise<string> {
    const token = randomBytes(32).toString('base64url');
    await db.transaction(async (tx) => {
        await tx.delete(passwordResets).where(eq(passwordResets.userId, userId));
        await tx.insert(passwordResets).values({ userId, token: hash(token), expiresAt: new Date(Date.now() + TTL_MS) });
    });
    return token;
}

// Marks the token used and returns its user, or null when it's unknown, used or expired.
export async function consumePasswordToken(token: string): Promise<number | null> {
    const [row] = await db
        .update(passwordResets)
        .set({ used: true })
        .where(and(eq(passwordResets.token, hash(token)), eq(passwordResets.used, false), gt(passwordResets.expiresAt, new Date())))
        .returning({ userId: passwordResets.userId });
    return row?.userId ?? null;
}
