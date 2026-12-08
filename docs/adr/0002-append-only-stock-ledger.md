# ADR 0002: Append-only stock ledger with a locked projection

**Status:** accepted

## Context
Stock figures must be auditable ("why do we have 37?") and must not drift under concurrent
deliveries, receipts and transfers.

## Decision
- `StockMovement` is the source of truth: one signed row per change, with unit cost and the
  running balance. Database triggers reject `UPDATE` and `DELETE`, so history cannot be rewritten,
  even by someone with SQL access. Corrections are new movements (adjustments, credit notes).
- `StockLevel` is a projection (on hand, reserved, average cost) updated in the same transaction.
- Every posting locks the affected `StockLevel` rows with `SELECT ... FOR UPDATE` in a deterministic
  order (product, warehouse) to prevent deadlocks between concurrent multi-line documents.
- Valuation is weighted average cost, recomputed on every receipt; issues leave at current average
  cost and that cost is frozen onto the delivery line, which later becomes the invoice's cost of sales.
- Negative stock is refused unless the company setting allows it. Confirmed sales orders reserve stock.
- `CHECK` constraints guard the invariants in the database as well: non-zero movements,
  `reserved >= 0`, received/delivered/credited never above ordered, payments never above the total.

## Consequences
- Any balance can be explained line by line, and reports can be rebuilt from the ledger.
- Writes serialise per product and warehouse, which is the correct granularity for a distributor.
