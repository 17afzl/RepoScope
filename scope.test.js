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

test("strings, templates, regex examples and object methods are not imports",()=>{
  const graph=scan({"a.js":String.raw`
    const example = "import './fake'";
    const quoted = 'it\'s require("./fake")';
    const pattern = /import '.\/fake'/;
    obj.require('./fake');
    obj.import('./fake');
    const template = ` + "`import './fake'`" + `;
    import './real';
  `,"real.js":""});
  assert.deepEqual(graph.get("a.js").imports,["real.js"]);
  assert.deepEqual(graph.get("a.js").missing,[]);
});

test("multiline type exports, comments and dynamic import options",()=>{
  const g=scan({"a.ts":`
    export type { Foo }
      from /* local */ "./foo.js";
    import("./other", {with: {type:"json"}});
    require(/* webpack */ "./dir");
  `,"foo.ts":"","other.js":"","dir/index.jsx":""});
  assert.deepEqual(g.get("a.ts").imports,["foo.ts","other.js","dir/index.jsx"]);
});

test("directory imports can point to the root index",()=>{
  const g=scan({"index.js":"","src/x.js":"import '..'; import '.';","src/index.js":""});
  assert.deepEqual(g.get("src/x.js").imports,["index.js","src/index.js"]);
});

test("explicit paths win and missing files stay unresolved",()=>{
  const g=scan({"A.JS":"import './b.js'; import './missing.js'","b.js":"","b.ts":""});
  assert.deepEqual(g.get("A.JS").imports,["b.js"]);
  assert.deepEqual(g.get("A.JS").missing,["./missing.js"]);
});

test("quoted includes ignore raw strings and respect local precedence",()=>{
  const g=scan({"src/main.cpp":'auto s=R"tag(\n#include "fake.h"\n)tag";\n#include "x.h"\n#include "sub\\y.h"',
    "src/x.h":"","include/x.h":"","include/sub/y.h":""});
  assert.deepEqual(g.get("src/main.cpp").imports,["src/x.h","include/sub/y.h"]);
  assert.deepEqual(g.get("src/main.cpp").missing,[]);
});

test("RepoScope's own demo and fixtures do not create phantom edges",()=>{
  const fs=require("node:fs");
  const files=["app.js","scope.js","scope.test.js"];
  const graph=analyze(files.map(name=>[name,fs.readFileSync(__dirname+"/"+name,"utf8")]));
  assert.deepEqual([...graph.values()].flatMap(f=>f.missing),[]);
  assert.deepEqual(graph.get("scope.js").users,["scope.test.js"]);
});

test("computed paths are skipped and duplicate links collapse",()=>{
  const graph=scan({"a.js":"require('./prefix'+name); import('./x'); require('./x.js')","x.js":""});
  assert.deepEqual(graph.get("a.js").missing,[]);
  assert.deepEqual(graph.get("a.js").imports,["x.js"]);
});

test("impact records a shortest next step when routes differ",()=>{
  const g=scan({"main.js":"import './long'; import './short'","long.js":"import './short'",
    "short.js":"import './leaf'","leaf.js":""});
  assert.equal(impact(g,"leaf.js").get("main.js"),"short.js");
});

const {parseConfig,includeDirs,route,cycle,analyzeAsync}=require("./scope.js");

test("JSONC mappings use baseUrl, ordered fallbacks, indexes and explicit js paths",()=>{
  const aliases=parseConfig(`{
    // comment
    "compilerOptions":{"baseUrl":"./src", "paths":{
      "@/*":["missing/*","lib/*",], /* fallback */
      "store":["state"],
    }},
    "url":"https://example.test/a,}",
  }`);
  const g=analyze([["app.ts","import '@/util.js'; export * from 'store'; import('react'); require('@/gone')"],
    ["src/lib/util.ts",""],["src/state/index.ts",""]],{aliases});
  assert.deepEqual(g.get("app.ts").imports,["src/lib/util.ts","src/state/index.ts"]);
  assert.deepEqual(g.get("app.ts").missing,["@/gone"]);
  assert.deepEqual(g.get("src/lib/util.ts").users,["app.ts"]);
});

