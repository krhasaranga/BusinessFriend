# BusinessFriend

Daily food production, rider dispatch, offline-first delivery logging, per-outlet billing, and end-of-day cash/stock reconciliation for small-scale food producers.

## Monorepo Structure

- `packages/shared` — Zod validation schemas and pure financial/reconciliation math
- `apps/api` — Fastify + Prisma + PostgreSQL REST API
- `apps/web` — Next.js Producer Admin Dashboard
- `apps/mobile` — Expo React Native Rider App (SQLite offline queue + WhatsApp PDF bill sharing)

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure `apps/api/.env` (see `apps/api/.env.example`), then run migrations and seed data:
   ```bash
   npm --workspace=@businessfriend/api run prisma:migrate
   npm --workspace=@businessfriend/api run prisma:seed
   ```
3. Start services:
   - **API:** `npm --workspace=@businessfriend/api run dev`
   - **Web Dashboard:** `npm --workspace=@businessfriend/web run dev` (`http://localhost:3000`)
   - **Rider Mobile App:** `cd apps/mobile && npx expo start -c` (set `EXPO_PUBLIC_API_URL=http://<YOUR_PC_LAN_IP>:4000` in `apps/mobile/.env` for physical devices)

## Default Seeded Credentials

- **Admin (Web):** Phone `0770000000`, PIN `1234`
- **Riders (Mobile):** `0771111111` (Kasun) or `0772222222` (Nimal), PIN `1111`

## Testing & Verification

```bash
npm test
npm run typecheck
npm --workspace=@businessfriend/web run build
```
