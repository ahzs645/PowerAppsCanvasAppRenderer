# Libraries for code components

Unchanged builds from npm, both under the MIT licence (see the licence files here):

- `react@16.14.0` and `react-dom@16.14.0`
- `@fluentui/react@8.125.5`

Power Apps gives these two to code components, so a component's own code expects to find them.
The player gives them to the sealed frame such code runs in (`src/codehost/host.js`), and only
when the code asks for them. The player itself uses other versions, which is why these are files
and not packages in `package.json`.
