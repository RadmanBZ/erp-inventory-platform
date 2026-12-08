# ADR 0006: Oman VAT tax invoices, gap-free numbering and snapshots

**Status:** accepted

## Context
Oman VAT (5% standard rate, zero-rated and exempt supplies) requires sequential tax invoices with the
seller's and buyer's VAT numbers. Amounts are in OMR with 3 decimals (baisa).

## Decision
- All money is `NUMERIC(14,3)` in Postgres and `decimal.js` in code, never floating point. VAT is
  rounded per line, half-up, and totals are the sum of rounded lines, exactly as printed.
- Numbers come from `DocumentSequence` rows incremented under a row lock inside the document
  transaction, so a rolled-back invoice does not consume a number and there are no gaps.
- An invoice freezes a snapshot of the seller, buyer and VAT breakdown at issue time; later edits to
  company settings or the customer do not change issued invoices.
- Issued invoices cannot be edited. Corrections are credit notes; an unpaid invoice can be voided
  (the number stays used and is excluded from VAT and receivables).
- The VAT return is computed from issued invoices, credit notes and supplier bills for the period.

## Consequences
- The PDF, the screen and the VAT return always agree to the baisa.
