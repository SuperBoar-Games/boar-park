# Boar Park

[![CI](https://github.com/SuperBoar-Games/boar-park/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/SuperBoar-Games/boar-park/actions/workflows/ci.yml)
[![Deploy](https://github.com/SuperBoar-Games/boar-park/actions/workflows/deploy.yml/badge.svg?branch=main)](https://github.com/SuperBoar-Games/boar-park/actions/workflows/deploy.yml)

The SuperBoar Games site and its admin: users, roles and game content (Talkies heroes, movies,
cards, tags and card files).

TanStack Start on Bun, React 19, Drizzle on PostgreSQL, Zod, cookie sessions, plain CSS, Biome.

## Run locally

Needs Bun and PostgreSQL.

```bash
bun install
cp .env.example .env    # fill in PG*; NODE_ENV=development, APP_URL=http://localhost:3000
bun run db:migrate
bun run user create <username> <email> --role admin
bun run dev             # http://localhost:3000
```

## Docs

- [Database](docs/DATABASE.md): schema, migrations, users, backups
- [Deployment](docs/DEPLOYMENT_GUIDE.md): server setup, deploys, troubleshooting
