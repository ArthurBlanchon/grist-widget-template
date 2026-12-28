/**
 * Smoke test: the widget renders inside an emulated Grist, mounted as
 * `main.tsx` mounts it, on the tables of `document.ts`.
 *
 * It asks nothing of what the widget shows, so it stays valid as the widget
 * changes, and it improves with each SDK release. `.github/workflows/ci.yml` runs it
 * on every pull request, Dependabot's `grist-widget-sdk` updates included:
 * an SDK release that breaks this widget turns that PR red before the merge.
 *
 * It is the widget's own file: a widget using a browser API jsdom lacks
 * (WebGL, say) stubs it here, with `vi.mock`. Widget-specific assertions go
 * in their own tests (see `App.test.tsx`).
 */
import { it } from "vitest"
import { smokeTestWidget } from "grist-widget-sdk/emulator/testing"

import * as entry from "./App"
import { document } from "./document"

it("renders inside Grist", () => smokeTestWidget(entry, { document }))
