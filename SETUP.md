# NexusLib Project Setup & Migration Guide

This document provides step-by-step instructions for backing up / zipping the project and setting it up on a new PC or fresh environment.

---

## 1. Preparing the Project for Transfer / Zipping

Before zipping or backing up the project, you should remove large build artifacts, dependency directories, and caches to reduce the zip file size from gigabytes down to ~10-15 MB.

### Folders Safe to Delete Before Zipping

| Folder | Description |
| :--- | :--- |
| `node_modules/` | Installed JavaScript/npm packages |
| `.next/` | Next.js build cache and compiled pages |
| `out/` | Next.js static build export |
| `dist/` | Electron build output directory |
| `release/` | Binary release directory |
| `src-tauri/target/` | Rust compilation target directory (largest) |

### Cleanup Command (PowerShell)

Run this inside the project root (`NexusLib-main`):

```powershell
Remove-Item -Recurse -Force -ErrorAction SilentlyContinue node_modules, .next, out, dist, release, src-tauri\target
```

---

## 2. Setting Up on a New PC

Follow these steps after unzipping or cloning the project on a new PC.

### Prerequisites

Ensure the new computer has the following tools installed:
1. **Node.js** (v18 or v20+)
2. **Rust & Cargo** (Required for Tauri backend compilation)
3. **C++ Build Tools** (Visual Studio C++ Build Tools on Windows)

---

### Installation & Execution Steps

#### Step 1: Install Node.js Dependencies
Open your terminal in the project directory (`NexusLib-main`) and run:
```bash
npm install
```
*This recreates the `node_modules/` directory.*

#### Step 2: Configure Environment Variables (If Applicable)
If your application uses custom environment variables (e.g. Supabase credentials), create a `.env` or `.env.local` file in the project root:
```env
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
```

#### Step 3: Start Development Mode
To launch the application in Tauri desktop development mode:
```bash
npm run tauri:dev
```
*Note: The initial launch will automatically compile Rust dependencies in `src-tauri/target/` and build Next.js pages in `.next/`.*

For Web-only development mode:
```bash
npm run dev
```

---

## 3. Building for Production

To compile the application into a standalone Windows installer (`.exe`):

```bash
npm run tauri:build
```

The resulting installer will be located at:
`src-tauri/target/release/bundle/nsis/`
