# Hosting an app as a preview

The renderer can open an app from a link, so a static site (GitHub Pages, any web server) can show a canvas app with made-up data and no Microsoft account.

```
https://<renderer>/?app=<address of the app>
```

## The app's address

Either one `.pa.yaml` file, or a manifest listing the app's files:

```json
{
  "format": "canvas-app-manifest-v1",
  "title": "Connected app example",
  "startScreen": "HomeScreen",
  "size": { "w": 1366, "h": 768 },
  "files": ["Src/App.pa.yaml", "Src/HomeScreen.pa.yaml"],
  "connections": "connections.json"
}
```

- `files` are read relative to the manifest. An entry can also be `{ "name": "Src/App.pa.yaml", "text": "…" }`, so one manifest can carry the whole app.
- `connections` is the fake data (see `aidocs/local-first-renderer.md`), as a path or as the object itself.
- `title`, `startScreen` and `size` are optional.

[examples/connected-app/app.json](../examples/connected-app/app.json) is a working manifest. The Pages build publishes the examples, so this opens it on the renderer's own site:

```
https://projects.ahmadjalil.com/PowerAppsCanvasAppRenderer/?app=examples/connected-app/app.json
```

`files` can also name the project's list definitions, flows and `project.json`. The toolbar's **Project** then shows them beside the app ([project-view.md](project-view.md)).

## Other link options

| Option | Example | What it does |
| --- | --- | --- |
| `screen` | `screen=HomeScreen` | Opens that screen. The address keeps up with the open screen, so a copied link reopens it. |
| `size` | `size=1024x768` | Canvas size, overriding the manifest. `size=window` makes the canvas follow the window, as Power Apps does with **Scale to fit** turned off: `App.Width` and `App.Height` change with it, and a screen that asks for more room than there is scrolls. |
| `embed` | `embed=1` | Hides the toolbar and centres the canvas, for an iframe or a kiosk view. |
| `user` | `user=Ada Lovelace <ada@example.com>` | Who `User()` says is signed in. The address alone also works. |
| `text` | `text=points` | Draws text as large as Power Apps does. Without it a size of 12 is drawn as 12 pixels, not 12 points (16 pixels). |
| Any other name | `pageId=4030` | Given to the app through `Param("pageId")`, as in Power Apps. |

## Where an app may come from

By default only from the same site as the renderer. To allow other sites, list their origins when building:

```bash
VITE_ALLOWED_APP_ORIGINS=https://raw.githubusercontent.com npm run build
```

This is deliberate. An app decides everything the page shows, and a formula can put what a person types into an image address. A public renderer that drew any app a link pointed at would let anyone put a convincing form on the renderer's site. An app from another allowed site always shows a warning strip naming that site, including with `embed=1`.

The other site must also let browsers read its files from yours (send `Access-Control-Allow-Origin`). GitHub Pages and raw.githubusercontent.com do.

## Hosting your own copy with an app built in

Build the renderer with a relative base so it works from any folder, and name the app it opens when the link has no `?app=`:

```bash
VITE_APP_URL=app/app.json npx vite build --base ./ --outDir ../site/preview
```

Then put the manifest and the app's files in `../site/preview/app/`. The whole folder can be served by GitHub Pages. A `?app=` in the link still takes precedence.
