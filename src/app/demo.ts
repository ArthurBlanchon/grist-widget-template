import type { GristWidgetDemo } from "grist-widget-sdk"

/**
 * The tables of the demo page (`public/demo/`, rewritten by `pnpm demo
 * --save`) and of `pnpm demo`: put your widget's in their place. Invented
 * data only: the page is public.
 */
export const demo: GristWidgetDemo = {
  tables: {
    Tasks: {
      columns: {
        Title: "Text",
        Status: "Choice",
        Due: "Date",
        Owner: "Ref:People",
        Hours: "Numeric",
      },
      choices: { Status: ["To do", "Doing", "Done"] },
      choiceColors: {
        Status: {
          "To do": { fillColor: "#E8E8E8", textColor: "#262633" },
          Doing: { fillColor: "#FEE0A8", textColor: "#4A2F00" },
          Done: { fillColor: "#C9EFD3", textColor: "#0B3D1C" },
        },
      },
      formats: { Due: { dateFormat: "D MMM YYYY" } },
      rows: [
        {
          Title: "Book the hall",
          Status: "Done",
          Due: "2026-03-02",
          Owner: 1,
          Hours: 1,
        },
        {
          Title: "Invite the speakers",
          Status: "Doing",
          Due: "2026-03-09",
          Owner: 2,
          Hours: 4.5,
        },
        {
          Title: "Print the programme",
          Status: "To do",
          Due: "2026-03-20",
          Owner: 1,
          Hours: 2,
        },
        { Title: "Order lunch for forty", Status: "To do", Due: "2026-03-23" },
        { Title: "Thank the volunteers" },
      ],
    },
    People: {
      columns: { Name: "Text" },
      rows: [{ Name: "Ana Reyes" }, { Name: "Tom Becker" }],
    },
  },
}
