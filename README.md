# RepoScope

[![Tests on main](https://github.com/17afzl/RepoScope/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/17afzl/RepoScope/actions/workflows/test.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**Which files should you check before changing this one?** RepoScope maps imports and includes in a local project. Select a file to see its dependencies, the files that use it, and the tests that might need another run.

[**Open RepoScope**](https://reposcope-app.pages.dev/) · [Run offline](#run-offline) · [Architecture](#architecture) · [Roadmap](#development-roadmap) · [Contribute](#contributing)

Choose **Demo** on the [RepoScope homepage](https://reposcope-app.pages.dev/) to explore the sample store, or **Open folder** to inspect a local project. For private projects, you can also [run offline](#run-offline).

![RepoScope showing three files that import cart.ts and the two utilities it imports](docs/screenshots/cart.png)

## Read the map

Click the **RepoScope logo** to go home. Choose **Open folder** or **Demo** to load a project, or **Resume** to return to the current map with your selection and search intact.

Choose **All files** to see every scanned file and resolved connection together. Arrows point from each importer to its dependency. Use **+** and **−** to zoom, scroll to move around, and choose **Fit** to see the whole project again. Select any node to inspect its direct connections and impact. Missing targets are listed under **Missing File Connections**.

In the sample store, `cart.ts` sits between two pages, a test, and the utilities that calculate totals. Arrows run from each file to the file it imports.

1. Select **money.ts** on the right. Only `cart.ts` imports it directly.
2. Look below the map. **Five files** depend on the formatter. Checkout, Basket, the cart test, and the app entry point all reach it through the cart.
3. Expand **src/main.tsx** below the map to see a complete shortest route. Select any file on that route to center the map on it. RepoScope counts that file once even though two paths reach it.

<details>
<summary>See the five dependents of money.ts</summary>

![The money.ts impact list shows one direct and four indirect dependents, with a route for each indirect result](docs/screenshots/money.png)

</details>

## Explore a large project

Open **All files** to see counts for files, folders, lines, resolved links, isolated files and files in cycles. An isolated file has no detected incoming or outgoing links. A file can still be used by a build tool or another language that RepoScope skips.

- Hover over a node or focus it with the keyboard to highlight its direct connections. Zoom in and drag the background to pan.
- In **Trace**, choose **Imports only** to see what the selected file needs, or **Used by** to see which files directly depend on it. Hover or focus another node to trace it instead. Try `cart.ts` in the demo. It imports two files and three files use it. Choose **Both directions** to restore normal highlighting.
- Arrows spread out along each file or folder. Long links run above or below the map. Dense graphs can still share lanes, so use Trace to follow a specific connection. Exports always include all links in the current view.
- Type part of a path in **Find a file on the map** and choose **Locate**. Repeat to cycle through matches. In folder mode, Locate searches folders and files. Finding a hidden file expands its folder automatically. The full path appears below the map.
- **Fit** packs very long chains and wide projects into a compact layout. Follow arrowheads for direction. When names would be too small to read, zoom in or locate a file to reveal them. Exports keep the labels at every zoom level.
- Choose **Group by folder** to combine files in the same directory. Each arrow represents one or more imports between two directories. Select a folder marked **+** to show its files on the map. Open several folders together, then use the **−** buttons above the map or **Collapse all** to close them. Each folder groups its direct files. Nested folders have separate controls.
- The **Minimap** below the map shows your viewport in green. Click or drag to move across the diagram. Clicking while the whole map fits zooms in. You can also focus the minimap and pan with the arrow keys after zooming. Choose **Minimap** to hide or show it. Dense diagrams omit miniature links for speed. Exports keep the current folder layout and omit the minimap.
- Coral marks nodes and links that participate in a cycle. The last counter switches to cyclic folders in grouped mode. Two folders can point to each other through unrelated files, so switch back to files to confirm an actual import cycle.
- **Save SVG** and **Save PNG** export the whole current map, including areas outside the viewport. For large diagrams prefer SVG. PNG output is scaled to about 16 megapixels and at most 8,192 pixels per side. Check filenames and folder names before sharing.

## Run offline

[Download the ZIP](https://github.com/17afzl/RepoScope/archive/refs/heads/main.zip) and extract it, or clone the repository.

```sh
git clone https://github.com/17afzl/RepoScope.git
cd RepoScope
```

Open `index.html` in a recent Chrome or Edge browser. No build step, package installation, or server is required.

- Drop a project folder onto the homepage or choose **Open folder** and select a project root. The browser may call this an upload. RepoScope reads the files in memory and sends no source code to a server.
- Search by path to distinguish files with identical names. Select a result or use **Enter** or **Space** on a focused map node.
- Choose **Export JSON** to save the full graph as `reposcope.json`. It includes paths, line counts, imports, reverse links, and missing file connections. Review private filenames before sharing.
- Select a file in the homepage preview and choose **Explore** to open it in the full sample map. Choose **Demo** to start fresh, or open `index.html?view=demo` directly.

**Load GitHub stats** requests public star and fork counts from GitHub. It sends no project data. The preview and folder analysis work offline.

## Configure resolution

RepoScope reads `compilerOptions.paths` from the selected folder's root `tsconfig.json`. This example maps `@/money` to `src/lib/money.ts` and `store` to `src/state/index.ts`.

```json
{
  "compilerOptions": {
    "baseUrl": "./src",
    "paths": {
      "@/*": ["lib/*"],
      "store": ["state"]
    }
  }
}
```

Exact aliases win, followed by the longest matching prefix with one wildcard. Targets are tried in array order. Comments and trailing commas are accepted. Nested configs, inherited settings, and bare imports resolved solely by `baseUrl` are skipped. Unmatched packages are ignored. A catch-all `*` rule can flag external packages as missing.

For quoted headers, open **File Search Settings** and enter one project-relative directory per line, such as `third_party/include`. Choose **Save & Rescan**. Search order is the source file's directory, your directories in order, the project root, then `include/`. Settings reset on opening another folder or the demo. Rescanning uses the in-memory copy. Reopen the folder after editing files on disk.

Open **Missing File Connections** to search the whole project by source file or missing path. Select a result to see which file uses the missing path. Choose the **i** button beside either panel for an example. For missing headers, choose **Edit header search folders** to jump to the folder list. If the selected file participates in a cycle, the impact panel shows one shortest loop through it.

## Real-world examples

| Change | What to check |
| --- | --- |
| Modify RepoScope’s resolver | Open this repository and select `scope.js`. Its direct user is `scope.test.js`. Also test the UI manually because `index.html` loads scripts through HTML tags that the scanner skips. |
| Change a TypeScript currency formatter | In the demo, select `money.ts`. Run the cart test and check how both Basket and Checkout display rounded totals. |
| Rename a CUDA header | If `src/reduce.cu` includes `"reduce.cuh"` from `include/`, open the project root and select `reduce.cuh`. Review the listed callers, then rebuild with your usual compiler flags. |

## Language support and limits

| Source files | What RepoScope follows |
| --- | --- |
| JS, JSX, MJS, CJS, TS, TSX | Relative and mapped static imports, re-exports, and literal paths in `require()` and `import()`. Resolution checks file extensions, directory indexes, and TypeScript alternatives for `.js` paths. |
| C, C++, CUDA and headers | Quoted includes relative to the importing file, configured directories, the project root, or the root `include/` directory. |

**Folder limits** are 2,000 supported files and 25 MB total including the root `tsconfig.json`. RepoScope skips `node_modules`, `.git`, `dist`, `build`, `vendor`, `coverage`, and `.next`. Selecting a smaller folder excludes everything outside it.

Open **Missing File Connections** above the map to check the whole project. The scanner skips ordinary quoted examples, comments, and template literals. It can miss imports inside template expressions, computed paths, unconfigured aliases, and unusual syntax. Complex regular expressions and nested templates can still confuse it. It does not evaluate compiler flags or conditional compilation. Even with zero missing file connections, the graph can be incomplete. Use it to plan tests and confirm results with your build.

## Architecture

```mermaid
flowchart TD
    Folder[Local folder] --> Read[Filter and read files]
    Read --> Analyze[Resolve imports and includes]
    Demo[Built-in sample] --> Analyze
    Analyze --> Graph[In-memory dependency graph]
    Graph --> Map[Direct dependency map]
    Graph --> Impact[Follow reverse links]
    Impact --> List[Direct and indirect dependents]
    Graph --> Export[JSON download]
```

[app.js](app.js) handles folder selection, search, SVG rendering, and downloads. [index.html](index.html) and [style.css](style.css) define the interface.

[scope.js](scope.js) builds forward links (`imports`) and reverse links (`users`). For each selection, a breadth-first search follows reverse links and visits each dependent once, even in cycles. Expand a **via** label to reconstruct a shortest path on demand. A query takes **O(V + E)** time for the reachable files and links.

### Follow one file through the engine

1. `analyze(files)` registers each path before reading references, so input order does not affect whether a target exists.
2. `jsReferences()` reads tokens. For example, `import "./cart"` creates a reference, while a string containing that example does not. For C, C++ and CUDA, `includes()` looks for quoted headers.
3. `normalize()` removes dot segments and rejects paths above the project. `resolve()` checks the exact file first, then tries language-specific alternatives. Directory imports such as `..` can resolve to the root index.
4. For each match, `analyze()` records the target in the caller's `imports` and the caller in the target's `users`. Unmatched references go in `missing`.
5. `impact()` starts at the selected file. JavaScript Map iteration visits new entries in insertion order, so direct users are processed first. Recording each path once prevents loops and preserves a shortest route.

To check the result locally, scan RepoScope itself. The three JavaScript files should have one detected link (`scope.test.js` imports `scope.js`) and zero missing file connections. The HTML script relationship remains outside the scan.

## Development roadmap

Phase 5 makes it easier to follow individual connections on crowded maps.

- [x] **Resolution** — Support TypeScript path aliases and configurable C/C++ include directories.
- [x] **Navigation** — Show the full shortest path from a dependent to the selected file.
- [x] **Diagnostics** — Collect missing file connections across the project in one searchable view.
- [x] **Overview** - Add folder grouping, project statistics, connection highlighting, cycle markers and drag-to-pan.
- [x] **Export** - Save the current map as SVG or PNG.
- [x] **Performance** - Scan local projects in a Web Worker, with a fallback that yields between files when a worker is unavailable. Graph rendering still runs on the main thread.
- [x] **Dense maps** - Batch links, compact extreme layouts, fit long labels and locate files or folders by path.
- [x] **Phase 4.5** - Add an interactive homepage, folder drops and help for missing connections.
- [x] **Phase 5** - Separate overlapping arrows and trace imports or callers in file and folder maps.
- [x] **Map navigation** - Pan with a minimap and expand or collapse individual folders.

## Release history

| Date | Milestone | Changes |
| --- | --- | --- |
| 2027-01-01 | Phase 5 on main | Directional tracing and separate arrow paths in file and folder maps. |
| 2027-01-01 | Phase 4.5 on main | Interactive homepage, folder drops and redesigned file search and missing connection panels. |
| 2027-01-01 | [v0.2.0](https://github.com/17afzl/RepoScope/releases/tag/v0.2.0) · Phase 4 | Faster large maps, compact layouts, adaptive labels and file or folder search with Locate. Includes Phases 2 and 3. |
| 2026-12-30 | Phase 3 | Folder maps, project statistics, link highlighting, cycle markers, drag-to-pan, image export and background scans. |
| 2026-12-29 | [Phase 2](https://github.com/17afzl/RepoScope/tree/aff02541b1515c56563e89c9f0b0dc45ab550f2f) | Alias and include settings, dependency paths, diagnostics, all-files map and welcome screen. |
| 2026-12-28 | [v0.1.0](https://github.com/17afzl/RepoScope/releases/tag/v0.1.0) | First published release with local dependency analysis, path search and JSON export. |
| 2026-12-28 | [Initial unversioned build](https://github.com/17afzl/RepoScope/tree/54f2a834c1c99554e790ddfd0b152a343f2681e6) | Local folder scanning, interactive map, impact analysis, JSON export, sample project, and automated tests. |

[GitHub releases](https://github.com/17afzl/RepoScope/releases) · [Commit history](https://github.com/17afzl/RepoScope/commits/main/)

## Contributing

### Your first contribution

[Browse open beginner issues](https://github.com/17afzl/RepoScope/issues?q=is%3Aissue%20is%3Aopen%20label%3A%22good%20first%20issue%22). Each issue lists the file to edit and how to check your change. You can start with documentation, a test, or a small interface fix.

1. Check the comments for work in progress. Leave a comment if you plan to take the issue.
2. Follow the setup below. For interface changes, open `index.html` in your browser and try the example in the issue.
3. Link your pull request with `Fixes #N`, replacing `N` with the issue number. Describe what you checked.

### Report an issue

[Open an issue](https://github.com/17afzl/RepoScope/issues/new) with your browser version, steps to reproduce, and expected and actual results. For a missed dependency, include the smallest example that shows the file paths and import statement. Replace sensitive names and code with fictional equivalents.

### Develop and test

Fork the repository, clone your fork, and create a branch from `main`. Use Node.js 22 or newer to run the same checks as [GitHub Actions](.github/workflows/test.yml).

```sh
node --check app.js
node --test
```

### Submit a pull request

- [ ] Explain the change, link any related issue, and list the checks you ran.
- [ ] For resolver changes, add a regression case in [scope.test.js](scope.test.js) that fails before the fix and passes afterward.
- [ ] For UI changes, verify the demo, path search, keyboard navigation, folder selection, and JSON export. Include a screenshot using sample data.
- [ ] Update the documented limits or supported syntax if behavior changes.

## License

[MIT](LICENSE)
