/**
 * The widget's behaviour, against an emulated Grist: `renderWithGrist` runs
 * it as `mountGristWidget()` does inside Grist, on the tables of
 * `document.ts`. No browser, no real Grist document. Copy this pattern for
 * new tests.
 *
 * Each test is named for the acceptance criterion of SPEC.md it proves:
 * `pnpm spec` checks that every criterion has one.
 */
import "@testing-library/jest-dom/vitest"
import { afterEach, expect, it } from "vitest"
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
import { demo } from "./demo"
import { document } from "./document"

// Not using vitest's `globals: true` (see vite.config.ts), so Testing
// Library's automatic cleanup never registers itself: do it here.
afterEach(() => cleanup())

const setup = () =>
  renderWithGrist(<App />, {
    widget,
    emulator: { document, widgetInteraction: { access_level: "full" } },
  })

it("AC-1 shows each row, one with a hidden cell included", async () => {
  setup()
  expect(await screen.findByText("Buy milk")).toBeInTheDocument()
  expect(screen.getByText("a day")).toBeInTheDocument()
  expect(screen.getAllByText("Hidden")).toHaveLength(3)
})

it("AC-2 changes a row in its form", async () => {
  const { emulator } = setup()
  fireEvent.click(await screen.findByText("Buy milk"))
  fireEvent.change(await screen.findByLabelText("Title"), {
    target: { value: "Buy oat milk" },
  })
  fireEvent.click(screen.getByRole("button", { name: "Save" }))
  await waitFor(() =>
    expect(emulator.state.tables.get("Tasks")!.rows[0]).toMatchObject({
      Title: "Buy oat milk",
      Hours: 1.5,
    })
  )
})

it(
  "AC-volume renders 5,000 rows within the DOM budget",
  () => expectVolume(<App />, widget, demo),
  VOLUME_TIMEOUT_MS
)
