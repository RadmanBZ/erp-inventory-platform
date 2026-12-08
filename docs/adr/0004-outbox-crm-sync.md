# ADR 0004: Transactional outbox for CRM order sync

**Status:** accepted

## Context
Confirmed and updated sales orders are pushed to the CRM (`rag-crm-agent`, `PUT /crm/orders`).
Calling the CRM inside the order transaction would either block the user on a remote system or
lose events when the call fails after commit.

## Decision
- The order transaction also inserts an `OutboxEvent` (`crm.order.upsert`). Both commit or neither does.
- A worker leases due events with `UPDATE ... WHERE id IN (SELECT ... FOR UPDATE SKIP LOCKED)`, so
  several API instances can run it without double delivery, then calls the CRM outside any transaction.
- Failures retry with exponential backoff (5 s doubling, capped at 1 hour); after 8 attempts an event is marked
  `FAILED` and can be retried from the Integrations page.
- The CRM endpoint is idempotent by order reference, so at-least-once delivery is safe.

## Consequences
- The ERP keeps working when the CRM is down; nothing is lost, and operators can see the backlog.
