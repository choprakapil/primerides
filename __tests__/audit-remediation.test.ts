import { describe, it, expect, afterEach } from "vitest";
import { NextRequest } from "next/server";
import { GET as getAdminBlogs, POST as postAdminBlogs } from "@/app/api/v1/admin/blogs/route";
import { GET as getAdminFaqs, POST as postAdminFaqs } from "@/app/api/v1/admin/faqs/route";
import { getPolicyPageHref } from "@/types/siteSettings";
import { isGatewayRefundEligible } from "@/server/payments/razorpay";
import sitemap from "@/app/sitemap";

describe("Audit Remediation Regression Guards", () => {
  const originalEnv = process.env.NODE_ENV;

  afterEach(() => {
    (process.env as Record<string, string | undefined>).NODE_ENV = originalEnv;
  });

  it("Unauthenticated admin blogs/faqs requests return 401 instead of 500", async () => {
    const req = new NextRequest("http://localhost:3000/api/v1/admin/blogs");
    const [blogsGet, faqsGet] = await Promise.all([getAdminBlogs(req), getAdminFaqs(req)]);

    expect(blogsGet.status).toBe(401);
    expect(faqsGet.status).toBe(401);

    const postReq = new NextRequest("http://localhost:3000/api/v1/admin/faqs", {
      method: "POST",
      body: JSON.stringify({ question: "Test?", answer: "Answer." }),
    });
    const [blogsPost, faqsPost] = await Promise.all([postAdminBlogs(postReq), postAdminFaqs(postReq)]);
    expect(blogsPost.status).toBe(401);
    expect(faqsPost.status).toBe(401);
  });

  it("Policy href mapping and sitemap never emit dead 404 fallback paths", async () => {
    expect(getPolicyPageHref("privacy")).toBe("/privacy");
    expect(getPolicyPageHref("privacy-policy")).toBe("/privacy");
    expect(getPolicyPageHref("terms")).toBe("/terms");
    expect(getPolicyPageHref("terms-and-conditions")).toBe("/terms");
    expect(getPolicyPageHref("refund-cancellation-policy")).toBe("/policy/refund-cancellation-policy");

    const entries = await sitemap();
    const urls = entries.map((e) => e.url);
    expect(urls.some((u) => u.endsWith("/privacy-policy"))).toBe(false);
    expect(urls.some((u) => u.endsWith("/terms-and-conditions"))).toBe(false);
    expect(urls.some((u) => /\/refund-cancellation-policy$/.test(u) && !u.includes("/policy/"))).toBe(false);
  });

  it("Gateway refund simulator is allowed in test/dev and strictly blocked in production", () => {
    (process.env as Record<string, string | undefined>).NODE_ENV = "test";
    expect(isGatewayRefundEligible("razorpay", "pay_sim_123")).toBe(true);
    expect(isGatewayRefundEligible("razorpay", "pay_test_123")).toBe(true);

    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    expect(isGatewayRefundEligible("razorpay", "pay_sim_123")).toBe(false);
    expect(isGatewayRefundEligible("razorpay", "pay_test_123")).toBe(false);
    expect(isGatewayRefundEligible("razorpay", "pay_LiveRealId123")).toBe(true);
  });
});
