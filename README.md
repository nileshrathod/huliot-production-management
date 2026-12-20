# Huliot Production Management Application

Digital production parameter management web application for **Huliot Pipes And Fittings Pvt. Ltd.** (Savli GIDC, Manjusar, Alindra, Gujarat 391776, India).

## Architecture Overview

- **Frontend:** React 19, Vite 8, TypeScript, Tailwind CSS v4 (static SPA — compatible with GitHub Pages Free)
- **Authentication & Database:** Supabase Auth + PostgreSQL (South Asia / Mumbai, `ap-south-1`) with Row Level Security (RLS) and server-side validation triggers
- **Private PDF Archival:** Supabase Storage private bucket (`production-pdfs`) with strict path/ownership policies and short-lived signed download URLs (120 seconds)
- **Privileged User Management:** Supabase Edge Function (`supabase/functions/admin-users/index.ts`) — `SUPABASE_SERVICE_ROLE_KEY` is never exposed to the browser or repository

## Digital Production Forms Included

1. **Extruder Production Parameters — Master (Front & Back, Ex -1E00):** Unified two-sided form (Page 1 Raw Materials & Line Parameters + Page 2 Thermal Zones, Baths & Sign-Off) with duplex print gating
2. **Daily Belling Machine Parameters Report (Ex 1-05):** Heating oven zones, socket formation details, mandrel selection, and machine position regulation
3. **Daily Rejection Report (Ex 1-04):** 19 rejection categories with live calculated total weight (Kg) and percentage share per category

## Role-Based Access Control (Enforced in Supabase RLS & Storage)

- **Production Operator:** Create records, edit only their own Draft records, archive PDFs for their own records. Cannot edit Completed records and cannot delete records or archived PDFs.
- **Supervisor:** View, create, edit (Draft and Completed), archive PDFs, and delete records/archived PDFs across the factory.
- **Administrator:** Full Supervisor permissions plus plant-wide configuration (`app_configuration`) and employee account administration via the `admin-users` Edge Function.
- **Read-only Reviewer:** View production records and download authorized archived PDFs via short-lived signed URLs. Cannot create, edit, delete, or archive.

## Local Development

```bash
npm install
cp .env.example .env.local
# Populate VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local
npm run dev
```

## Build & Type-Check

```bash
npm run lint
npm run build
```

## Supabase Setup, First-Admin Bootstrap & Backup Guide

Follow the complete step-by-step guide in [`docs/SUPABASE_SETUP_AND_RECOVERY.md`](docs/SUPABASE_SETUP_AND_RECOVERY.md).