test("exact aliases precede the longest wildcard prefix, suffixes must match",()=>{
  const aliases=parseConfig(JSON.stringify({compilerOptions:{paths:{
    "@/*":["general/*"],"@/ui/*View":["ui/*"],"@/ui/XView":["exact"]
  }}}));
  const g=analyze([["a.ts","import '@/ui/XView'; import '@/ui/YView'; import '@/ui/Z'"],
    ["exact.ts",""],["ui/Y.ts",""],["general/ui/Z.ts",""]],{aliases});
  assert.deepEqual(g.get("a.ts").imports,["exact.ts","ui/Y.ts","general/ui/Z.ts"]);
});

test("bad mappings and outside paths cannot create links",()=>{
  assert.throws(()=>parseConfig('{"compilerOptions":{"paths":{"a":"b"}}}'));
  const aliases=parseConfig('{"compilerOptions":{"paths":{"a":["../b"]}}}');
  assert.deepEqual(analyze([["x.ts","import 'a'"],["b.ts",""]],{aliases}).get("x.ts").missing,["a"]);
  for(const dir of ["../private","C:\\src","/usr/include"]) assert.throws(()=>includeDirs([dir]));
});

test("quoted includes prefer local files then ordered directories then defaults",()=>{
  const g=analyze([["src/a.cu",'#include "x.h"\n#include "y.h"\n#include "z.h"'],
    ["src/x.h",""],["lib/inc/x.h",""],["lib/inc/y.h",""],["other/y.h",""],["y.h",""],["include/z.h",""]],
    {directories:["lib\\inc","other"]});
  assert.deepEqual(g.get("src/a.cu").imports,["src/x.h","lib/inc/y.h","include/z.h"]);
});

test("full route and shortest cycle through selection, including self links",()=>{
  const g=scan({"a.js":"import './b'; import './c'","b.js":"import './c'","c.js":"import './a'",
    "d.js":"import './b'","e.js":"import './e'"});
  const paths=impact(g,"a.js");
  assert.deepEqual(route(paths,"d.js"),["d.js","b.js","c.js","a.js"]);
  assert.deepEqual(cycle(g,"a.js",paths),["a.js","c.js","a.js"]);
  assert.deepEqual(cycle(g,"d.js",impact(g,"d.js")),[]);
  assert.deepEqual(cycle(g,"e.js",impact(g,"e.js")),["e.js","e.js"]);
});

test("async scan matches synchronous results and respects cancellation",async()=>{
  const files=new Map([["a.ts","import './b'"],["b.ts",""]]);
  assert.deepEqual(await analyzeAsync(files,{},()=>false),analyze(files));
  assert.equal(await analyzeAsync(files,{},()=>true),undefined);
});
test("overview includes isolated files, cycles and shared dependencies once",()=>{
  const graph=scan({"a.js":"import './b'; import './c'","b.js":"import './c'",
    "c.js":"","alone.js":"","x.js":"import './y'","y.js":"import './x'","self.js":"import './self'"});
  const columns=require("./scope.js").layers(graph);
  assert.deepEqual(columns.flat().sort(),[...graph.keys()].sort());
  assert.ok(columns[2].includes("c.js"));
});

test("folder graph merges repeated edges, keeps root and ignores internal links",()=>{
  const graph=scan({"main.js":"import './src/a'; import './src/b'",
    "src/a.js":"import './b'","src/b.js":"","tests/single.js":""});
  const folders=require("./scope.js").folders(graph);
  assert.deepEqual(folders.get("./").imports,["src/"]);
  assert.deepEqual(folders.get("src/").users,["./"]);
  assert.deepEqual(folders.get("src/").imports,[]);
  assert.deepEqual(folders.get("tests/").files,["tests/single.js"]);
});

