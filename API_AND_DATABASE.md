# API Endpoints & Database Structure

This document describes all REST APIs, Socket.IO real-time events, and MySQL table structures used in the **Real-Time Chat Application (Version 1 – One-on-One Chat)**.

---

## Part 1: REST API Reference

### Response Envelope

All JSON endpoints return a consistent structure:

- **Success:** `{ "success": true, "message": "...", "data": ..., "meta"?: { ... } }`
- **Error:** `{ "success": false, "message": "...", "errorCode": "...", "errors"?: [{ "field": "...", "message": "..." }] }`

All endpoints except `GET /health` and `POST /api/auth/login` require the `Authorization: Bearer <token>` header.

---

### 1. Health Check

| Method | Endpoint | Access | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Public | Verifies the Express service is running and returns current server timestamp. |

---

### 2. Authentication & Profile (`/api/auth`)

Controller: [AuthController.ts](./src/controllers/AuthController.ts)

| Method | Endpoint | Access | Purpose | Request Input |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/login` | Public (rate-limited) | Authenticates user with email & password, updates `last_seen_at`, and issues a JWT access token. | Body: `{ email, password }` |
| `POST` | `/api/auth/logout` | Authenticated | Increments `token_version` to revoke active JWTs and clears cached profile in Redis. | — |
| `GET` | `/api/auth/me` | Authenticated | Returns the authenticated user's profile. Reads from Redis cache (`user:profile:{id}`) first; on miss, loads from MySQL and caches in Redis. | — |
| `PUT` | `/api/auth/edit-profile` | Authenticated | Allows the logged-in user to update `fullName`, `email`, `password`, and/or upload a profile image (`image`), then deletes the cached profile from Redis. | `multipart/form-data`: `fullName?`, `email?`, `password?`, `image?` (`jpg`, `jpeg`, `png`, `gif`, `webp`) |
| `GET` | `/api/auth/profile-image/:id` | Authenticated | Streams a user's uploaded profile image directly from local disk via `ImageService`. | Params: `{ id }` (user ID) |

---

### 3. User Management (`/api/users`)

Controller: [UserController.ts](./src/controllers/UserController.ts)

| Method | Endpoint | Access | Purpose | Request Input |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/users` | `ADMIN` | Creates a new user account with a hashed password and role (`ADMIN`, `MANAGER`, or `USER`). | Body: `{ fullName, email, password, role?, avatarUrl? }` |
| `GET` | `/api/users` | Authenticated | Lists paginated users with optional search/role filters. `ADMIN` can filter `isActive`; other roles see active users only. | Query: `{ page?, limit?, search?, role?, isActive? }` |
| `GET` | `/api/users/:id` | Authenticated | Fetches public profile details for a specific user by ID. | Params: `{ id }` |
| `PUT` | `/api/users/:id` | `ADMIN` | Updates a user's `fullName`, `email`, `role`, `avatarUrl`, or `isActive` and invalidates their Redis profile cache. | Params: `{ id }`, Body: `{ fullName?, email?, role?, avatarUrl?, isActive? }` |
| `PUT` | `/api/users/:id/deactivate` | `ADMIN` | Deactivates a user account (cannot deactivate self), increments `token_version`, invalidates Redis cache, and disconnects active Socket.IO sessions. | Params: `{ id }` |

---

### 4. One-on-One Messaging & Chats (`/api/messages`)

Controller: [MessageController.ts](./src/controllers/MessageController.ts)

