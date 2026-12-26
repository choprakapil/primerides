/**
 * Reliable back helper across modals, deep links, and tab transitions.
 */
export function safeBack(
  router: { canGoBack?: () => boolean; back: () => void; replace: (href: any) => void },
  fallback: string = "/(tabs)"
) {
  if (typeof router.canGoBack === "function" && router.canGoBack()) {
    router.back();
  } else {
    router.replace(fallback as any);
  }
}
