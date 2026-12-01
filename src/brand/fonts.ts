// src/brand/fonts.ts — Canvas font readiness helper (BRANDGUIDELINE.md §6.1)

const DEFAULT_FONT_TIMEOUT_MS = 2000;

/**
 * Waits for self-hosted brand fonts ("Lilita One" and "Nunito") to finish
 * loading before Canvas draws text so step numbers and labels do not flash
 * in a fallback typeface.
 *
 * Resolves safely if `document` or `document.fonts` is unavailable, or if
 * loading exceeds `timeoutMs`.
 */
export async function waitForBrandFonts(
  timeoutMs: number = DEFAULT_FONT_TIMEOUT_MS,
): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document) || !document.fonts) {
    return;
  }

  const readyPromise = document.fonts.ready.then(
    () => undefined,
    () => undefined,
  );

  if (timeoutMs <= 0) {
    return readyPromise;
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, timeoutMs);
  });

  try {
    await Promise.race([readyPromise, timeoutPromise]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}
