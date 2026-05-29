# FinStream Analytics

A full-stack payments observability and analytics platform designed to simulate real-world fintech transaction monitoring systems.

It provides insights into:
Transaction success & failure behavior
Payment method performance
KPI tracking for system health
Time-based anomaly detection patterns

This project replicates how production-grade payment systems (like Stripe / Razorpay-style dashboards) monitor and analyze transaction pipelines.

## 🧩 What I Built

This project implements a modular fintech analytics system with:

Monorepo architecture (frontend + backend + shared packages)
Full authentication system (JWT + role-based access control)
Data pipeline for processing and analyzing transactions
Analytics engine for KPI computation and insights generation
AI-powered insights layer (Groq LLM integration)
Background job processing system using BullMQ
Schema-driven validation shared across services (Zod)

## 🛠️ Tech Stack

## Monorepo Architecture

Turborepo + pnpm workspaces

## Frontend

Next.js 14 (App Router)
Tailwind CSS
Radix UI (shadcn-style components)
TanStack Query & Table
Recharts
next-themes

## Backend

NestJS 10
Prisma ORM
PostgreSQL 16
Redis + BullMQ (job queues)
JWT Authentication + Argon2 hashing
Swagger API documentation

## Shared Layer

Zod schema validation (shared between frontend & backend via packages/shared)

## AI Layer

Groq LLM (llama-3.3-70b-versatile)
Abstracted via LlmProvider interface (swap-ready design)
## Layout

```
apps/
  api/             NestJS backend, Prisma, BullMQ workers
  web/             Next.js 14 frontend
packages/
  shared/          Zod schemas + enums + inferred types
  tsconfig/        Shared TS configs
  eslint-config/   Shared ESLint config
infra/docker/      Dockerfiles for api + web
docker-compose.yml
```
## 🏗️ System Architecture

This system is designed as a modular event-driven analytics platform.
Frontend (Next.js)
      ↓
API Layer (NestJS)
      ↓
Core Services
   ├── Authentication (JWT + RBAC)
   ├── Transaction Processing (Prisma + PostgreSQL)
   ├── Analytics Engine (KPI computation layer)
   ├── AI Insights Engine (Groq LLM)
   ├── Job Queue System (BullMQ + Redis)
      ↓
Shared Schema Layer (Zod-based validation)

## 📊 Key Engineering Highlights
Designed a  monorepo architecture separating frontend, backend, and shared contracts
Implemented schema-driven development using Zod for type safety across services
Built a pluggable AI layer using LLM provider abstraction (Groq integration)
Designed event-driven background processing system using BullMQ + Redis
Implemented role-based access control (RBAC) for secure multi-role system access
## 🎯 Motivation

Modern payment systems generate large-scale transactional data that requires:

real-time observability
structured analytics
anomaly detection
AI-assisted insights

This project was built to simulate a real-world fintech analytics platform and explore how such systems are designed end-to-end.







See the original plan in `.cursor/plans/payments_analytics_scaffold_*.plan.md` for the phased roadmap.
