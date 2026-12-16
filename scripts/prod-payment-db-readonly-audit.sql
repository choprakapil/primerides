-- =============================================================================
-- PRIMERIDES — STEP 2F READ-ONLY PRODUCTION DATABASE VERIFICATION SCRIPT
-- Strictly read-only (SELECT & SHOW only). NEVER run writes from this script.
-- Execute via an authorized read-only / operator connection against production.
-- =============================================================================

-- 1. Verify storage engine of tbl_bookings and tbl_payments (MUST be InnoDB for FOR UPDATE locks)
-- Expected: Engine = 'InnoDB' for both tables.
-- If MyISAM or non-transactional: STOP deployment and migrate table engine to InnoDB during maintenance window.
SHOW TABLE STATUS WHERE Name IN ('tbl_bookings', 'tbl_payments', 'tbl_audit_logs', 'tbl_cancellations');

SELECT
  TABLE_SCHEMA,
  TABLE_NAME,
  ENGINE,
  TABLE_COLLATION,
  TABLE_ROWS
FROM information_schema.TABLES
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME IN ('tbl_bookings', 'tbl_payments', 'tbl_audit_logs', 'tbl_cancellations');

-- 2. Verify indexes on tbl_payments (unique index on transaction_ref and non-unique index on booking_id)
-- Expected:
--   - PRIMARY on (id)
--   - Unique index (Non_unique = 0) on (transaction_ref)
--   - Index on (booking_id)
-- If missing or non-unique on transaction_ref: Resolve duplicates below first, then apply index DDL safely.
SHOW INDEX FROM tbl_payments;
SHOW INDEX FROM tbl_bookings;

-- 3. Verify column types and lengths match Prisma expectations (decimal(10,2), VarChar(150) transaction_ref, JSON metadata)
-- Expected:
--   - tbl_payments.transaction_ref: varchar(150), NULL = NO
--   - tbl_payments.amount / tbl_bookings.total_amount: decimal(10,2)
--   - tbl_payments.status / payment_method / gateway: varchar(50)
--   - tbl_payments.metadata: json
SHOW COLUMNS FROM tbl_payments;
SHOW COLUMNS FROM tbl_bookings;

-- 4. Detect any existing duplicate transaction_ref rows (normalized trim/upper collisions too)
-- Expected: 0 rows returned.
-- If non-zero: Deduplicate / re-key historical collisions before enforcing unique index or deploying.
SELECT
  transaction_ref,
  COUNT(*) AS duplicate_count,
  GROUP_CONCAT(id ORDER BY id) AS payment_ids
FROM tbl_payments
GROUP BY transaction_ref
HAVING COUNT(*) > 1;

SELECT
  UPPER(TRIM(transaction_ref)) AS normalized_ref,
  COUNT(*) AS collision_count,
  GROUP_CONCAT(id ORDER BY id) AS payment_ids
FROM tbl_payments
GROUP BY UPPER(TRIM(transaction_ref))
HAVING COUNT(*) > 1;

-- 5. Check payment records with missing, orphaned, or deleted booking references
-- Expected: 0 rows with missing_booking; review any payments linked to soft-deleted bookings.
SELECT
  p.id AS payment_id,
  p.booking_id,
  p.transaction_ref,
  p.status,
  p.amount,
  CASE WHEN b.id IS NULL THEN 'MISSING_BOOKING' ELSE 'SOFT_DELETED_BOOKING' END AS issue_type
FROM tbl_payments p
LEFT JOIN tbl_bookings b ON p.booking_id = b.id
WHERE b.id IS NULL OR b.deleted_at IS NOT NULL;

-- 6. Check bookings with invalid, zero, or negative total_amount having non-cancelled/payment activity
-- Expected: 0 rows (or review legacy complimentary bookings manually).
SELECT
  b.id AS booking_id,
  b.booking_code,
  b.status,
  b.total_amount,
  COUNT(p.id) AS payment_row_count
FROM tbl_bookings b
LEFT JOIN tbl_payments p ON p.booking_id = b.id
WHERE b.deleted_at IS NULL
  AND (b.total_amount IS NULL OR b.total_amount <= 0)
GROUP BY b.id, b.booking_code, b.status, b.total_amount;

-- 7. Check refund records missing original_payment_id / original_payment_ref attribution in metadata
-- Expected: Review any multi-payment booking rows (captured_count > 1) flagged here before refunding.
SELECT
  p.id AS refund_payment_id,
  p.booking_id,
  p.transaction_ref,
  p.amount,
  p.status,
  p.created_at,
  JSON_EXTRACT(p.metadata, '$.original_payment_id') AS orig_payment_id,
  JSON_EXTRACT(p.metadata, '$.original_payment_ref') AS orig_payment_ref,
  (
    SELECT COUNT(*)
    FROM tbl_payments cap
    WHERE cap.booking_id = p.booking_id
      AND cap.status IN ('captured', 'successful')
      AND COALESCE(cap.payment_method, '') <> 'refund'
  ) AS captured_payment_count_on_booking
FROM tbl_payments p
WHERE p.payment_method = 'refund'
  AND JSON_EXTRACT(p.metadata, '$.original_payment_id') IS NULL
  AND JSON_EXTRACT(p.metadata, '$.original_payment_ref') IS NULL
  AND JSON_EXTRACT(p.metadata, '$.originalPaymentRef') IS NULL;

-- 8. Check potential duplicate gateway refund identifiers inside metadata.gatewayRefundId
-- Expected: 0 rows returned. If non-zero: Manually reconcile and mark superseded lock rows before rollout.
SELECT
  JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.gatewayRefundId')) AS gateway_refund_id,
  COUNT(*) AS row_count,
  GROUP_CONCAT(CONCAT(id, ':', status, ':', amount) ORDER BY id) AS details
FROM tbl_payments
WHERE payment_method = 'refund'
  AND JSON_EXTRACT(metadata, '$.gatewayRefundId') IS NOT NULL
GROUP BY JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.gatewayRefundId'))
HAVING COUNT(*) > 1;

-- 9. Detect bookings where completed/pending refunds exceed gross captured payments
-- Expected: 0 rows returned.
SELECT
  b.id AS booking_id,
  b.booking_code,
  COALESCE(SUM(CASE WHEN COALESCE(p.payment_method, '') <> 'refund' AND p.status IN ('captured', 'successful') THEN p.amount ELSE 0 END), 0) AS gross_captured,
  COALESCE(SUM(CASE WHEN p.payment_method = 'refund' AND p.status = 'refunded' THEN p.amount ELSE 0 END), 0) AS completed_refunds,
  COALESCE(SUM(CASE WHEN p.payment_method = 'refund' AND p.status = 'pending' THEN p.amount ELSE 0 END), 0) AS pending_refunds
FROM tbl_bookings b
JOIN tbl_payments p ON p.booking_id = b.id
GROUP BY b.id, b.booking_code
HAVING (completed_refunds + pending_refunds) > (gross_captured + 0.01);
