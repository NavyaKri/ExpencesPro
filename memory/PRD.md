# ExpensePro — Product Requirements Document

## Overview
ExpensePro is an enterprise-grade mobile expense reimbursement app for
Android and iOS, built with **Expo (React Native) + FastAPI + MongoDB**.
Three user roles (Employee / Manager / Admin) collaborate on submitting,
approving, and settling reimbursements.

## Tech Stack
- **Frontend**: Expo SDK 54, expo-router (file-based), React Native 0.81, TypeScript
- **Backend**: FastAPI, Motor (async MongoDB driver), httpx
- **Database**: MongoDB
- **Auth**: Emergent-managed Google OAuth + dev-login endpoint for demo accounts
- **Push**: Emergent-managed push notification relay (SuprSend via `EMERGENT_PUSH_KEY`)
- **Payments**: Native UPI intent (`upi://pay?...`) — no PhonePe API, manual confirmation

## Roles & Permissions
- **Employee**: submit / edit / delete pending expenses, view own history, receive notifications
- **Manager**: view team expenses, approve / reject (single + bulk), monthly settlement + UPI pay
- **Admin**: manage users, departments, settlement date config, audit logs, reports

## Key Screens
- Login (Google + 4 demo accounts)
- Employee: Dashboard, Expenses list, Add/Edit Expense with receipt upload, History, Profile
- Manager: Dashboard w/ chart, Approvals (bulk select), Monthly Settlement w/ UPI Pay, Team, Profile
- Admin: Dashboard, Manage Users (create/edit/delete + role/dept/manager assign), Reports (by status/category/employee), Settings (settlement day, reminder days, notify toggles, departments CRUD, audit logs), Profile
- Shared: Expense Details w/ receipt preview and approve/reject/edit/delete actions

## Backend Endpoints
`/api/auth/{session, dev-login, me, logout}`, `/api/users*`, `/api/departments*`,
`/api/expenses*` (list, CRUD, approve, reject, bulk-approve), `/api/dashboard/{employee, manager, admin}`,
`/api/settlement*`, `/api/settings`, `/api/audit-logs`, `/api/reports/summary`, `/api/register-push`

## Seed Data
On first startup the backend seeds: 3 departments, 1 admin, 1 manager, 2 employees, 11 sample expenses across 2 months, and default settings.

## Design System
Sourced from `/app/design_guidelines.json` — Indigo/Purple brand (`#4F46E5` / `#6366F1`),
Material You Expressive personality with tonal surfaces, INR currency (`₹`),
Phosphor-style Ionicons, status pills (Pending amber, Approved green, Paid blue, Rejected red),
glassmorphic bulk-action bar, sticky floating tabs.

## Notifications
- Expense submitted → manager
- Expense approved → employee
- Expense rejected → employee
- Payment marked paid → employee
- Push handled via `send_push(recipients=[user_id], data={title, message})` from backend.
