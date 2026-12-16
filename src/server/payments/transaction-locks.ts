import type { Prisma } from "@prisma/client";

type TransactionClient = Pick<Prisma.TransactionClient, "$queryRaw">;
type PaymentTransactionClient = Pick<Prisma.TransactionClient, "$queryRaw" | "payment">;

/**
 * Acquires the mandatory booking lock used by payment and settlement
 * transactions. Any database capability or lock failure rejects the
 * surrounding transaction.
 */
export async function lockBookingForUpdate(
  tx: TransactionClient,
  bookingId: number
): Promise<void> {
  await tx.$queryRaw`SELECT id FROM tbl_bookings WHERE id = ${bookingId} FOR UPDATE`;
}

/**
 * Verification needs the booking lock and a fresh payment read as one
 * application primitive. The caller's transaction owns both operations.
 */
export async function lockBookingAndReadPayments(
  tx: PaymentTransactionClient,
  bookingId: number
) {
  await lockBookingForUpdate(tx, bookingId);
  return tx.payment.findMany({ where: { booking_id: bookingId } });
}
