import { z } from 'zod';

// Same rules as the old API, so existing accounts stay valid.
export const Username = z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9_]{3,32}$/, 'Use 3–32 letters, numbers or underscores.');
export const Email = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address.').max(255));
export const Password = z.string().min(8, 'Use at least 8 characters.').max(1024);
export const Id = z.number().int().positive();
export const RoleName = z
    .string()
    .trim()
    .regex(/^[a-z_]{2,50}$/, 'Use 2–50 lowercase letters or underscores.');

export const CARD_TYPES = ['HERO', 'VILLAIN', 'SR1', 'SR2', 'WC'] as const;
export type CardType = (typeof CARD_TYPES)[number];
