# Real-Time Chat Application (Version 1 – One-on-One Chat)

A layered TypeScript backend for real-time one-on-one chat built with **Express 5**, **`routing-controllers`**, **`typedi`**, **TypeORM + MySQL**, **Socket.IO**, **Redis (`ioredis`)**, and **RabbitMQ (`amqplib`)**.

---

## Tech Stack

- **Runtime & Language:** Node.js, TypeScript
- **HTTP & Routing:** Express.js v5, `routing-controllers` (`@JsonController`), `typedi`, `class-validator`, `class-transformer`
- **Database & Migrations:** MySQL (`mysql2`), TypeORM (`DataSource`, `@Entity`, `MigrationInterface` + `QueryRunner`)
- **Real-Time Communication:** Socket.IO (`user:{id}` and `conversation:{id}` rooms, JWT handshake authentication)
- **Caching:** Redis (`ioredis`) for `/api/auth/me` profile caching and invalidation on `/api/auth/edit-profile` and admin user updates
- **Delayed Message Queue:** RabbitMQ (`amqplib`) with Delay Exchange -> Delay Queue (`x-message-ttl` + DLX) -> Main Exchange -> Main Queue for scheduled messages
- **File Uploads:** Multer (`memoryStorage`) + Node `fs` (`ImageService` & `AttachmentService`) with MIME, extension, and magic-byte validation
- **Security & Logging:** JWT (`jsonwebtoken`), `bcryptjs`, `helmet`, `cors`, `express-rate-limit`, `winston`

---

## Key Features (Version 1)

- **Authentication & RBAC:** JWT login/logout (with `tokenVersion` revocation), `ADMIN`, `MANAGER`, and `USER` roles, and global `AuthMiddleware` (`@Middleware({ type: 'before' })`).
- **Profile Management:** View current profile (`GET /api/auth/me` cached in Redis), update details & upload profile image (`PUT /api/auth/edit-profile`), and stream profile images (`GET /api/auth/profile-image/:id`).
- **One-on-One Chat:** Automatic duplicate-safe private conversation creation (`direct_user_low_id`, `direct_user_high_id`), unified chat inbox (`GET /api/messages/chats`), message history pagination (`page`/`limit` and `beforeId`/`afterId`), editing, and soft deletion.
- **Scheduled / Delayed Messages:** Send messages with `isScheduled: 1` and future `scheduleDate`—held in RabbitMQ and persisted to `messages` + emitted via Socket.IO when the scheduled time arrives.
- **File Attachments:** Multi-file uploads scoped to a conversation, authorized downloads (only conversation participants), and attachment deletion.

---

## Project Structure

```text
chat/
├── .env.example
├── package.json
├── tsconfig.json
├── API_AND_DATABASE.md              # Detailed REST API, Socket.IO, and DB table reference
├── README.md
└── src/
    ├── app.ts                       # Express app + routing-controllers + typedi setup
    ├── server.ts                    # Entry point: DB, Redis, RabbitMQ, HTTP, Socket.IO, shutdown
    ├── config/
    │   ├── database.config.ts       # TypeORM MySQL options
    │   └── env.ts                   # Zod-validated environment configuration
    ├── constants/                   # Roles, chat enums, file allowlists, socket events
    ├── controllers/                 # @JsonController HTTP endpoints
    │   ├── AuthController.ts
    │   ├── UserController.ts
    │   ├── MessageController.ts
    │   └── AttachmentController.ts
    ├── database/
    │   ├── data-source.ts           # AppDataSource, initializeDatabase, withTransaction, closeDatabase
    │   ├── seedAdmin.ts             # Initial ADMIN user seed script
    │   └── migrations/              # TypeORM QueryRunner migrations
    ├── infrastructure/
    │   ├── cache/RedisClient.ts
    │   ├── errors/app-error.ts
    │   ├── logger/logger.ts
    │   ├── queue/
    │   │   ├── RabbitMqConnection.ts
    │   │   ├── publisher/MessagePublisher.ts
    │   │   └── consumer/MessageConsumer.ts
    │   └── security/
    │       ├── JwtProvider.ts
    │       └── PasswordHasher.ts
    ├── middleware/                  # AuthMiddleware, NotFoundMiddleware, ErrorMiddleware, rate limits, Multer options
    ├── models/                      # TypeORM @Entity models
    ├── repositories/                # TypeORM repositories extending BaseRepository
    ├── requests/                    # class-validator DTO request classes
    ├── services/                    # Business logic layer
    ├── socket/socket.ts             # Socket.IO server initialization & room handling
    ├── types/                       # TypeScript request & common types
    └── utils/                       # File security helpers, user mapper
```

