// Postgres SQLSTATE codes surfaced through Drizzle (DrizzleQueryError → cause: PostgresError).
function sqlState(error: unknown): string | undefined {
    const cause = (error as { cause?: { errno?: string } })?.cause;
    return cause?.errno ?? (error as { errno?: string })?.errno;
}

export const isUniqueViolation = (error: unknown) => sqlState(error) === '23505';
export const isCheckViolation = (error: unknown) => sqlState(error) === '23514';
