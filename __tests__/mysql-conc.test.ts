import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { PrismaClient } from "@prisma/client";
import {
  lockBookingAndReadPayments,
  lockBookingForUpdate,
} from "@/server/payments/transaction-locks";

/**
 * Phase 3G [MYSQL-CONC] harness — REAL dual-connection InnoDB tests against
 * the isolated ephemeral instance created by mysql-conc/setup.sh.
 *
 * Safety: this suite runs ONLY when MYSQL_CONC_URL is explicitly set, and
 * refuses any URL that is not the harness (…conc_harness on :33307). It
 * never uses the app's DATABASE_URL/dev database. Raw SQL only (synthetic
 * schema in mysql-conc/schema.sql).
 */
const CONC_URL = process.env.MYSQL_CONC_URL;
const enabled = Boolean(CONC_URL);

export function assertHarnessUrl(url: string) {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(
      "[MYSQL-CONC] refusing to run: MYSQL_CONC_URL must be a valid URL for the isolated harness"
    );
  }
  const database = parsed.pathname.replace(/^\/+/, "");
  if (
    !["mysql:", "mysql2:"].includes(parsed.protocol) ||
    !["127.0.0.1", "localhost"].includes(parsed.hostname) ||
    parsed.port !== "33307" ||
    database !== "conc_harness" ||
    parsed.searchParams.size !== 0 ||
    parsed.hash
  ) {
    throw new Error(
      "[MYSQL-CONC] refusing to run: MYSQL_CONC_URL must target localhost:33307/conc_harness without redirecting parameters"
    );
  }
}

describe("MYSQL-CONC harness URL guard", () => {
  it.each([
    "mysql://user:pass@127.0.0.1:33307/conc_harness",
    "mysql://user:pass@localhost:33307/conc_harness",
  ])("accepts %s", (url) => {
    expect(() => assertHarnessUrl(url)).not.toThrow();
  });

  it.each([
    "not a url",
    "mysql://user:pass@attacker.example:33307/conc_harness",
    "mysql://user:pass@conc_harness.attacker.example:33307/conc_harness",
    "mysql://user:pass@127.0.0.1:3306/conc_harness",
    "mysql://user:pass@127.0.0.1:33307/other_db",
    "mysql://user:pass@127.0.0.1:33307/conc_harness?sslaccept=strict",
    "mysql://user:pass@127.0.0.1:33307/conc_harness#redirect",
  ])("rejects unsafe URL %s", (url) => {
    expect(() => assertHarnessUrl(url)).toThrow();
  });
});

function deferred<T = void>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((res) => { resolve = res; });
  return { promise, resolve };
}

const RUN = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;

