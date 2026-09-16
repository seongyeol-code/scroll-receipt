# B: Receipt sharing update

Based on A's contract v1 and modern minimal styling.

- Categories: up to 5 rows. If more than 5 exist, keep the first 4 (backend descending order), then calculate the remainder using contract 4.2: total minus shown. Display the aggregate as `그 외`, distinct from the actual DB `기타` category. All original `name_ko` values are preserved.
- PNG: the new `ReceiptDownload` client component captures only `#sample-receipt` with html-to-image. It expands channel details in an offscreen clone, excludes marked actions, waits for fonts, and exports at 420 CSS pixels / 2x resolution. The live card is not changed. Loading, duplicate-click protection and retryable errors are included. No upload or external sharing service is used.
- Empty state: `/preview/receipt/empty` uses A's `emptyReceipt`. It hides meaningless zero percentages and offers a link to instructions. The actual upload route remains C's responsibility.
- The previous `/preview/receipt` path redirects to the current landing receipt.
- Longest-session highlight says first-to-last record interval, not actual viewing time. A zero-length session remains 0 minutes.
- Unknown contract versions display a fallback instead of reading incompatible fields.

Validation: 94-video / 10-category input becomes 5 rows with 94 videos and 100%; original category names and input are preserved. Desktop/mobile exports are both 840 px wide and include expanded channel data. Empty-state navigation and export error recovery tested in Edge/Chromium. Safari and physical mobile devices still need team QA.

Current landing uses the real 94-video dataset (A's 2026-09-13 watch history, hardcoded in `src/lib/receipt/sample.ts`). No backend sample or schema was replaced.
