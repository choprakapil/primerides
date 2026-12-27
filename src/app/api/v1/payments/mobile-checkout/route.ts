import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/server/db/client";
import { verifyMobileCheckoutToken } from "@/server/payments/mobile-checkout-token";

export const dynamic = "force-dynamic";

function escapeHtmlText(str: string): string {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * GET /api/v1/payments/mobile-checkout?token=<HMAC_TOKEN>
 * Self-contained Razorpay Checkout page for Mobile WebBrowser handoff.
 * Requires a valid 15-minute HMAC-signed checkoutToken bound to { orderId, bookingId, customerId }.
 */
export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token") || "";
  const payload = verifyMobileCheckoutToken(token);

  if (!payload) {
    return new NextResponse(
      `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Session Expired — PrimeRides</title></head><body style="margin:0;background:#090e1a;color:#fff;font-family:-apple-system,BlinkMacSystemFont,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:24px;text-align:center;"><div><h2 style="color:#f59e0b;margin:0 0 8px;">Checkout Link Expired</h2><p style="color:#cbd5e1;font-size:14px;">Please close this window and tap Pay Now again inside the PrimeRides app.</p></div></body></html>`,
      { status: 401, headers: { "Content-Type": "text/html; charset=utf-8" } }
    );
  }

  const [booking, payment] = await Promise.all([
    prisma.booking.findUnique({
      where: { id: payload.bookingId },
      include: { customer: true, car: true },
    }),
    prisma.payment.findFirst({
      where: { booking_id: payload.bookingId, transaction_ref: payload.orderId },
    }),
  ]);

  if (
    !booking ||
    booking.deleted_at ||
    !payment ||
    booking.customer_id !== payload.customerId ||
    booking.status === "cancelled" ||
    booking.status === "expired" ||
    payment.status !== "pending"
  ) {
    return new NextResponse(
      `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Order Not Found</title></head><body style="margin:0;background:#090e1a;color:#fff;font-family:-apple-system,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:24px;text-align:center;"><div><h2 style="color:#f59e0b;">Order Not Available</h2><p style="color:#cbd5e1;">This payment order is no longer active or already completed.</p></div></body></html>`,
      { status: 404, headers: { "Content-Type": "text/html; charset=utf-8" } }
    );
  }

  const keyId = process.env.RAZORPAY_KEY_ID || "";
  const amountPaise = Math.round(Number(payment.amount || 0) * 100);
  const carName = booking.car_name || booking.car?.name || "PrimeRides Vehicle";
  const customerName = booking.full_name || booking.customer?.full_name || "Customer";
  const customerPhone = booking.phone || booking.customer?.phone || "";
  const customerEmail = booking.email || booking.customer?.email || "";

  const configJson = JSON.stringify({
    keyId,
    orderId: payload.orderId,
    bookingId: payload.bookingId,
    bookingCode: booking.booking_code,
    amountPaise,
    amountInRupees: Number(payment.amount || 0),
    carName,
    customerName,
    customerPhone,
    customerEmail,
    checkoutToken: token,
  }).replace(/</g, "\\u003c");

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Pay ₹${Number(payment.amount || 0).toLocaleString("en-IN")} — PrimeRides</title>
  <script src="https://checkout.razorpay.com/v1/checkout.js"></script>
  <style>
    body { margin:0; background:#090e1a; color:#f8fafc; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif; display:flex; align-items:center; justify-content:center; min-height:100vh; padding:20px; }
    .card { width:100%; max-width:420px; background:#111827; border:1px solid rgba(197,155,39,0.4); border-radius:20px; padding:24px; text-align:center; box-shadow:0 20px 60px rgba(0,0,0,0.45); }
    .badge { display:inline-block; background:rgba(197,155,39,0.16); color:#f7d58b; border:1px solid rgba(197,155,39,0.4); border-radius:999px; font-size:11px; font-weight:700; padding:4px 12px; letter-spacing:0.06em; text-transform:uppercase; }
    h1 { font-size:20px; margin:14px 0 6px; color:#fff; }
    .amt { font-size:32px; font-weight:900; color:#f7d58b; margin:8px 0 14px; }
    p { font-size:13px; color:#94a3b8; line-height:1.5; margin:0 0 18px; }
    .btn { width:100%; border:0; border-radius:12px; padding:13px 16px; font-size:14px; font-weight:800; cursor:pointer; background:#c59b27; color:#090e1a; text-decoration:none; display:inline-block; box-sizing:border-box; }
    .status { margin-top:14px; font-size:13px; font-weight:600; min-height:20px; }
  </style>
</head>
<body>
  <div class="card">
    <span class="badge">PrimeRides Secure Checkout</span>
    <h1>${escapeHtmlText(carName)}</h1>
    <div style="font-size:12px;color:#cbd5e1;font-family:monospace;">${escapeHtmlText(booking.booking_code)}</div>
    <div class="amt">₹${Number(payment.amount || 0).toLocaleString("en-IN")}</div>
    <p id="msg">Opening Razorpay payment gateway...</p>
    <button id="payBtn" class="btn" onclick="openCheckout()">Pay Now with Razorpay</button>
    <div id="status" class="status"></div>
  </div>
  <script>
    const CFG = ${configJson};
    const msgEl = document.getElementById("msg");
    const statusEl = document.getElementById("status");
    const payBtn = document.getElementById("payBtn");

    async function verifyAndFinish(response) {
      payBtn.disabled = true;
      payBtn.textContent = "Verifying Payment...";
      statusEl.style.color = "#f7d58b";
      statusEl.textContent = "Securing transaction signature...";
      try {
        const res = await fetch("/api/v1/payments/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            bookingId: CFG.bookingId,
            razorpay_order_id: response.razorpay_order_id,
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_signature: response.razorpay_signature,
            checkoutToken: CFG.checkoutToken,
          }),
        });
        const json = await res.json();
        if (res.ok && json.success) {
          msgEl.textContent = "Payment verified! Returning to the PrimeRides app...";
          statusEl.style.color = "#34d399";
          statusEl.textContent = "✓ Transaction Captured";
          payBtn.textContent = "Return to PrimeRides App";
          payBtn.disabled = false;
          payBtn.onclick = function() { window.location.href = "primerides://account/payments"; };
          setTimeout(function() {
            window.location.href = "primerides://account/payments";
          }, 900);
        } else {
          throw new Error(json.error || "Payment verification failed.");
        }
      } catch (err) {
        statusEl.style.color = "#f87171";
        statusEl.textContent = err.message || "Verification failed.";
        payBtn.disabled = false;
        payBtn.textContent = "Retry Payment";
      }
    }

    function openCheckout() {
      if (typeof Razorpay === "undefined") {
        statusEl.style.color = "#f87171";
        statusEl.textContent = "Unable to load Razorpay SDK. Check your connection.";
        return;
      }
      const rzp = new Razorpay({
        key: CFG.keyId,
        amount: CFG.amountPaise,
        currency: "INR",
        name: "PrimeRides",
        description: CFG.carName + " (" + CFG.bookingCode + ")",
        order_id: CFG.orderId,
        prefill: {
          name: CFG.customerName,
          contact: CFG.customerPhone,
          email: CFG.customerEmail,
        },
        theme: { color: "#c59b27" },
        handler: verifyAndFinish,
        modal: {
          ondismiss: function() {
            msgEl.textContent = "Payment cancelled or paused. Tap Pay Now to try again.";
          }
        }
      });
      rzp.on("payment.failed", function(resp) {
        statusEl.style.color = "#f87171";
        statusEl.textContent = (resp && resp.error && resp.error.description) || "Payment failed.";
      });
      rzp.open();
    }

    window.addEventListener("load", function() {
      setTimeout(openCheckout, 250);
    });
  </script>
</body>
</html>`;

  return new NextResponse(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate",
    },
  });
}
