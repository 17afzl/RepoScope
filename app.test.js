const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const appSrc = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");

function fnSource(name) {
  const m = appSrc.match(new RegExp(`^function ${name}\\([^)]*\\) \\{[\\s\\S]*?^\\}`, "m"));
  assert.ok(m, `function ${name} found in app.js`);
  return m[0];
}

const demoPaths = [...vm.runInNewContext(`${fnSource("demoFiles")}; demoFiles()`, {}).keys()];

function runList(searchValue, paths = demoPaths, selected = undefined) {
  const filesBox = {
    items: [],
    replaceChildren(...nodes) {
      this.items = nodes;
    },
  };
  const clicked = [];
  const context = {
    $: id => (id === "search" ? { value: searchValue } : filesBox),
    graph: new Map(paths.map(p => [p, {}])),
    selected,
    select: p => clicked.push(p),
    document: {
      createElement: () => ({
        textContent: "",
        children: [],
        attrs: {},
        setAttribute(k, v) {
          this.attrs[k] = v;
        },
        append(c) {
          this.children.push(c);
        },
      }),
    },
  };
  vm.runInNewContext(`${fnSource("button")}\n${fnSource("list")}`, context);
  context.list();
  const labels = filesBox.items.map(n => (typeof n === "string" ? n : n.textContent));
  const dirs = filesBox.items.filter(n => typeof n !== "string").map(n => n.children[0].textContent);
  const aria = filesBox.items.filter(n => typeof n !== "string").map(n => n.attrs["aria-current"]);
  for (const n of filesBox.items) if (typeof n !== "string") n.onclick();
  return { labels, dirs, aria, paths: clicked };
}

test("padded mixed-case query finds money.ts with original path intact", () => {
  const r = runList("  MONEY.ts  ", demoPaths, "src/lib/money.ts");
  assert.deepEqual(r.labels, ["money.ts"]);
  assert.deepEqual(r.paths, ["src/lib/money.ts"]);
  assert.deepEqual(r.dirs, ["src/lib/"]);
  assert.deepEqual(r.aria, ["true"]);
});

test("spaces-only query shows all seven demo files", () => {
  assert.equal(demoPaths.length, 7);
  const r = runList("   ");
  assert.equal(r.labels.includes("No matching files"), false);
  assert.deepEqual(r.labels, demoPaths.map(p => p.split("/").pop()));
  assert.deepEqual(r.paths, demoPaths);
});

test("internal spaces in filenames still match", () => {
  const paths = [...demoPaths, "src/my file.ts"];
  for (const query of ["my file", "  my file  "]) {
    const r = runList(query, paths);
    assert.deepEqual(r.labels, ["my file.ts"]);
    assert.deepEqual(r.paths, ["src/my file.ts"]);
    assert.deepEqual(r.dirs, ["src/"]);
  }
});

test("tabs, CRLF and Unicode whitespace around query are trimmed", () => {
  for (const query of ["\t\r\n MONEY.ts \r\n\t", "\u00a0\u3000MONEY.ts\u00a0\u3000"]) {
    assert.deepEqual(runList(query).paths, ["src/lib/money.ts"]);
  }
  assert.deepEqual(runList("\u00a0\u3000\t ").paths, demoPaths);
  assert.deepEqual(runList("\u00a0my file\u3000", [...demoPaths, "src/my file.ts"]).paths, ["src/my file.ts"]);
});