| Method | Endpoint | Access | Purpose | Request Input |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/messages/chats` | Authenticated | Lists the logged-in user's active one-on-one chats sorted by `lastMessageAt DESC`, including peer details and last message preview. | Query: `{ page?, limit?, search? }` |
| `POST` | `/api/messages` | Authenticated | Sends a one-on-one message immediately **or** schedules it via RabbitMQ when `isScheduled` is `1`/`true`. Immediate messages are stored in `messages` and broadcast via Socket.IO (`message:new`). Scheduled messages are queued in `chat.messages.delay.exchange` and saved to `messages` + emitted once `scheduleDate` is reached. | Body: `{ conversationId? \| recipientId?, content?, attachmentIds?, isScheduled?, scheduleDate? }` |
| `GET` | `/api/messages` | Authenticated (conversation member) | Retrieves paginated message history for a one-on-one conversation (via `conversationId` or `recipientId`), supporting offset (`page`, `limit`) and cursor (`beforeId`, `afterId`) pagination. | Query: `{ conversationId? \| recipientId?, page?, limit?, beforeId?, afterId? }` |
| `GET` | `/api/messages/:id` | Authenticated (conversation member) | Retrieves a single message by ID along with sender, attachments, and read statuses. | Params: `{ id }` |
| `PUT` | `/api/messages/:id` | Authenticated (original sender) | Edits a message's text content, sets `isEdited = true` and `editedAt`, and broadcasts `message:updated` via Socket.IO. | Params: `{ id }`, Body: `{ content }` |
| `DELETE` | `/api/messages/:id` | Sender or `ADMIN` | Soft-deletes a message (`deletedAt`, `deletedBy`) and broadcasts `message:deleted` via Socket.IO. | Params: `{ id }` |

---

### 5. File Attachments (`/api/attachments`)

Controller: [AttachmentController.ts](./src/controllers/AttachmentController.ts)

| Method | Endpoint | Access | Purpose | Request Input |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/attachments/upload` | Authenticated (rate-limited, conversation member) | Validates and uploads 1..N files (`files[]`) scoped to `conversationId` using `fs`, returning attachment IDs to pass into `POST /api/messages`. | `multipart/form-data`: `conversationId`, `files[]` |
| `GET` | `/api/attachments/:id` | Authenticated (conversation member) | Retrieves attachment metadata (`originalName`, `mimeType`, `fileSize`, etc.) after verifying conversation membership. | Params: `{ id }` |
| `GET` | `/api/attachments/:id/download` | Authenticated (conversation member) | Streams the attachment file to authorized participants with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`. | Params: `{ id }` |
| `DELETE` | `/api/attachments/:id` | Uploader or `ADMIN` | Soft-deletes the attachment metadata row and removes the stored file from disk. | Params: `{ id }` |

---

### 6. Socket.IO Events

Configured in [socket.ts](./src/socket/socket.ts) (requires JWT in `socket.handshake.auth.token` or `Authorization: Bearer <token>` header):

| Event | Direction | Purpose |
| :--- | :--- | :--- |
| `connection` | Server | Joins personal room `user:{userId}` on authenticated connection. |
| `conversation:join` | Client -> Server | Joins room `conversation:{conversationId}`. |
| `conversation:leave` | Client -> Server | Leaves room `conversation:{conversationId}`. |
| `message:new` | Server -> Client | Broadcast to `conversation:{conversationId}` when a message is sent (or delivered by RabbitMQ consumer). |
| `message:updated` | Server -> Client | Broadcast to `conversation:{conversationId}` when a message is edited. |
| `message:deleted` | Server -> Client | Broadcast to `conversation:{conversationId}` when a message is soft-deleted. |

---

## Part 2: Database Table Structure

All tables are defined via TypeORM entities in `src/models/` and created by migrations in `src/database/migrations/` using InnoDB and `utf8mb4_unicode_ci`.

### Entity Relationship Diagram

```mermaid
erDiagram
    ROLES ||--o{ USERS : "role_id"
    USERS ||--o{ CONVERSATIONS : "created_by / direct_user_low_id / direct_user_high_id"
    USERS ||--o{ CONVERSATION_MEMBERS : "user_id"
    CONVERSATIONS ||--o{ CONVERSATION_MEMBERS : "conversation_id"
    CONVERSATIONS ||--o{ MESSAGES : "conversation_id"
    USERS ||--o{ MESSAGES : "sender_id"
    CONVERSATIONS ||--o{ MESSAGE_ATTACHMENTS : "conversation_id"
    MESSAGES ||--o{ MESSAGE_ATTACHMENTS : "message_id"
    USERS ||--o{ MESSAGE_ATTACHMENTS : "uploaded_by"
    MESSAGES ||--o{ MESSAGE_READ_STATUSES : "message_id"
    USERS ||--o{ MESSAGE_READ_STATUSES : "user_id"
```

---

### 1. `roles`

Stores system-wide RBAC roles (`ADMIN`, `MANAGER`, `USER`).

| Column | Type | Nullable | Default / Extra | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `INT` | No | `PK AUTO_INCREMENT` | Primary key |
| `name` | `VARCHAR(50)` | No | `UNIQUE` (`uq_roles_name`) | `'ADMIN'`, `'MANAGER'`, `'USER'` |
| `description` | `VARCHAR(255)` | Yes | `NULL` | Role description |
| `created_at` | `TIMESTAMP` | No | `CURRENT_TIMESTAMP` | Creation timestamp |
| `updated_at` | `TIMESTAMP` | No | `CURRENT_TIMESTAMP ON UPDATE` | Last update timestamp |

---

### 2. `users`

Stores user accounts, credentials, profile image references, and session invalidation state.

| Column | Type | Nullable | Default / Extra | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `INT` | No | `PK AUTO_INCREMENT` | Primary key |
| `role_id` | `INT` | No | `FK -> roles.id` | `ON DELETE RESTRICT`, `ON UPDATE CASCADE` |
| `full_name` | `VARCHAR(120)` | No | — | User's display name |
| `email` | `VARCHAR(191)` | No | `UNIQUE` (`uq_users_email`) | Login email |
| `password_hash` | `VARCHAR(255)` | No | `select: false` | Bcrypt password hash |
| `avatar_url` | `VARCHAR(500)` | Yes | `NULL` | Optional external avatar URL |
| `image_name` | `VARCHAR(255)` | Yes | `NULL` | Original uploaded profile image filename |
| `image_path` | `VARCHAR(500)` | Yes | `NULL` | Relative storage path under `UPLOAD_DIR` |
| `is_active` | `BOOLEAN` | No | `TRUE` | Account active flag |
| `token_version` | `INT UNSIGNED` | No | `0` | Incremented on logout/deactivation to revoke JWTs |
| `last_seen_at` | `TIMESTAMP` | Yes | `NULL` | Last login/activity timestamp |
| `created_at` | `TIMESTAMP` | No | `CURRENT_TIMESTAMP` | Creation timestamp |
| `updated_at` | `TIMESTAMP` | No | `CURRENT_TIMESTAMP ON UPDATE` | Last update timestamp |
| `deleted_at` | `TIMESTAMP` | Yes | `NULL` | Soft-delete timestamp |

**Indexes:** `uq_users_email`, `idx_users_role_id (role_id)`, `idx_users_active_deleted (is_active, deleted_at)`

---

### 3. `conversations`

Stores conversations. In Version 1, all chats are `PRIVATE` one-on-one conversations; the schema retains `GROUP` columns for future Version 2 expansion.

| Column | Type | Nullable | Default / Extra | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `INT` | No | `PK AUTO_INCREMENT` | Primary key |
| `type` | `ENUM('PRIVATE','GROUP')` | No | — | `'PRIVATE'` in V1 |
| `name` | `VARCHAR(150)` | Yes | `NULL` | Reserved for group chats |
| `description` | `TEXT` | Yes | `NULL` | Reserved for group chats |
| `image_url` | `VARCHAR(500)` | Yes | `NULL` | Reserved for group chats |
| `created_by` | `INT` | No | `FK -> users.id` | User who initiated the conversation |
| `direct_user_low_id` | `INT` | Yes | `FK -> users.id` | `min(userA, userB)` for `PRIVATE` chats |
| `direct_user_high_id` | `INT` | Yes | `FK -> users.id` | `max(userA, userB)` for `PRIVATE` chats |
| `last_message_at` | `TIMESTAMP` | Yes | `NULL` | Updated on each new message for inbox sorting |
| `created_at` | `TIMESTAMP` | No | `CURRENT_TIMESTAMP` | Creation timestamp |
| `updated_at` | `TIMESTAMP` | No | `CURRENT_TIMESTAMP ON UPDATE` | Last update timestamp |
| `deleted_at` | `TIMESTAMP` | Yes | `NULL` | Soft-delete timestamp |

**Indexes & Constraints:** `uq_conversations_private_pair (direct_user_low_id, direct_user_high_id)` (prevents duplicate 1-on-1 chats), `idx_conversations_type_last_msg (type, last_message_at)`, `idx_conversations_created_by (created_by)`

---

### 4. `conversation_members`

Tracks participants inside each conversation.

| Column | Type | Nullable | Default / Extra | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `INT` | No | `PK AUTO_INCREMENT` | Primary key |
| `conversation_id` | `INT` | No | `FK -> conversations.id` | `ON DELETE CASCADE` |
| `user_id` | `INT` | No | `FK -> users.id` | `ON DELETE RESTRICT` |
| `member_role` | `ENUM('OWNER','ADMIN','MEMBER')` | No | `'MEMBER'` | Participant role |
| `status` | `ENUM('ACTIVE','REMOVED','LEFT')` | No | `'ACTIVE'` | Membership state |
| `added_by` | `INT` | Yes | `FK -> users.id` | `ON DELETE SET NULL` |
| `removed_by` | `INT` | Yes | `FK -> users.id` | `ON DELETE SET NULL` |
| `joined_at` | `TIMESTAMP` | No | `CURRENT_TIMESTAMP` | Join timestamp |
| `left_at` | `TIMESTAMP` | Yes | `NULL` | Leave/removal timestamp |
| `last_read_message_id` | `INT` | Yes | `NULL` | Latest read message ID |
| `created_at` | `TIMESTAMP` | No | `CURRENT_TIMESTAMP` | Creation timestamp |
| `updated_at` | `TIMESTAMP` | No | `CURRENT_TIMESTAMP ON UPDATE` | Last update timestamp |

**Indexes & Constraints:** `uq_conversation_members_pair (conversation_id, user_id)`, `idx_conversation_members_user_status (user_id, status, conversation_id)`

---

### 5. `messages`

Stores text, attachment, mixed, and system messages belonging to a conversation.

| Column | Type | Nullable | Default / Extra | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `INT` | No | `PK AUTO_INCREMENT` | Primary key |
| `conversation_id` | `INT` | No | `FK -> conversations.id` | `ON DELETE CASCADE` |
| `sender_id` | `INT` | No | `FK -> users.id` | `ON DELETE RESTRICT` |
| `content` | `TEXT` | Yes | `NULL` | Nullable for attachment-only messages |
| `message_type` | `ENUM('TEXT','ATTACHMENT','MIXED','SYSTEM')` | No | `'TEXT'` | Determined automatically on send |
| `is_edited` | `BOOLEAN` | No | `FALSE` | Edit flag |
| `edited_at` | `TIMESTAMP` | Yes | `NULL` | Last edit timestamp |
| `deleted_by` | `INT` | Yes | `FK -> users.id` | `ON DELETE SET NULL` |
| `deleted_at` | `TIMESTAMP` | Yes | `NULL` | Soft-delete timestamp |
| `created_at` | `TIMESTAMP` | No | `CURRENT_TIMESTAMP` | Sent timestamp |
| `updated_at` | `TIMESTAMP` | No | `CURRENT_TIMESTAMP ON UPDATE` | Last update timestamp |

**Indexes:** `idx_messages_conv_created (conversation_id, created_at, id)`, `idx_messages_sender_id (sender_id)`

---

### 6. `message_attachments`

Stores attachment metadata and relative disk paths (binary files are stored on disk via `fs`).

| Column | Type | Nullable | Default / Extra | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `INT` | No | `PK AUTO_INCREMENT` | Primary key |
| `conversation_id` | `INT` | No | `FK -> conversations.id` | `ON DELETE CASCADE` |
| `message_id` | `INT` | Yes | `FK -> messages.id` | `NULL` until linked on `POST /api/messages` (`ON DELETE CASCADE`) |
| `uploaded_by` | `INT` | No | `FK -> users.id` | `ON DELETE RESTRICT` |
| `original_name` | `VARCHAR(255)` | No | — | Sanitized original filename |
| `stored_name` | `VARCHAR(255)` | No | — | UUID-generated filename on disk |
| `storage_provider` | `ENUM('LOCAL','S3')` | No | `'LOCAL'` | Storage backend identifier |
| `storage_key` | `VARCHAR(500)` | No | — | Relative storage path under `UPLOAD_DIR` |
| `mime_type` | `VARCHAR(150)` | No | — | Validated MIME type |
| `file_extension` | `VARCHAR(20)` | No | — | Validated file extension |
| `file_size` | `BIGINT UNSIGNED` | No | — | File size in bytes |
| `created_at` | `TIMESTAMP` | No | `CURRENT_TIMESTAMP` | Upload timestamp |
| `updated_at` | `TIMESTAMP` | No | `CURRENT_TIMESTAMP ON UPDATE` | Last update timestamp |
| `deleted_at` | `TIMESTAMP` | Yes | `NULL` | Soft-delete timestamp |

**Indexes:** `idx_attachments_message_id (message_id)`, `idx_attachments_conv_uploader (conversation_id, uploaded_by)`

---

### 7. `message_read_statuses`

Tracks delivery and read receipts per message and recipient.

| Column | Type | Nullable | Default / Extra | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `INT` | No | `PK AUTO_INCREMENT` | Primary key |
| `message_id` | `INT` | No | `FK -> messages.id` | `ON DELETE CASCADE` |
| `user_id` | `INT` | No | `FK -> users.id` | `ON DELETE RESTRICT` |
| `status` | `ENUM('SENT','DELIVERED','READ')` | No | `'SENT'` | Receipt state |
| `delivered_at` | `TIMESTAMP` | Yes | `NULL` | Delivery timestamp |
| `read_at` | `TIMESTAMP` | Yes | `NULL` | Read timestamp |
| `created_at` | `TIMESTAMP` | No | `CURRENT_TIMESTAMP` | Creation timestamp |
| `updated_at` | `TIMESTAMP` | No | `CURRENT_TIMESTAMP ON UPDATE` | Last update timestamp |

**Indexes & Constraints:** `uq_message_read_status_pair (message_id, user_id)`, `idx_read_status_user_state (user_id, status, message_id)`
