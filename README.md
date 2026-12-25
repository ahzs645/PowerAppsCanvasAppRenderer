# Canvas App Renderer

Renders Power Apps canvas apps from their source (`*.pa.yaml`) in the browser, with a Power Fx interpreter and fake data sources, so an app can be looked at without Power Apps or a Microsoft account.

- Run it: `npm ci && npm run dev`, then **Open app folder…** and pick a folder with `.pa.yaml` files.
- Or **Open package…** and pick an exported app (`.msapp`) or a solution (`.zip`). A solution or repository that keeps its apps unpacked (`CanvasApps/src`, `Src/*.fx.yaml`) works too, as a folder or zipped. Tables whose rows are not in the package get made-up ones, connectors and flows answer with made-up rows of the shape the package describes, and the app says so.
- Fake data and connectors: [aidocs/local-first-renderer.md](aidocs/local-first-renderer.md).
- Open an app from a link, or host a preview of one on a static site such as GitHub Pages: [docs/hosting-an-app.md](docs/hosting-an-app.md).

## The app with its lists and flows

**Project** in the toolbar opens the SharePoint lists and Power Automate flows that are kept beside the app: what each holds, what uses what, and what does not fit. A flow can be run on the app's rows, and a column can be added or renamed in every file at once. [docs/project-view.md](docs/project-view.md) says which files it reads and what it cannot do.

## Trying an app the way people will use it

- **Run as …** in the toolbar: who is signed in, the link parameters that `Param()` reads, which data sources refuse saves, and whether text is drawn as large as Power Apps draws it. **Run again, keep the data** starts the app again for the next person on the same lists.
- **N problems** in the toolbar: every function, connector method or control the app used that this renderer does not have. An unknown function gives blank, so look here before trusting a screen.
- A refused save or an error that no formula handles shows a banner at the top, as Power Apps does.
- An app's own code components run, in a sealed frame: no network, no storage, no access to the page or the app's data beyond the values it is given. [public/code-components](public/code-components/README.md) has the libraries they expect. A service the player does not have (a chatbot, object detection, mixed reality) is drawn as a stand-in that says so.
- `npm run check:player` starts the renderer, opens [examples/player-check](examples/player-check) and tests all of this in a browser. It needs Playwright with Chromium.
- `npm run check:project` does the same for the project view, with [examples/project-check](examples/project-check).
- `npm run check:package` does the same for packaged apps, with a small one it makes itself.
- `npm run try:apps -- <folder>` opens every package in a folder, visits every screen and lists what each app needs that the player lacks; `--press` also presses what can be pressed. [docs/open-source-apps.md](docs/open-source-apps.md) has the result for 344 public apps.

---

## About the Vite template

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Babel](https://babeljs.io/) (or [oxc](https://oxc.rs) when used in [rolldown-vite](https://vite.dev/guide/rolldown)) for Fast Refresh
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/) for Fast Refresh

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...

      // Remove tseslint.configs.recommended and replace with this
      tseslint.configs.recommendedTypeChecked,
      // Alternatively, use this for stricter rules
      tseslint.configs.strictTypeChecked,
      // Optionally, add this for stylistic rules
      tseslint.configs.stylisticTypeChecked,

      // Other configs...
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```

You can also install [eslint-plugin-react-x](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from 'eslint-plugin-react-x'
import reactDom from 'eslint-plugin-react-dom'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...
      // Enable lint rules for React
      reactX.configs['recommended-typescript'],
      // Enable lint rules for React DOM
      reactDom.configs.recommended,
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```

You can run the project with:

```bash
npm run dev
```
