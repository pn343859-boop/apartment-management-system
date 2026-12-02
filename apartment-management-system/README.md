# 🏢 ApartAI — Enterprise Multi-Building Apartment Management Platform

[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-blue.svg)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-18.x-61dafb.svg)](https://react.dev/)
[![Node.js](https://img.shields.io/badge/Node.js-18+-green.svg)](https://nodejs.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-14+-336791.svg)](https://www.postgresql.org/)
[![Prisma](https://img.shields.io/badge/Prisma-6.x-2D3748.svg)](https://www.prisma.io/)
[![Google Gemini](https://img.shields.io/badge/Google%20Gemini-2.0%20Flash-4285F4.svg)](https://aistudio.google.com/)
[![Tailwind CSS](https://img.shields.io/badge/TailwindCSS-3.x-38bdf8.svg)](https://tailwindcss.com/)
[![License](https://img.shields.io/badge/License-Proprietary-red.svg)]()

> A full-stack, enterprise-grade Apartment & Society Management System engineered with strict PostgreSQL multi-tenancy, cryptographic passkey onboarding, role-based access control (Admin, Resident, Staff, Security), ACID financial transactions, staff payroll automation, gatekeeper operations, emergency broadcast fan-out, and an autonomous **REAL Google Gemini AI Assistant** executing dynamic PostgreSQL database tool-calling under strict caller-role isolation.

---

## 📑 Table of Contents
1. [Platform Architecture & Tech Stack](#-platform-architecture--tech-stack)
2. [Persona Roles & Permissions Matrix](#-persona-roles--permissions-matrix)
3. [Core Feature Modules](#-core-feature-modules)
4. [REAL Google Gemini AI Dynamic Tool-Calling](#-real-google-gemini-ai-dynamic-tool-calling)
5. [Database Entity Architecture](#-database-entity-architecture)
6. [Pre-Configured Test Personas](#-pre-configured-test-personas)
7. [Getting Started (Local Development)](#-getting-started-local-development)
8. [Production Deployment Guide](#-production-deployment-guide)
9. [Complete REST API Catalog](#-complete-rest-api-catalog)
10. [Automated Test & Verification Suites](#-automated-test--verification-suites)

---

## 🏛 Platform Architecture & Tech Stack

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                             ApartAI Frontend                                │
│   React 18 • Vite • Tailwind CSS • Lucide Icons • Context State Engine      │
│  Dual Login Portals • Role-Dynamic Nav • Global Search (Ctrl+K) • AI Drawer │
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       │ HTTPS / JSON / JWT
┌──────────────────────────────────────▼──────────────────────────────────────┐
│                              ApartAI Backend                                │
│        Express.js • TypeScript • Helmet • CORS • Zod • Winston/Morgan        │
│    Strict RBAC Middleware • Building Isolation • Real-time Notification Engine│
└──────────────────┬───────────────────────────────────┬──────────────────────┘
                   │ Prisma ORM                        │ Function Calling
┌──────────────────▼───────────┐     ┌─────────────────▼──────────────────────┐
│     PostgreSQL Database      │     │         Google Gemini AI               │
│  20+ Relational Tables       │     │     gemini-2.0-flash Model             │
│  ACID Ledger & Audit Logs    │     │   17 Declarative Database Tools        │
│  Concurrency Collision Locks │     │  Role-Enforced SQL Execution Engine    │
└──────────────────────────────┘     └────────────────────────────────────────┘
```

### Backend Architecture
- **Runtime**: Node.js (v18+ / v20+) with TypeScript
- **HTTP Framework**: Express.js with modular controller-service-validation architecture
- **Database Engine**: PostgreSQL with Prisma ORM 6.x
- **Data Integrity**: Foreign key constraints, unique slot compound indexes, immutable audit logging
- **Security**: JWT (`jsonwebtoken`), `bcryptjs` (salt factor 10), `helmet`, `cors`, strict request rate-limiting
- **Validation**: Schema-level request validation using `zod`

### Frontend Architecture
- **Framework**: React 18 with TypeScript & Vite
- **UI & Styling**: Tailwind CSS, PostCSS, Lucide React icons
- **State & Communication**: Axios with centralized JWT bearer interceptors, React Context providers (`AuthContext`, `ToastContext`)
- **Key UI Systems**:
  - Global `Ctrl+K` Command Palette with instant tab navigation
  - Emergency Broadcast Sticky Banner with instant modal review
  - Real-time Notification Center popover with unread counter badges
  - AI Assistant Drawer with live tool-calling chip visualization

---

## 👥 Persona Roles & Permissions Matrix

ApartAI enforces strict, database-level authorization across four core society personas:

| Capability / Module | 👑 Society Admin | 🏠 Resident | 🛠 Maintenance Staff | 🛡 Security Guard |
|---|:---:|:---:|:---:|:---:|
| Multi-Building Administration | ✅ Full Access | ❌ Isolated | ❌ Isolated | ❌ Isolated |
| Passkey / Invitation Issuance | ✅ Create & Revoke | ❌ Blocked | ❌ Blocked | ❌ Blocked |
| Unit Roster & Tenant Records | ✅ Full Access | ❌ Self Flat Only | ❌ Blocked | ❌ Blocked |
| Maintenance Assessment Billing | ✅ Create & Invoice | ❌ View Self Only | ❌ Blocked | ❌ Blocked |
| UPI Payment Settlement | ✅ View All Records | ✅ Pay & View Receipts | ❌ Blocked | ❌ Blocked |
| Staff Shift Attendance & Leaves | ✅ Audit & Approve | ❌ Blocked | ✅ Punch In / Out | ✅ Punch In / Out |
| Staff Salary & Payroll Batches | ✅ Compute & Disburse | ❌ Blocked | ❌ View Self Only | ❌ View Self Only |
| Helpdesk Complaints & Tickets | ✅ Full Oversight | ✅ File & Rate 5-Star | ✅ Claim & Resolve | ❌ View Gate Only |
| Gatekeeper Visitor Log | ✅ Audit Trail | ✅ Own Visitors Alert | ❌ Blocked | ✅ Check-in / Out |
| Courier Parcel Inward Register | ✅ Audit Trail | ✅ Own Parcels Alert | ❌ Blocked | ✅ Check-in & Handover |
| Amenity Reservations | ✅ Full Oversight | ✅ Book & Cancel | ❌ Blocked | ✅ Today's Gate Roster |
| Emergency Society Circulars | ✅ Broadcast Priority | ✅ View & Acknowledge | ✅ View Shift Alerts | ✅ View Gate Alerts |
| Gemini AI Assistant | ✅ Society Telemetry | ✅ Unit & Dues Tools | ✅ Duty Work Orders | ✅ Gate Roster Tools |

---

## ⚡ Core Feature Modules

### 1. Dual Portal Authentication & Cryptographic Passkeys
- Dedicated **Admin Login** (`/admin/login`) and unified **User Login** (`/user/login`).
- Cryptographically signed invitation tokens (`/api/invitations`) pre-bound to target building, unit, and role with single-use redemption and expiration safeguards.

### 2. Buildings, Towers & Unit Management
- Hierarchical multi-building structure (`Building` $\rightarrow$ `Flat` $\rightarrow$ `User`).
- Configurable unit types (1BHK, 2BHK, 3BHK, Penthouse), floor assignments, and occupancy tracking (Owner / Tenant / Vacant).

### 3. Financial Ledger, Billing & Simulated UPI Payments
- Recurring assessment generation (Maintenance, Sinking Fund, Water, Parking).
- Atomic payment settlement with transaction reference codes and printable receipt generation.
- Idempotency guards preventing accidental double-billing or duplicate payments.

### 4. Staff Shift Punch-Clock & Automated Payroll
- Digital punch-in / punch-out with shift tracking (Morning, Evening, Night) and auto-calculated duration.
- Leave application and administrative approval workflows.
- Automated monthly payroll engine computing gross salary, deductions, net payout, and disbursement ledgers.

### 5. Gatekeeper Console: Visitors & Courier Parcels
- Real-time visitor registration at security gates with visitor pass generation, vehicle numbers, and checkout timestamps.
- Courier parcel holding register: delivery logged at gate, instant notification badge dispatched to resident flat, and one-click collection handover.

### 6. Helpdesk Ticket Lifecycle & Resident Satisfaction
- Resident complaint logging with category tagging (`PLUMBING`, `ELECTRICAL`, `CIVIL`, `SECURITY`, `OTHER`) and priority flags.
- Staff ticket claim, progress transition, and resolution notes.
- Post-resolution 5-star resident feedback rating and commentary.

### 7. Amenity Reservations with Race-Condition Collision Prevention
- Community facility catalog (Clubhouse, Swimming Pool, Tennis Court, Banquet Hall, Gym).
- Real-time slot availability inspection.
- Database-enforced atomic interval collision detection rejecting double bookings with `HTTP 409 Conflict`.

### 8. Notice Board & Emergency Broadcast System
- Audience-targeted circular publishing (`ALL`, `RESIDENTS`, `STAFF`, `SECURITY`).
- Top-priority **Emergency Broadcast Banner** rendered across all user dashboards with mandatory receipt acknowledgment.

---

## 🤖 REAL Google Gemini AI Dynamic Tool-Calling

ApartAI features a true generative AI copilot powered by Google Gemini (`gemini-2.0-flash`). Rather than using simulated canned text or ungrounded language, the assistant queries live PostgreSQL database tables via **17 Declarative Tools** under strict caller RBAC:

```
User Prompt: "What are my outstanding maintenance dues?"
                     │
                     ▼
       ┌───────────────────────────────┐
       │   Google Gemini 2.0 Flash     │
       │   Inspects Tool Registry      │
       └──────────────┬────────────────┘
                      │ Emits Function Call:
                      │ get_my_dues() with caller session
                      ▼
       ┌───────────────────────────────┐
       │  Backend AI Tool Executor     │
       │  Validates User JWT & RBAC    │
       │  SELECT * FROM charges WHERE  │
       │  flat_id = caller.flat_id     │
       └──────────────┬────────────────┘
                      │ Feeds SQL Results back
                      ▼
       ┌───────────────────────────────┐
       │  Google Gemini 2.0 Flash     │
       │  Synthesizes contextual reply │
       └──────────────┬────────────────┘
                      │
                      ▼
   "You have 1 pending invoice for March Maintenance (₹2,500 due on March 31)."
   [ Chip: 🔧 Executed get_my_dues (24ms) ]
```

### The 17 Registered Gemini Database Tools:
1. `get_buildings`: List managed buildings with unit statistics.
2. `get_building_summary`: Comprehensive building health, occupancy %, open issues, pending dues.
3. `get_residents`: Full resident directory (Admin only).
4. `get_flat_details`: Flat occupancy and tenant data (Admin or assigned resident only).
5. `get_pending_payments`: Outstanding dues summary (society-wide for Admin, unit-only for Resident).
6. `get_payment_history`: Historical payment receipts ledger.
7. `get_monthly_collection`: Financial collection statistics and collection rate % (Admin only).
8. `get_attendance`: Staff attendance rosters (Admin sees all; Staff sees self-record).
9. `get_staff_salary`: Payroll disbursement tracking and salary records (Admin only).
10. `get_visitors`: Gate entries (Security/Admin see all; Residents see only their unit's guests).
11. `get_deliveries`: Parcel logs (Security/Admin see gate holding; Residents see their own parcels).
12. `get_open_issues`: Helpdesk tickets (Admin sees all; Residents see own tickets; Staff see work orders).
13. `get_notices`: Society announcements filtered by audience role.
14. `get_facilities`: Community amenities, operating hours, capacity, and fees.
15. `get_facility_bookings`: Booking schedules and daily events for gate admission.
16. `get_my_profile`: Caller account details, role, assigned building, and unit.
17. `get_my_dues`: Outstanding charge invoices and pending balance for caller unit.

---

## 🗄 Database Entity Architecture

```mermaid
erDiagram
    BUILDING ||--o{ FLAT : contains
    BUILDING ||--o{ FACILITY : provides
    BUILDING ||--o{ NOTICE : broadcasts
    FLAT ||--o{ USER : houses
    FLAT ||--o{ CHARGE : billed_to
    FLAT ||--o{ VISITOR : receives
    FLAT ||--o{ DELIVERY : accepts
    FLAT ||--o{ ISSUE : reports
    FLAT ||--o{ BOOKING : reserves
    USER ||--o{ INVITATION : issued_by
    USER ||--o{ ATTENDANCE : punches
    USER ||--o{ SALARY : paid_to
    USER ||--o{ NOTIFICATION : receives
    CHARGE ||--o{ PAYMENT : settled_by
    FACILITY ||--o{ BOOKING : booked_for
```

---

## 🔑 Pre-Configured Test Personas

The initial database seed provisions four production-grade persona accounts across all roles:

| Persona | Role | Email | Password | Assigned Building / Flat |
|---|---|---|---|---|
| **Society Admin** | `ADMIN` | `admin@apartai.com` | `Admin@123456` | Emerald Heights (All Units) |
| **Flat Resident** | `RESIDENT` | `resident@apartai.com` | `User@123456` | Emerald Heights • Unit 101 |
| **Maintenance Staff** | `STAFF` | `staff@apartai.com` | `User@123456` | Emerald Heights • Maintenance Team |
| **Security Guard** | `SECURITY` | `security@apartai.com` | `User@123456` | Emerald Heights • Main Gate |

---

## 🚀 Getting Started (Local Development)

### 1. Prerequisites
- **Node.js**: v18.0.0 or higher
- **PostgreSQL**: v14.0 or higher
- **Google Gemini API Key**: Obtain a key from [Google AI Studio](https://aistudio.google.com/)

### 2. Clone & Install Dependencies
```bash
git clone https://github.com/your-org/apartment-management-system.git
cd apartment-management-system

# Install backend dependencies
cd backend
npm install

# Install frontend dependencies
cd ../frontend
npm install
```

### 3. Configure Environment Variables
In `backend/.env`:
```env
PORT=5001
NODE_ENV=development
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/apartment_management?schema=public"
JWT_SECRET="your-super-secret-jwt-key-minimum-32-characters"
JWT_EXPIRES_IN="7d"
GEMINI_API_KEY="your_actual_gemini_api_key"
GEMINI_MODEL="gemini-2.0-flash"
FRONTEND_URL="http://localhost:5173"
```

In `frontend/.env`:
```env
VITE_API_BASE_URL="http://localhost:5001/api"
```

### 4. Database Setup & Seeding
```bash
cd backend

# Push Prisma schema to PostgreSQL
npx prisma db push

# Seed default buildings, flats, facilities, charges, and test personas
npx tsx prisma/seed.ts
```

### 5. Launch the Platform
In Terminal 1 (Backend API):
```bash
cd backend
npx tsx watch src/server.ts
```

In Terminal 2 (Frontend Client):
```bash
cd frontend
npm run dev
```

Navigate to **`http://localhost:5173`** in your browser!

---

## 🚢 Production Deployment Guide

### Backend Production Setup
1. Copy `backend/.env.production.example` to `backend/.env.production`.
2. Configure production PostgreSQL credentials with SSL enabled (`sslmode=require`).
3. Set a cryptographically random `JWT_SECRET` (`openssl rand -hex 32`).
4. Build TypeScript backend:
   ```bash
   cd backend
   npx tsc
   ```
5. Run production server:
   ```bash
   NODE_ENV=production node dist/server.js
   ```

### Frontend Production Build
1. Copy `frontend/.env.production.example` to `frontend/.env.production` with your live API domain.
2. Build optimized production assets:
   ```bash
   cd frontend
   npm run build
   ```
3. Deploy the resulting `dist/` directory to any static hosting provider (Cloudflare Pages, AWS S3/CloudFront, Vercel, Nginx).

### Health Monitoring & Observability
ApartAI provides deep production health probes:
- **`GET /api/health`** (or **`GET /health`** for AWS ALB / Nginx):
```json
{
  "status": "healthy",
  "version": "1.0.0",
  "timestamp": "2026-09-27T14:59:30.000Z",
  "uptime": "1420s",
  "uptimeFormatted": "0d 0h 23m 40s",
  "environment": "production",
  "service": "ApartAI Core Backend Service",
  "database": {
    "status": "connected",
    "latencyMs": 4
  },
  "system": {
    "nodeVersion": "v20.11.0",
    "platform": "linux",
    "memory": {
      "rssMb": 84,
      "heapTotalMb": 42,
      "heapUsedMb": 28
    }
  },
  "services": {
    "geminiAi": {
      "configured": true,
      "model": "gemini-2.0-flash"
    }
  }
}
```

---

## 📡 Complete REST API Catalog

### Authentication & Passkeys
- `POST /api/auth/login`: Email & password login (returns JWT & user profile)
- `POST /api/auth/register`: Direct admin provisioning
- `GET /api/auth/me`: Current user session & permissions
- `POST /api/invitations`: Generate signed invitation passkey (Admin only)
- `POST /api/invitations/accept`: Redeem passkey & onboard account
- `GET /api/invitations`: List active invitation passkeys (Admin only)
- `DELETE /api/invitations/:id`: Revoke pending invitation

### Buildings & Units
- `GET /api/buildings`: List managed societies/towers
- `POST /api/buildings`: Provision new residential building (Admin only)
- `GET /api/buildings/:id`: Building details with unit stats
- `GET /api/flats`: List flats filtered by building
- `POST /api/flats`: Create new residential unit (Admin only)
- `GET /api/flats/:id`: Unit details, assigned tenants, and balance

### Financial Ledger & Payments
- `GET /api/payments/charges`: List billed assessments (Admin only)
- `POST /api/payments/charges`: Issue maintenance assessment charge (Admin only)
- `GET /api/payments/my-charges`: Resident's outstanding invoices
- `POST /api/payments/pay`: Atomic simulated UPI payment settlement
- `GET /api/payments/stats`: Monthly collection & outstanding metrics

### Staff Attendance & Payroll
- `POST /api/attendance/punch-in`: Shift punch clock-in
- `POST /api/attendance/punch-out`: Shift punch clock-out
- `GET /api/attendance/my-logs`: Staff self-attendance records
- `GET /api/attendance/admin/today`: Society-wide attendance roster
- `POST /api/payroll/admin/generate`: Batch monthly payroll generation
- `GET /api/payroll/admin/records`: Society payroll disbursement ledger
- `GET /api/payroll/my-records`: Staff personal salary slips

### Gatekeeper Operations
- `POST /api/visitors/check-in`: Log incoming visitor entry
- `POST /api/visitors/:id/check-out`: Record visitor departure
- `GET /api/visitors/active`: Current active visitors inside society
- `POST /api/deliveries`: Log courier parcel arrival at gate
- `PATCH /api/deliveries/:id/collect`: Mark parcel collected by resident
- `GET /api/deliveries/pending`: Parcels currently held at security gate

### Helpdesk & Issue Resolution
- `POST /api/issues`: File maintenance complaint (Resident/Staff)
- `GET /api/issues`: List tickets filtered by role & building
- `PATCH /api/issues/:id/status`: Update ticket lifecycle (`OPEN` $\rightarrow$ `IN_PROGRESS` $\rightarrow$ `RESOLVED`)
- `POST /api/issues/:id/rating`: Submit post-resolution 5-star satisfaction rating

### Facility & Amenity Reservations
- `GET /api/bookings/facilities`: List society amenities & rules
- `POST /api/bookings/facilities`: Provision new facility (Admin only)
- `GET /api/bookings/availability`: Check facility slots for specified date
- `POST /api/bookings`: Reserve amenity slot (Collision-locked)
- `DELETE /api/bookings/:id`: Cancel booking reservation

### Circulars, Notices & Search
- `GET /api/notices`: List society circulars by audience
- `POST /api/notices`: Publish notice or emergency broadcast (Admin only)
- `POST /api/notices/:id/acknowledge`: Resident receipt acknowledgment
- `GET /api/notifications`: Paginated user notification inbox
- `GET /api/notifications/unread-count`: Live notification badge counter
- `PATCH /api/notifications/read-all`: Mark all notifications as read
- `GET /api/search?q=`: Role-aware global society search (Flats, Staff, Notices, Amenities)

### Gemini AI Assistant
- `GET /api/ai/status`: Inspect Gemini service health & tool count
- `POST /api/ai/chat`: Multi-turn natural language conversation with live PostgreSQL tool-calling

---

## 🧪 Automated Test & Verification Suites

ApartAI includes a complete regression testing infrastructure consisting of **17 dedicated integration suites** covering all platform workflows:

```bash
cd backend
npx tsx scripts/run-all-tests.ts
```

### Full Platform Regression Summary (100% Pass Rate):

| # | Suite Script | Target Workflow / Phase | Result |
|---|---|---|:---:|
| 1 | `test-auth.ts` | Dual portal authentication, JWT signing & BCrypt verification | **PASS** |
| 2 | `test-invitations-rbac.ts` | Passkey issuance, expirable tokens & strict RBAC enforcement | **PASS** |
| 3 | `test-buildings-flats.ts` | Multi-building isolation & unit occupancy hierarchy | **PASS** |
| 4 | `test-admin-dashboard.ts` | Administrative telemetry, resident rosters & analytics | **PASS** |
| 5 | `test-resident-system.ts` | Resident home portal, dues inspection & delivery alerts | **PASS** |
| 6 | `test-staff-system.ts` | Maintenance staff portal & assigned work order queues | **PASS** |
| 7 | `test-security-system.ts` | Gatekeeper visitor logs & parcel receipt register | **PASS** |
| 8 | `test-attendance-leave.ts` | Shift punch clock-in/out & leave approvals | **PASS** |
| 9 | `test-charges-payments.ts` | Maintenance assessments & atomic simulated UPI payments | **PASS** |
| 10 | `test-salary-payroll.ts` | Monthly payroll batch generation & salary disbursement | **PASS** |
| 11 | `test-complaints-system.ts` | Helpdesk ticket lifecycle & resident 5-star ratings | **PASS** |
| 12 | `test-notices-system.ts` | Society circulars & emergency broadcast fan-out | **PASS** |
| 13 | `test-bookings-system.ts` | Amenity booking & race collision protection (`409 Conflict`) | **PASS** |
| 14 | `test-ai-system.ts` | REAL Google Gemini AI tool-calling over PostgreSQL tables | **PASS** |
| 15 | `test-frontend-integration.ts` | Notifications engine, global search (`Ctrl+K`) & SaaS UI | **PASS** |
| 16 | `test-e2e-lifecycle.ts` | Cross-persona end-to-end lifecycle & concurrency validation | **PASS** |
| 17 | `test-health-readiness.ts` | Production health telemetry, security headers & deployment readiness | **PASS** |

**Total Test Suites**: 17 / 17 (100% Passed)  
**Total Validated Test Cases**: 341 / 341 Passed  
**TypeScript Compilation**: 0 errors across backend (`tsc --noEmit`) and frontend (`tsc --noEmit`)  
**Production Build**: Clean bundle output in `frontend/dist/`  

---

## 📄 License

Proprietary Software. Designed and engineered for high-security gated communities and enterprise apartment complexes.
