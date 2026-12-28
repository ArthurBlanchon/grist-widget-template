/** The tables the tests run on: put your widget's in their place, with a cell that is empty, one that is hidden from the reader and one its column doesn't take. */
export const document = {
  generatedAt: "2026-01-01T00:00:00Z",
  tables: {
    Tasks: {
      columns: {
        Title: { type: "Text" },
        Status: {
          type: "Choice",
          widgetOptions: { choices: ["To do", "Doing", "Done"] },
        },
        Hours: { type: "Numeric" },
      },
      rows: [
        { id: 1, Title: "Buy milk", Status: "To do", Hours: 1.5 },
        { id: 2, Title: "Call the plumber", Status: "", Hours: null },
        { id: 3, Title: ["C"], Status: ["C"], Hours: ["C"] },
        { id: 4, Title: "Paint the hall", Status: "Doing", Hours: "a day" },
      ],
    },
  },
}