describe.skipIf(!enabled)("[MYSQL-CONC] real MySQL concurrency (isolated harness)", () => {
  let clientA: PrismaClient;
  let clientB: PrismaClient;
  let clientLock: PrismaClient; // single-connection client for lock-timeout test

  const withLimit = (limit: number) =>
    `${CONC_URL}${CONC_URL!.includes("?") ? "&" : "?"}connection_limit=${limit}`;

  beforeAll(async () => {
    assertHarnessUrl(CONC_URL!);
    clientA = new PrismaClient({ datasources: { db: { url: withLimit(2) } } });
    clientB = new PrismaClient({ datasources: { db: { url: withLimit(2) } } });
    clientLock = new PrismaClient({ datasources: { db: { url: withLimit(1) } } });
    await clientA.$connect();
    await clientB.$connect();
    await clientLock.$connect();
    // WS1 Slice 1 extension (also in schema.sql for fresh setups).
    await clientA.$executeRaw`CREATE TABLE IF NOT EXISTS audit_logs (
      id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
      actor_id INT NULL,
      actor_type VARCHAR(50) NOT NULL DEFAULT 'admin',
      action VARCHAR(100) NOT NULL,
      entity VARCHAR(100) NOT NULL,
      entity_id INT NULL,
      after_state JSON NULL
    ) ENGINE=InnoDB`;
  }, 30000);

  afterAll(async () => {
    await clientA?.$disconnect();
    await clientB?.$disconnect();
    await clientLock?.$disconnect();
  });

  async function insertBooking(status = "pending", customerId: number | null = 42) {
    await clientA.$executeRaw`INSERT INTO bookings (status, customer_id, total_amount) VALUES (${status}, ${customerId}, 1000)`;
    const rows: any[] = await clientA.$queryRaw`SELECT LAST_INSERT_ID() as id`;
    return Number(rows[0].id);
  }

  async function readStatus(id: number) {
    const rows: any[] = await clientB.$queryRaw`SELECT status FROM bookings WHERE id = ${id}`;
    return rows[0]?.status as string;
  }

  async function insertApplicationBooking(status = "confirmed") {
    await clientA.$executeRaw`
      INSERT INTO tbl_bookings
        (booking_code, full_name, phone, start_date, end_date, total_amount, status)
      VALUES
        (${`PC-${String(RUN).slice(-12)}-${Math.random().toString(36).slice(2, 5)}`},
         'Concurrency User', '9999999999', NOW(), DATE_ADD(NOW(), INTERVAL 1 DAY), 1000, ${status})
    `;
    const rows: any[] = await clientA.$queryRaw`SELECT LAST_INSERT_ID() AS id`;
    return Number(rows[0].id);
  }

  async function readApplicationBooking(id: number) {
    const rows: any[] = await clientB.$queryRaw`
      SELECT status FROM tbl_bookings WHERE id = ${id}
    `;
    return rows[0]?.status as string;
  }

  it("conditional claim: exactly one of two competing connections wins", async () => {
    const id = await insertBooking("pending");
    const claim = (client: PrismaClient) =>
      client.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM bookings WHERE id = ${id} FOR UPDATE`;
        const n = await tx.$executeRaw`UPDATE bookings SET status = 'confirmed' WHERE id = ${id} AND status = 'pending'`;
        return n;
      }, { maxWait: 10000, timeout: 30000 });

    const results = await Promise.all([claim(clientA), claim(clientB)]);
    expect(results.sort()).toEqual([0, 1]);
    expect(await readStatus(id)).toBe("confirmed");
  }, 30000);

  it("reset-token single-use: exactly one concurrent consumer succeeds", async () => {
    const tokenHash = `hash-race-${RUN}`;
    await clientA.$executeRaw`INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES (9, ${tokenHash}, DATE_ADD(NOW(), INTERVAL 1 HOUR))`;
    const rows: any[] = await clientA.$queryRaw`SELECT id FROM password_reset_tokens WHERE token_hash = ${tokenHash}`;
    const tokenId = Number(rows[0].id);

    const consume = (client: PrismaClient) =>
      client.$transaction(async (tx) => {
        const n = await tx.$executeRaw`UPDATE password_reset_tokens SET used_at = NOW() WHERE id = ${tokenId} AND used_at IS NULL`;
        return n;
      }, { maxWait: 10000, timeout: 30000 });

    const results = await Promise.all([consume(clientA), consume(clientB)]);
    expect(results.sort()).toEqual([0, 1]);
    const after: any[] = await clientB.$queryRaw`SELECT used_at FROM password_reset_tokens WHERE id = ${tokenId}`;
    expect(after[0].used_at).toBeTruthy();
  }, 30000);

  it("duplicate payment reference: exactly one insert succeeds (unique constraint)", async () => {
    const bookingId = await insertBooking("confirmed");
    const dupRef = `pay_DUP_${RUN}`;
    const insert = (client: PrismaClient) =>
      client.$executeRaw`INSERT INTO payments (booking_id, transaction_ref, status, amount) VALUES (${bookingId}, ${dupRef}, 'captured', 100)`;

    const settled = await Promise.allSettled([insert(clientA), insert(clientB)]);
    const fulfilled = settled.filter((s) => s.status === "fulfilled");
    const rejected = settled.filter((s) => s.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    const rows: any[] = await clientB.$queryRaw`SELECT COUNT(*) as c FROM payments WHERE transaction_ref = ${dupRef}`;
    expect(Number(rows[0].c)).toBe(1);
  }, 30000);

  it("rollback: failed transaction leaves no partial writes", async () => {
    const id = await insertBooking("pending");
    await expect(
      clientA.$transaction(async (tx) => {
        await tx.$executeRaw`UPDATE bookings SET status = 'confirmed' WHERE id = ${id}`;
        await tx.$executeRaw`INSERT INTO payments (booking_id, transaction_ref, status, amount) VALUES (${id}, ${`pay_ROLLBACK_${RUN}`}, 'captured', 100)`;
        throw new Error("simulated failure");
      }, { maxWait: 10000, timeout: 30000 })
    ).rejects.toThrow("simulated failure");

    expect(await readStatus(id)).toBe("pending");
    const rows: any[] = await clientB.$queryRaw`SELECT COUNT(*) as c FROM payments WHERE transaction_ref = ${`pay_ROLLBACK_${RUN}`}`;
    expect(Number(rows[0].c)).toBe(0);
  }, 30000);

  it("fail-closed lock: contender times out loudly instead of silently succeeding", async () => {
    const id = await insertBooking("confirmed");
    await clientLock.$executeRaw`SET SESSION innodb_lock_wait_timeout = 1`;

    const acquired = deferred();
    const release = deferred();
    const holder = clientA.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM bookings WHERE id = ${id} FOR UPDATE`;
      acquired.resolve();
      await release.promise;
      return "holder-done";
    }, { maxWait: 10000, timeout: 30000 });

    await acquired.promise;
    const contender = clientLock.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM bookings WHERE id = ${id} FOR UPDATE`;
      return "contender-acquired";
    }, { maxWait: 10000, timeout: 30000 });

    await expect(contender).rejects.toThrow();
    release.resolve();
    await expect(holder).resolves.toBe("holder-done");
    expect(await readStatus(id)).toBe("confirmed");
  }, 30000);

  it("audit atomicity: booking+audit commit together; failure leaves neither", async () => {
    const id = await insertBooking("confirmed");
    await clientA.$transaction(async (tx) => {
      await tx.$executeRaw`UPDATE bookings SET status = 'active' WHERE id = ${id}`;
      await tx.$executeRaw`INSERT INTO audit_logs (actor_id, actor_type, action, entity, entity_id) VALUES (NULL, 'customer', 'PAYMENT_CAPTURED', 'Booking', ${id})`;
    }, { maxWait: 10000, timeout: 30000 });
    expect(await readStatus(id)).toBe("active");
    const okRows: any[] = await clientB.$queryRaw`SELECT actor_id FROM audit_logs WHERE entity_id = ${id} AND action = 'PAYMENT_CAPTURED'`;
    expect(okRows).toHaveLength(1);
    expect(okRows[0].actor_id).toBeNull();

    const id2 = await insertBooking("confirmed");
    await expect(
      clientA.$transaction(async (tx) => {
        await tx.$executeRaw`UPDATE bookings SET status = 'active' WHERE id = ${id2}`;
        await tx.$executeRaw`INSERT INTO audit_logs (actor_id, actor_type, action, entity, entity_id) VALUES (NULL, 'system', 'PAYMENT_CAPTURED', 'Booking', ${id2})`;
        throw new Error("simulated failure");
      }, { maxWait: 10000, timeout: 30000 })
    ).rejects.toThrow("simulated failure");
    expect(await readStatus(id2)).toBe("confirmed");
    const absent: any[] = await clientB.$queryRaw`SELECT id FROM audit_logs WHERE entity_id = ${id2}`;
    expect(absent).toHaveLength(0);
  }, 30000);

  it("lock failure leaves no writes: contender aborts before any mutation", async () => {
    const id = await insertBooking("confirmed");
    const ref = `pay_LOCKFAIL_${RUN}`;
    await clientLock.$executeRaw`SET SESSION innodb_lock_wait_timeout = 1`;
    const acquired = deferred();
    const release = deferred();
    const holder = clientA.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM bookings WHERE id = ${id} FOR UPDATE`;
      acquired.resolve();
      await release.promise;
    }, { maxWait: 10000, timeout: 30000 });
    await acquired.promise;

    await expect(
      clientLock.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM bookings WHERE id = ${id} FOR UPDATE`;
        await tx.$executeRaw`INSERT INTO payments (booking_id, transaction_ref, status, amount) VALUES (${id}, ${ref}, 'captured', 100)`;
        await tx.$executeRaw`UPDATE bookings SET status = 'active' WHERE id = ${id}`;
      }, { maxWait: 10000, timeout: 30000 })
    ).rejects.toThrow();

    release.resolve();
    await holder;
    expect(await readStatus(id)).toBe("confirmed");
    const rows: any[] = await clientB.$queryRaw`SELECT COUNT(*) as c FROM payments WHERE transaction_ref = ${ref}`;
    expect(Number(rows[0].c)).toBe(0);
  }, 30000);

  it("capture claim race: exactly one settles a pending_verification payment", async () => {
    const bookingId = await insertBooking("confirmed");
    const ref = `pay_CAPTURE_${RUN}`;
    await clientA.$executeRaw`INSERT INTO payments (booking_id, transaction_ref, status, amount) VALUES (${bookingId}, ${ref}, 'pending_verification', 1000)`;
    const rows: any[] = await clientA.$queryRaw`SELECT id FROM payments WHERE transaction_ref = ${ref}`;
    const paymentId = Number(rows[0].id);

    const capture = (client: PrismaClient) =>
      client.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM bookings WHERE id = ${bookingId} FOR UPDATE`;
        return tx.$executeRaw`UPDATE payments SET status = 'captured' WHERE id = ${paymentId} AND status = 'pending_verification'`;
      }, { maxWait: 10000, timeout: 30000 });

    const results = await Promise.all([capture(clientA), capture(clientB)]);
    expect(results.sort()).toEqual([0, 1]);
    const after: any[] = await clientB.$queryRaw`SELECT status FROM payments WHERE id = ${paymentId}`;
    expect(after[0].status).toBe("captured");
  }, 30000);

  it("reproducibility: single-winner invariant holds across 5 fresh races", async () => {
    for (let round = 0; round < 5; round++) {
      const id = await insertBooking("pending");
      const claim = (client: PrismaClient) =>
        client.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT id FROM bookings WHERE id = ${id} FOR UPDATE`;
          return tx.$executeRaw`UPDATE bookings SET status = 'active' WHERE id = ${id} AND status = 'pending'`;
        }, { maxWait: 10000, timeout: 30000 });
      const results = await Promise.all([claim(clientA), claim(clientB)]);
      expect(results.sort(), `round ${round}`).toEqual([0, 1]);
      expect(await readStatus(id), `round ${round}`).toBe("active");
    }
  }, 60000);

  it("application lock primitive fails closed for payment verification/order/refund/settlement writes", async () => {
    const operations = [
      { name: "payment verification", lock: lockBookingAndReadPayments },
      { name: "payment order creation", lock: lockBookingForUpdate },
      { name: "admin refund", lock: lockBookingForUpdate },
      { name: "booking settlement", lock: lockBookingForUpdate },
    ];

    for (const [index, operation] of operations.entries()) {
      const id = await insertApplicationBooking();
      await clientLock.$executeRaw`SET SESSION innodb_lock_wait_timeout = 1`;
      const acquired = deferred();
      const release = deferred();

      const holder = clientA.$transaction(async (tx) => {
        await lockBookingForUpdate(tx, id);
        acquired.resolve();
        await release.promise;
      }, { maxWait: 10000, timeout: 30000 });
      await acquired.promise;

      const failedOperation = clientLock.$transaction(async (tx) => {
        if (operation.name === "payment verification") {
          await operation.lock(tx, id);
        } else {
          await operation.lock(tx, id);
        }
        await tx.$executeRaw`
          INSERT INTO tbl_payments
            (booking_id, transaction_ref, amount, status, payment_method)
          VALUES (${id}, ${`app-lock-fail-${RUN}-${index}`}, 100, 'captured', 'card')
        `;
        await tx.$executeRaw`
          INSERT INTO audit_logs
            (actor_id, actor_type, action, entity, entity_id)
          VALUES (77, 'admin', 'APPLICATION_LOCK_WRITE', 'Booking', ${id})
        `;
        return "success";
      }, { maxWait: 10000, timeout: 30000 });

      await expect(failedOperation).rejects.toThrow();
      release.resolve();
      await expect(holder).resolves.toBeUndefined();
      expect(await readApplicationBooking(id)).toBe("confirmed");
      const paymentRows: any[] = await clientB.$queryRaw`
        SELECT id FROM tbl_payments WHERE booking_id = ${id}
      `;
      const auditRows: any[] = await clientB.$queryRaw`
        SELECT id FROM audit_logs WHERE entity = 'Booking' AND entity_id = ${id}
      `;
      expect(paymentRows).toHaveLength(0);
      expect(auditRows).toHaveLength(0);
    }
  }, 60000);

  it("application verification primitive reads fresh payments and rolls back payment/audit writes atomically", async () => {
    const id = await insertApplicationBooking();
    await clientA.$executeRaw`
      INSERT INTO tbl_payments
        (booking_id, transaction_ref, amount, status, payment_method)
      VALUES (${id}, ${`app-verify-read-${RUN}`}, 100, 'pending', 'razorpay')
    `;

    await expect(
      clientA.$transaction(async (tx) => {
        const payments = await lockBookingAndReadPayments(tx, id);
        expect(payments).toHaveLength(1);
        await tx.$executeRaw`UPDATE tbl_bookings SET status = 'confirmed' WHERE id = ${id}`;
        await tx.$executeRaw`
          INSERT INTO tbl_payments
            (booking_id, transaction_ref, amount, status, payment_method)
          VALUES (${id}, ${`app-verify-write-${RUN}`}, 100, 'captured', 'razorpay')
        `;
        await tx.$executeRaw`
          INSERT INTO audit_logs
            (actor_id, actor_type, action, entity, entity_id)
          VALUES (77, 'admin', 'APPLICATION_VERIFICATION_CAPTURED', 'Booking', ${id})
        `;
        throw new Error("simulated application failure");
      }, { maxWait: 10000, timeout: 30000 })
    ).rejects.toThrow("simulated application failure");

    const paymentRows: any[] = await clientB.$queryRaw`
      SELECT transaction_ref FROM tbl_payments WHERE booking_id = ${id}
    `;
    expect(paymentRows).toHaveLength(1);
    expect(paymentRows[0].transaction_ref).toBe(`app-verify-read-${RUN}`);
    const auditRows: any[] = await clientB.$queryRaw`
      SELECT id FROM audit_logs
      WHERE entity = 'Booking' AND entity_id = ${id} AND action = 'APPLICATION_VERIFICATION_CAPTURED'
    `;
    expect(auditRows).toHaveLength(0);
  }, 30000);
});
