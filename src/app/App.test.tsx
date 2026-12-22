/**
 * The widget's behaviour, against an emulated Grist: `renderWithGrist` runs
 * it as `mountGristWidget()` does inside Grist, with a table built from the
 * declared columns, mapped, and seeded with `rows` (typed as the widget reads
 * them). No browser, no real Grist document. Copy this pattern for new tests.
 *
 * Each test is named for the acceptance criterion of SPEC.md it proves:
 * `pnpm spec` checks that every criterion has one.
 */
import "@testing-library/jest-dom/vitest"
import { afterEach, expect, it } from "vitest"
import type { GristWidgetDemo } from "grist-widget-sdk"
import {
  cleanup,
  expectVolume,
  fireEvent,
  renderWithGrist,
  screen,
  VOLUME_TIMEOUT_MS,
  waitFor,
} from "grist-widget-sdk/emulator/testing"

import App, { widget } from "./App"

// Not using vitest's `globals: true` (see vite.config.ts), so Testing
// Library's automatic cleanup never registers itself: do it here.
afterEach(() => cleanup())

it("AC-1 shows the selected task", async () => {
  renderWithGrist(<App />, {
    widget,
    rows: [{ Title: "Buy milk", Done: false }],
  })
  expect(
    await screen.findByRole("heading", { name: "Buy milk" })
  ).toBeInTheDocument()
})

it("AC-2 marks it done in Grist", async () => {
  const { emulator } = renderWithGrist(<App />, {
    widget,
    rows: [{ Title: "Buy milk", Done: false }],
  })
  fireEvent.click(await screen.findByRole("button", { name: "Mark as done" }))
  await waitFor(() =>
    expect(emulator.state.tables.get("Table1")!.rows[0]).toMatchObject({
      Done: true,
    })
  )
  expect(
    await screen.findByRole("button", { name: "Mark as not done" })
  ).toBeInTheDocument()
})

// The table the widget is given at volume: these rows, repeated to 5,000.
const tasks: GristWidgetDemo = {
  tables: {
    Tasks: {
      columns: { Title: "Text", Done: "Bool" },
      rows: [
        { Title: "Buy milk", Done: false },
        { Title: "Call the plumber", Done: true },
      ],
    },
  },
}

it(
  "AC-volume renders 5,000 rows within the DOM budget",
  () => expectVolume(<App />, widget, tasks),
  VOLUME_TIMEOUT_MS
)
