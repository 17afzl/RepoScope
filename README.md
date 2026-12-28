# RepoScope

**Which files might break if I change this one?** Explore local source dependencies in your browser. No installation, accounts, API keys or network requests.

## Try it in 30 seconds

Open **index.html** in a recent Edge or Chrome browser. The fictional orbit-store project loads immediately. Select **money.ts** on the right. Only cart.ts imports it directly, but checkout, basket, the cart test and the app entry point all depend on it indirectly.

Then choose **Open folder** and select a local project or a cloned GitHub repository. The browser may call this an upload. RepoScope reads the selected files in memory and has no backend. To inspect RepoScope itself, select this project folder and choose scope.js to find its test.

- Search by path to distinguish files sharing the same name.
- Follow arrows from importer to imported file. Use the list below the map to find indirect callers. Each indirect result names the next file on one shortest route to the selected file.
- Review unresolved references under the selected file before trusting a result.
- Export JSON for the entire graph. The export contains paths, line counts, imports, reverse links and unresolved references. Review private filenames before sharing.

## What the analyzer sees

| Source | Recognized links |
| --- | --- |
| JS, JSX, MJS, CJS, TS, TSX | Relative static imports, re-exports, literal require and dynamic import calls |
| C, C++, CUDA and common headers | Quoted includes relative to the file, project root or root include directory |

This is a heuristic source scanner. Text inside strings may look like an import. Computed paths, package aliases, compiler search paths, conditional compilation and some multiline syntax can cause false or missing edges. An unresolved count of zero does not establish completeness. A dependency is a reason to run a test, not proof of breakage.

Choose up to 2,000 supported files totaling at most 25 MB. The scanner skips node_modules, .git, dist, build, vendor, coverage and .next directories. Choose a smaller source folder for larger projects. Files outside that folder will be unavailable.

## Contribute

The UI lives in app.js and style.css. The graph engine in scope.js builds forward and reverse adjacency lists, then traverses reverse edges breadth-first with a visited map to handle cycles. Each impact query takes O(V + E) time in the reachable graph.

Run the suite with Node.js 22 or newer using `node --test`. No package install is needed. Add a small failing example in scope.test.js with any resolver change. For UI changes, verify the demo, search, folder selection and JSON export. Pull requests are welcome.

## Publish your own copy

Create an empty GitHub repository. From the extracted RepoScope directory run the following commands after replacing YOUR_USERNAME with your account name. Review the license and files before pushing.

    git init -b main
    git add .
    git commit -m "Build local dependency explorer and impact analysis"
    git remote add origin https://github.com/YOUR_USERNAME/RepoScope.git
    git push -u origin main

For a live demo, use GitHub Pages with the main branch and root directory as the source. Keep private projects and exported reports out of the published directory.

## License

MIT. See LICENSE.