test("separate loops stay distinct across a one-way bridge",()=>{
  const graph=scan({"a.js":"import './b'","b.js":"import './a'; import './c'",
    "c.js":"import './d'","d.js":"import './c'","e.js":"import './e'","f.js":"import './a'"});
  const groups=require("./scope.js").cycleGroups(graph);
  assert.equal(groups.size,5);
  assert.equal(groups.get("a.js"),groups.get("b.js"));
  assert.notEqual(groups.get("b.js"),groups.get("c.js"));
  assert.ok(groups.has("e.js"));
  assert.ok(!groups.has("f.js"));
});

test("folder loops do not imply file loops",()=>{
  const {folders,cycleGroups}=require("./scope.js");
  const graph=scan({"ui/page.ts":"import '../lib/a'","lib/a.ts":"import '../ui/text'","ui/text.ts":""});
  assert.equal(cycleGroups(graph).size,0);
  assert.equal(cycleGroups(folders(graph)).size,2);
});

test("full-size chain with a back edge identifies only loop members",()=>{
  const files=Array.from({length:2000},(_,i)=>[i+".js","import './"+(i===1999?1500:i+1)+"'"]);
  assert.equal(require("./scope.js").cycleGroups(analyze(files)).size,500);
});

test("compact layout keeps deep chains and wide projects visible",()=>{
  const {mapLayout}=require("./scope.js");
  for(const chain of [true,false]) {
    const graph=analyze(Array.from({length:2000},(_,i)=>[
      i+".ts",chain&&i>0?"import './"+(i-1)+"'":""
    ]));
    const {points,width,height}=mapLayout(graph);
    assert.equal(points.size,2000);
    assert.ok(width/height>1 && width/height<2.5);
    const columns=new Map();
    for(const [path,{x,y}] of points) {
      assert.ok(graph.has(path));
      assert.ok(x>=93 && x<=width-93 && y>=26 && y<=height-26);
      if(columns.has(x)) assert.ok(y-columns.get(x)>=52);
      columns.set(x,y);
    }
    const xs=[...columns.keys()];
    assert.ok(xs.slice(1).every((x,i)=>x-xs[i]>=186));
  }
});

test("small maps retain dependency order, cycles and disconnected nodes",()=>{
  const graph=scan({"a.js":"import './b'","b.js":"import './c'","c.js":"import './c'","other.js":""});
  const {points}=require("./scope.js").mapLayout(graph);
  assert.equal(points.size,4);
  assert.ok(points.get("a.js").x<points.get("b.js").x);
  assert.ok(points.get("b.js").x<points.get("c.js").x);
});

test("long labels retain the beginning and extension without splitting Unicode pairs",()=>{
  const {compactLabel}=require("./scope.js");
  assert.equal(compactLabel("main.cpp",10),"main.cpp");
  assert.equal(compactLabel("file-extra-long-name.cpp",9),"file….cpp");
  assert.equal(compactLabel("📂folder-name.ts",8),"📂fo…e.ts");
});

test("shared imports and callers use distinct attachment points",()=>{
  const {mapLayout,linkRouter}=require("./scope.js");
  const graph=scan({"a.js":"import './c'; import './d'","b.js":"import './c'","c.js":"","d.js":""});
  const draw=linkRouter(graph,mapLayout(graph));
  const ac=draw("a.js","c.js");
  assert.notEqual(ac.split(" C")[0],draw("a.js","d.js").split(" C")[0]);
  assert.notEqual(ac.split(" m")[0].split(" ").at(-1),draw("b.js","c.js").split(" m")[0].split(" ").at(-1));
  assert.equal(draw("a.js","c.js"),ac);
});

