---
title: Grist Widget Template
access: full
csp: connect-src grist; object-src blob:
---

# Grist Widget Template

The widget's contract, written before its code: change this file first, then
the tests it names, then the code. `pnpm spec` checks that the three still
agree.

## Job

Someone reads the rows of a table and opens one to change it.

## Columns

None is declared: the widget reads the table's own, by their id.

## Access

`full`: the form writes the row. `csp` lets it show and add a table's
attachments, which are on the document's Grist server: remove the line if the
widget has no form, or no attachments.

## Acceptance criteria

- **AC-1** Given a table, each row is shown with its first columns.
- **AC-2** Given a click on a row, its form opens, and Save writes in Grist
  what was changed.
- **AC-3** Given a search, only the rows that hold the text in any column are
  shown, whatever its case and accents; given a Choice or Choice List column,
  "Filter by" offers its values. Both are the person's own, kept in their
  browser, never in the widget's options.

## Standard criteria

What a widget should hold whatever it does. Keep the ones this widget
answers for, and remove the others: `pnpm spec` holds it to those listed.

- **AC-volume** Given 5,000 rows, the widget renders them with at most 3,000
  DOM nodes.
- **AC-keyboard** Tab reaches the widget's controls without getting stuck.
- **AC-narrow** At 320 px wide, nothing overflows sideways.
- **AC-readonly** In a document open read-only, the widget renders and
  writes nothing.

A test proves AC-volume. The other three are proved in a real Grist:
`pnpm exec create-grist-widget check --standard` (Docker).
