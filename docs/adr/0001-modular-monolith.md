# ADR 0001: Modular monolith with a shared contract package

**Status:** accepted

## Context
An ERP has many tightly related modules (inventory, purchasing, sales, finance) whose operations must be
consistent with each other: a delivery moves stock, records cost of sales and later feeds an invoice.
Splitting these into services would turn local ACID transactions into distributed sagas.

## Decision
- One NestJS API with one module per bounded context (`catalog`, `inventory`, `purchasing`, `sales`,
  `finance`, `reports`, `assistant`, `integrations`, `admin`, `auth`). Modules talk through services,
  never through each other's tables.
- One Postgres database. Cross-module operations run in a single transaction (`PrismaService.tx`).
- `packages/shared` holds the contract: zod schemas, permissions, state machines and money maths.
  The API validates with the same schemas the web forms use, and the web computes document totals
  with the same function the API stores, so the preview is exactly what gets saved.

## Consequences
- Simple deployment (two processes), strong consistency, easy local development.
- Module boundaries are a code-review discipline rather than a network boundary. If one module
  ever needs to scale independently, its service interface is the seam to extract it.