test("long links use separate tracks above and below intermediate files",()=>{
  const {linkRouter}=require("./scope.js");
  const g=scan({"a.js":"import './c';import './d'","b.js":"","c.js":"import './a'","d.js":"import './a'"});
  const points=new Map([...g.keys()].map((key,i)=>[key,{x:128+256*i,y:85}]));
  const draw=linkRouter(g,{points,height:170});
  const track=(a,b)=>Number(draw(a+".js",b+".js").match(/ V(\d+)/)[1]);
  assert.notEqual(track("a","c"),track("a","d"));
  assert.notEqual(track("c","a"),track("d","a"));
  assert.ok(track("a","c")<59 && track("d","a")>111);
});

test("vertical connections stay beside the column and self loops stay above",()=>{
  const {linkRouter}=require("./scope.js");
  const g=scan({"a.js":"import './a';import './b';import './c'","b.js":"import './a'","c.js":""});
  const points=new Map([...g.keys()].map((key,i)=>[key,{x:128,y:85+i*86}]));
  const draw=linkRouter(g,{points,height:342});
  const side=(a,b)=>Number(draw(a+".js",b+".js").match(/ H(\d+)/)[1]);
  assert.ok(side("a","b")>221 && side("b","a")<35);
  assert.notEqual(side("a","b"),side("a","c"));
  assert.match(draw("a.js","a.js"),/^M96 59 c/);
});

test("dense routes stay finite and preserve every import in file and folder views",()=>{
  const {linkRouter,mapLayout,folders}=require("./scope.js");
  const graph=analyze(Array.from({length:80},(_,i)=>[i+"/a.js",
    Array.from({length:80},(_,j)=>"import '../"+j+"/a'").join(";")]));
  for(const g of [graph,folders(graph)]) {
    const draw=linkRouter(g,mapLayout(g));
    let count=0;
    for(const [from,file] of g) for(const to of file.imports) {
      assert.doesNotMatch(draw(from,to),/NaN|undefined|Infinity/);
      count++;
    }
    assert.equal(count,g===graph?6400:6320);
  }
});

test("opening a folder preserves individual imports and merges other folders",()=>{
  const {folders}=require("./scope.js");
  const graph=scan({
    "src/a.ts":"import './b'; import '../lib/x'; import '../lib/y'",
    "src/b.ts":"import '../lib/x'",
    "lib/x.ts":"import '../src/a'",
    "lib/y.ts":""
  });
  const mixed=folders(graph,new Set(["src/"]));
  assert.deepEqual([...mixed.keys()],["src/a.ts","src/b.ts","lib/"]);
  assert.deepEqual(mixed.get("src/a.ts").imports,["src/b.ts","lib/"]);
  assert.deepEqual(mixed.get("lib/").users,["src/a.ts","src/b.ts"]);
  assert.deepEqual(mixed.get("lib/").imports,["src/a.ts"]);
  assert.deepEqual(mixed.get("lib/").files,["lib/x.ts","lib/y.ts"]);
  assert.deepEqual(folders(graph).get("src/").imports,["lib/"]);
  assert.equal(graph.get("src/a.ts").imports.length,3);
});

test("expanding all folders restores self links, nested paths and isolated files",()=>{
  const {folders,cycleGroups,linkRouter,mapLayout}=require("./scope.js");
  const graph=scan({
    "main.js":"import './main'; import './src/a'",
    "src/a.js":"import './deep/other'",
    "src/deep/other.js":"import '../a'",
    "empty.js":""
  });
  const collapsed=folders(graph);
  assert.deepEqual(collapsed.get("./").imports,["src/"]);
  const mixed=folders(graph,new Set(["./","src/"]));
  assert.ok(mixed.has("src/deep/"));
  assert.deepEqual(mixed.get("main.js").imports,["main.js","src/a.js"]);
  assert.equal(cycleGroups(mixed).size,3);
  const expanded=folders(graph,new Set(collapsed.keys()));
  const draw=linkRouter(expanded,mapLayout(expanded));
  for(const [path,file] of graph) {
    assert.deepEqual(expanded.get(path).imports,file.imports);
    assert.deepEqual(expanded.get(path).users,file.users);
    for(const to of file.imports) assert.doesNotMatch(draw(path,to),/NaN|undefined/);
  }
});
