---
title: Grist Widget Template
access: full
---

# Grist Widget Template

The widget's contract, written before its code: change this file first, then
the tests it names, then the code. `pnpm spec` checks that the three still
agree.

## Job

Someone working through a list of tasks marks the selected one done without
leaving the page that shows it.

## Columns

| Column | Type | Required | Use                                            |
| ------ | ---- | -------- | ---------------------------------------------- |
| Title  | Text | yes      | The task's name, shown as the heading          |
| Done   | Bool | yes      | Whether the task is done; the button writes it |

## Access

`full`: the button writes the row's Done.

## Acceptance criteria

- **AC-1** Given a selected task, its title is shown.
- **AC-2** Given a click on "Mark as done", the row's Done is written in
  Grist, and the button offers to mark it as not done.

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

## Out of scope

- Adding or deleting a task.
