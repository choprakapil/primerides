import * as notifications from "@/server/notifications";

/**
 * Safely invokes a notification workflow asynchronously without interrupting
 * the caller's HTTP response or breaking partial Vitest module mocks.
 */
export function dispatchNotificationSafe(fnName: string, payload: unknown): void {
  try {
    const fn = (notifications as Record<string, unknown>)[fnName];
    if (typeof fn === "function") {
      Promise.resolve((fn as (arg: unknown) => Promise<unknown>)(payload)).catch((err) => {
        console.error(`[Notification:${fnName}] Failed to dispatch:`, err);
      });
    }
  } catch {
    // Graceful no-op when a test suite mocks @/server/notifications partially
  }
}
