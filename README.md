# Markdown Reader

A CivNode IDE plugin that renders Markdown files live in a side panel beside the editor.

This is the **reference plugin** for the CivNode plugin platform. About 80 lines of JavaScript, one manifest, and a small CSS file. If you want to write your own CivNode IDE plugin, this is the shortest working example.

## What it does

- When you open a `.md` file, a Preview panel docks to the right of the editor.
- The panel re-renders every time the file is saved.
- Scroll-sync: scrolling the editor advances the preview to the nearest heading.
- Uses CivNode's built-in markdown renderer via the host-mediated `ide.rendering.markdown()` API — no vendored parser, no bundled library.
- Declares zero network access, zero filesystem writes, zero subprocess spawns.

## How it's wired

The manifest (`civnode-plugin.json`) declares three contribution points:

- `webviews` — a panel with its own iframe for the preview.
- `commands` — `markdown-reader.open` registers a command.
- `menus` — the command appears in the editor toolbar when the active file is `.md`.

The capability block requests `fs_read: ["**/*.md"]` only. The IDE host rejects any API call outside that allow-list at runtime.

## Install

Admin-gated at launch. Inside a CivNode IDE:

1. Open `civnode.com/plugins`.
2. Find "Markdown Reader", click Install.
3. Open a `.md` file — the Preview button appears in the editor toolbar.

## Develop

```bash
# Install the civnode-plugin CLI (v0.1+).
go install github.com/christer/civnode/cmd/civnode-plugin@latest

# Clone, edit, dev-serve.
git clone https://github.com/CivNode/plugin-markdown-reader.git
cd plugin-markdown-reader
civnode-plugin dev
```

In the IDE: **Developer → Load Unpacked Plugin**, paste the dev server URL, open a `.md` file. Edits to `ui/main.js` hot-reload.

## Files

- `civnode-plugin.json` — manifest.
- `ui/index.html` — the iframe's entry page.
- `ui/main.js` — the plugin logic (~80 LOC).
- `ui/main.css` — minimal styling with CivNode CSS variables.

## License

MIT. See [LICENSE](LICENSE).
