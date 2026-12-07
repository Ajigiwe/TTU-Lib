# Cloud & Remote Storage Concept & Architecture (LibraryMan)

## Executive Overview

LibraryMan is designed with an **Offline-First, Dual-Layer Storage Architecture**. 

- **Primary Storage**: Local browser `localStorage` (synchronous, client-side, zero latency, offline capability).
- **Secondary Remote/Cloud Storage**: **Supabase (PostgreSQL + Object Storage)** for optional cloud backups, multi-device state synchronization, and disaster recovery.

This document details the architectural concepts, implementation patterns, data sync mechanisms, scheduled backups, and alternative technologies evaluated for remote/cloud storage.

---

## Architecture & Implementation

### 1. Database Schema & State Abstraction (`sync_state`)

Rather than mapping each domain model directly to separate relational database tables in Supabase, LibraryMan utilizes a **Generic Key-Value Delta Table** pattern (`sync_state`).

#### Supabase Table Structure (`sync_state`):
```sql
CREATE TABLE sync_state (
  id TEXT PRIMARY KEY,          -- Format: "{table_name}:{record_id}" (e.g. "books:b123")
  table_name TEXT NOT NULL,     -- Target domain collection (e.g. "books", "members")
  record_id TEXT NOT NULL,      -- Entity unique identifier
  data JSONB NOT NULL,          -- Complete entity JSON payload
  last_modified BIGINT NOT NULL, -- Timestamp in milliseconds (Unix Epoch)
  deleted BOOLEAN DEFAULT FALSE,-- Soft-deletion indicator
  device_id TEXT NOT NULL       -- Originating device UUID (e.g. "uuid_web" or "uuid_tauri")
);
```

#### Synchronized Stores:
- `books`, `members`, `authors`, `transactions`, `visitors`, `active_visits`
- **Juvenile Sub-namespace**: `juvenile_books`, `juvenile_members`, `juvenile_schools`, `juvenile_visitors_counts`, `juvenile_activities`, `juvenile_donations`, `juvenile_transactions`

---

### 2. Two-Way Delta Synchronization (`lib/sync.ts`)

The synchronization engine operates in two distinct phases using a **Delta-based Last-Write-Wins (LWW)** strategy:

#### A. Outbound Push Phase (Local -> Cloud)
1. **Delta Identification**: Queries local database records filtered by `last_modified > lastSyncTimestamp`.
2. **Payload Packaging**: Constructs delta objects attaching `device_id` and `id` (`${table}:${record_id}`).
3. **Upsert**: Performs batch `upsert` to Supabase `sync_state` table with `onConflict: 'id'`.

#### B. Inbound Pull Phase (Cloud -> Local)
1. **Delta Fetching**: Queries `sync_state` where `last_modified > lastSyncTimestamp` AND `device_id != currentDeviceId`.
2. **Conflict Resolution**:
   - Compares incoming record timestamp with local record timestamp.
   - Accepts incoming payload if no local conflict exists OR `incoming.last_modified > local.last_modified`.
3. **Persistence & Event Notification**: Writes changes back to local storage and dispatches custom UI reactivity events (`db-${table}-updated`).

---

### 3. Automated & Manual Cloud Backups (`lib/cloud-backup-scheduler.ts`)

In addition to granular record synchronization, LibraryMan supports full database snapshot backups stored as JSON blobs in **Supabase Storage buckets** (`library-backups`).

#### Key Backup Capabilities:
- **Interval Options**: Hourly, Daily, Weekly, Custom Time (`HH:MM`).
- **Storage Target**: Supabase Storage Bucket `library-backups`.
- **Payload**: Comprehensive JSON bundle containing system metadata, device info, backup timestamp, and raw dumps of all local database stores.
- **Client Scheduling**: Client-side background check using `isBackupDue()` and `calculateNextBackup()`.

---

### 4. Supabase Client Integration (`lib/supabase-config.ts`)

- **Initialization**: Dynamic browser-only initialization (`@supabase/supabase-js`).
- **Validation**: Connection health testing via `testSupabaseConnection()`, validating bucket access and authorization before proceeding with sync/backup operations.

---

## Architectural Comparison & Alternatives

| Feature / Criteria | Selected Choice: **Supabase (PostgreSQL + RLS + Storage)** | Alternative 1: **Firebase / Firestore** | Alternative 2: **Self-Hosted CouchDB / PouchDB** | Alternative 3: **Direct S3 / Cloudflare R2 Backups** |
| :--- | :--- | :--- | :--- | :--- |
| **Data Format** | Relational + JSONB | Document / NoSQL | JSON Document Tree | Unstructured JSON Objects |
| **Offline Sync Support** | Custom LWW + `sync_state` table | Built-in offline SDK persistence | Built-in CouchDB replication protocol | Manual upload/download only |
| **Vendor Lock-in** | Low (Open-source PostgreSQL core) | High (Proprietary Google platform) | Very Low (Open-source standard) | None (Standard S3 API) |
| **Setup Complexity** | Low / Medium | Low | Medium / High (Server management required) | Low |
| **Cost Model** | Generous free tier + predictable usage | Usage-based per document read/write | Hosting infrastructure costs | Pennies per GB |
| **Security & Access** | Row Level Security (RLS) & API Keys | Firestore Security Rules | CouchDB ACLs | IAM Roles / Pre-signed URLs |

---

## Why Supabase Was Chosen

1. **Flexibility**: Dual support for structured tabular querying (`sync_state`) and unstructured file blob storage (`library-backups`).
2. **Open Source & Portable**: Can be self-hosted or run on Supabase cloud infrastructure without modifying application code.
3. **Ease of Integration**: Works natively with Next.js and Tauri applications via standard REST/Websockets without heavy client runtimes.
4. **Row Level Security (RLS)**: Enforces access control at the database level when scaling to multi-tenant or role-based user management.