---

## Prerequisites

- **Node.js** v20+
- **MySQL** 8.x (or compatible InnoDB MySQL server)
- **Redis** 6.x+ *(optional: if unavailable or `REDIS_ENABLED=false`, `/api/auth/me` falls back cleanly to MySQL)*
- **RabbitMQ** 3.x+ *(optional: required only when sending scheduled/delayed messages with `isScheduled: 1`)*

---

## Setup & Running the Project

### 1. Install Dependencies

```powershell
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` and update your credentials:

```powershell
Copy-Item .env.example .env
```

Important variables in `.env`:
- `PORT`: Server port (default `3000`)
- `API_PREFIX`: Global REST API URL prefix applied to all controllers (default `/api`)
- `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`: MySQL connection details
- `JWT_SECRET`: Secret key (minimum 32 characters)
- `JWT_EXPIRES_IN`: Access token TTL (default `1d`)
- `CORS_ORIGIN`: Allowed frontend origin(s), comma-separated
- `UPLOAD_DIR`, `MAX_FILE_SIZE_MB`, `MAX_FILES_PER_MESSAGE`: Upload directory and limits
- `REDIS_ENABLED`, `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD`, `REDIS_DB`, `REDIS_CACHE_TTL_SECONDS`
- `RABBITMQ_ENABLED`, `RABBITMQ_URL`, `RABBITMQ_DELAY_TTL_MS`

Ensure the MySQL database exists (for example, `CREATE DATABASE chat;`).

### 3. Run Database Migrations

```powershell
npm run migrate:up
```

To check migration status or revert the last migration:

```powershell
npm run migrate:status
npm run migrate:down
```

### 4. Seed Initial Admin User

```powershell
npm run seed:admin
```

*(Optional env overrides: `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, `SEED_ADMIN_NAME`. In non-production environments, defaults to `admin@chat.local` / `Admin@12345`.)*

### 5. Start the Server

Development mode:

```powershell
npm run dev
```

Production build & start:

```powershell
npm run build
npm start
```

Verify health: `GET http://localhost:3000/health`

---

## Available Scripts

| Script | Command | Description |
| :--- | :--- | :--- |
| `npm run dev` | `ts-node src/server.ts` | Start development server |
| `npm run build` | `tsc` | Compile TypeScript to `build/` |
| `npm start` | `node build/server.js` | Run compiled production build |
| `npm run typecheck` | `tsc --noEmit` | Run TypeScript type checks without emitting files |
| `npm run migrate:up` | `typeorm-ts-node-commonjs migration:run -d src/database/data-source.ts` | Apply pending TypeORM migrations |
| `npm run migrate:down` | `typeorm-ts-node-commonjs migration:revert -d src/database/data-source.ts` | Revert the latest migration |
| `npm run migrate:status` | `typeorm-ts-node-commonjs migration:show -d src/database/data-source.ts` | Show applied/pending migrations |
| `npm run seed:admin` | `ts-node src/database/seedAdmin.ts` | Seed the initial `ADMIN` user |

---

## Documentation

For complete REST API endpoint documentation, Socket.IO events, and database table schemas, see [API_AND_DATABASE.md](./API_AND_DATABASE.md).
