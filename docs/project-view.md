# The project view

A canvas app is one part of a project: the lists it keeps its data in and the flows that work on them are the others. **Project** in the toolbar opens all three side by side with the running app. It reads files. It does not sign in to Microsoft 365 and changes nothing there.

- **Data**: every list with its columns and the rows the app has now, and a map of which lists hold the same value.
- **Flows**: every flow step by step, what starts it, and which lists it reads and writes. **Run this flow** runs it on the app's rows and shows what it changed and which messages it would send.
- **Connections**: choose a button, a list, a column or a flow, or click a control in the app, and see what follows: what a button saves, which flow picks that up, what it sends.
- **Problems**: what does not fit together, and what nothing uses.
- **Changes**: the files that changed because of a column you added, changed, renamed or removed, and what is left to do by hand.

## Files it reads

Open the folder of the project with **Open app folder…**. What a file is follows from what it holds, not from its name:

| File | What it holds |
| --- | --- |
| `*.pa.yaml` | The app. |
| `connections.json` | The sample rows ([local-first-renderer.md](../aidocs/local-first-renderer.md)). |
| A list, one JSON file each | `{ "list": { "title", "description" }, "key": ["PageId"], "columns": [{ "internalName", "displayName", "type", "required", "indexed", "powerFxType", "writtenBy", "notes" }] }`. `type` is `Text`, `Note`, `Number`, `DateTime` or `Boolean`; `writtenBy` is `app`, `flow` or `setup`. |
| A flow, one JSON file each | The definition with `triggers` and `actions`, on its own, under `definition`, or under `properties.definition` as in an unpacked solution. |
| `*.md` with a table of columns under a heading with the list's name | Kept in step when a column changes. |
| `<List>.csv` | Rows to paste into a list. Kept in step when a column changes. |
| `project.json` | Optional: `{ "format": "canvas-project-v1", "generated": [{ "files": "Src/, logic.json", "source": "scripts/app/", "command": "node scripts/build-app.mjs" }] }`. Says which files a script writes, so that the view can say where a change belongs. |

[examples/project-check](../examples/project-check) is a small project with all of them. A solution package shows its flows too, with the tables the package describes. An app without list files shows the lists of its sample data. In both cases there is nothing to edit.

## How it knows

Formulas and flow expressions are read, not run. A column is followed through collections, variables, galleries, `With`, `ForAll` and the steps of a flow, so a label that shows a column of a collection counts for the list the collection came from. Both sides of an `If` count. What cannot be followed is left out or named, not guessed.

SharePoint's own columns (`Created`, `Author` and so on) are never reported as missing.

## Running a flow

The flow runs in a simulator in the browser, on the rows the app has at that moment. Choose the time it runs at and, if a row or a file starts it, which one. No mail is sent and no address is called. **Start the app again on this data** shows the result in the app.

The simulator knows the SharePoint list and file actions, **Send an email (V2)**, SharePoint `$batch` requests, conditions, switches, loops, variables, **Select**, **Filter array**, **Join**, **Create HTML table**, **Parse JSON**, **Compose**, **Response** and **Terminate**. A flow with other connectors can be looked at; when it runs, it stops at the first step the simulator does not know and says which. The simulator does not show throttling, paging, permissions or how long something takes.

## Changing a column

Under **Data**, open a list. Adding, changing, renaming or removing a column changes every file that follows from it: the definition, the sample rows, the table in the documentation, the CSV, the flows and the formulas. Only the letters that have to change do; the rest of each file stays as it was written.

- The app runs with the change at once, from the sample rows.
- **Save into the folder…** (Chrome and Edge) writes the files into the folder you choose. It first checks that every file still is what the player read, and otherwise saves nothing. **Download the changed files** gives a zip to unpack over the folder.
- A new name goes only where a name is certainly this column. A text such as `"Status"` in `SortByColumns` counts; a column of the same name in another list does not. Places it could not settle are listed under **Left for you**.
- SharePoint never changes the internal name of a column and does not turn a filled column into another type. The view says so when it matters.

`npm run check:project` tests all of this in a browser.

`src/flows/wdl.mjs` and `src/flows/flow-sim-core.mjs` are copies from the Lifecycler project, whose `check-project.mjs` compares them.
