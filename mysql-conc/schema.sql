-- Phase 3G synthetic concurrency schema (isolated harness ONLY).
-- Mirrors the transaction patterns of the real schema (tbl_bookings,
-- tbl_payments, tbl_password_reset_tokens) reduced to the columns the
-- [MYSQL-CONC] tests exercise. This is NOT a project migration and must
-- never be applied to any pre-existing database.

CREATE DATABASE IF NOT EXISTS conc_harness
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

USE conc_harness;

DROP TABLE IF EXISTS payments;
DROP TABLE IF EXISTS password_reset_tokens;
DROP TABLE IF EXISTS bookings;
DROP TABLE IF EXISTS tbl_payments;
DROP TABLE IF EXISTS tbl_bookings;

CREATE TABLE bookings (
  id INT NOT NULL AUTO_INCREMENT,
  status VARCHAR(32) NOT NULL DEFAULT 'pending',
  customer_id INT NULL,
  total_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  deleted_at DATETIME NULL,
  PRIMARY KEY (id),
  KEY idx_bookings_status (status)
) ENGINE=InnoDB;

CREATE TABLE payments (
  id INT NOT NULL AUTO_INCREMENT,
  booking_id INT NULL,
  transaction_ref VARCHAR(255) NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'pending',
  amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uq_payments_transaction_ref (transaction_ref),
  KEY idx_payments_booking (booking_id)
) ENGINE=InnoDB;

CREATE TABLE audit_logs (
  id INT NOT NULL AUTO_INCREMENT,
  actor_id INT NULL,
  actor_type VARCHAR(50) NOT NULL DEFAULT 'admin',
  action VARCHAR(100) NOT NULL,
  entity VARCHAR(100) NOT NULL,
  entity_id INT NULL,
  after_state JSON NULL,
  PRIMARY KEY (id)
) ENGINE=InnoDB;

-- Minimal project-mapped tables used by the application transaction-lock
-- primitives. These are synthetic and intentionally separate from the
-- reduced generic tables above.
CREATE TABLE tbl_bookings (
  id INT NOT NULL AUTO_INCREMENT,
  booking_code VARCHAR(30) NOT NULL,
  customer_id INT NULL,
  full_name VARCHAR(255) NOT NULL,
  phone VARCHAR(20) NOT NULL,
  start_date DATETIME NOT NULL,
  end_date DATETIME NOT NULL,
  total_amount DECIMAL(10,2) NULL,
  status VARCHAR(50) NOT NULL DEFAULT 'pending',
  source VARCHAR(50) NOT NULL DEFAULT 'web',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleted_at DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_tbl_bookings_code (booking_code)
) ENGINE=InnoDB;

CREATE TABLE tbl_payments (
  id INT NOT NULL AUTO_INCREMENT,
  booking_id INT NOT NULL,
  transaction_ref VARCHAR(150) NOT NULL,
  gateway VARCHAR(50) NOT NULL DEFAULT 'razorpay',
  amount DECIMAL(10,2) NOT NULL,
  currency VARCHAR(10) NOT NULL DEFAULT 'INR',
  status VARCHAR(50) NOT NULL DEFAULT 'pending',
  payment_method VARCHAR(50) NULL,
  metadata JSON NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_tbl_payments_ref (transaction_ref),
  KEY idx_tbl_payments_booking (booking_id)
) ENGINE=InnoDB;

CREATE TABLE password_reset_tokens (
  id INT NOT NULL AUTO_INCREMENT,
  user_id INT NOT NULL,
  token_hash VARCHAR(64) NOT NULL,
  expires_at DATETIME NOT NULL,
  used_at DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_reset_token_hash (token_hash)
) ENGINE=InnoDB;
