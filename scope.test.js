const test = require("node:test");
const assert = require("node:assert/strict");
const {analyze, impact} = require("./scope.js");
const scan = files=>analyze(Object.entries(files));

test("demo-like diamond counts each caller once",()=>{
  const graph=scan({"a.js":"import './b'; import './c';","b.js":"require('./d')","c.js":"import('./d')","d.js":""});
  assert.deepEqual([...impact(graph,"d.js").keys()],["b.js","c.js","a.js"]);
});
test("cycles terminate and exclude the selected file",()=>{
  const graph=scan({"a.ts":"import './b'","b.ts":"import './a'"});
  assert.deepEqual([...impact(graph,"a.ts")],[["b.ts","a.ts"]]);
});
test("parent paths, barrel exports and index resolution",()=>{
  const graph=scan({"src/ui/x.ts":"export { y } from '../util'","src/util/index.ts":""});
  assert.deepEqual(graph.get("src/ui/x.ts").imports,["src/util/index.ts"]);
});
test("ignore comments and external packages, deduplicate edges",()=>{
  const graph=scan({"a.js":"// import './no'\n/* require('./no') */ import 'react'; import './b'; import './b.js';","b.js":""});
  assert.deepEqual(graph.get("a.js").missing,[]);
  assert.deepEqual(graph.get("b.js").users,["a.js"]);
});
test("CUDA and C++ quoted includes",()=>{
  const graph=scan({"src/main.cu":'#include "lib.cuh"\n#include <vector>\n#include "missing.hpp"',"include/lib.cuh":""});
  assert.deepEqual(graph.get("src/main.cu").imports,["include/lib.cuh"]);
  assert.deepEqual(graph.get("src/main.cu").missing,["missing.hpp"]);
});
test("paths outside root remain unresolved",()=>{
  assert.deepEqual(scan({"a.js":"import '../b'","b.js":""}).get("a.js").missing,["../b"]);
});
