# ADR 0005: "Ask your ERP" through read-only tools behind an LLM port

**Status:** accepted

## Context
Letting a model write SQL against an ERP is a data-leak and data-integrity risk.

## Decision
- The model never sees SQL or the schema. It can only call a fixed set of read-only tools
  (revenue summary, top products, top customers, low stock, stock lookup, overdue customers,
  inventory value) with typed, bounded parameters. Each tool runs a parameterised query.
- Tools are filtered by the caller's permissions before the model sees them: a warehouse user
  cannot ask about receivables.
- `LlmPort` has two adapters: Gemini (function calling) and a deterministic keyword router used in
  CI and when no key is configured. If Gemini fails, the request falls back to the router.
- Answers return structured visuals (stat, bars, table) that the UI renders, not HTML from the model.
- Requests are rate-limited per user.

## Consequences
- The feature is useful, testable offline, and cannot modify data or exceed the user's permissions.
