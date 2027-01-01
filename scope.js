"use strict";
function createScope() {
  const extensions = [".ts",".tsx",".js",".jsx",".mjs",".cjs"];
  const supported = /\.(?:[cm]?js|jsx|tsx?|c|cc|cpp|cxx|h|hh|hpp|hxx|cu|cuh)$/i;

  function normalize(path) {
    const parts = [];
    for (const part of path.split("/")) {
      if (part === "..") {
        if (!parts.length) return null;
        parts.pop();
      } else if (part && part !== ".") parts.push(part);
    }
    return parts.join("/");
  }

  // Consume whole literals before looking for keywords. Keep quoted paths as
  // tokens so a real import can still use them, even across comments.
  function jsReferences(source, aliases) {
    const tokens = /\/\/[^\n\r]*|\/\*[\s\S]*?(?:\*\/|$)|"(?:\\[\s\S]|[^"\\\r\n])*"|'(?:\\[\s\S]|[^'\\\r\n])*'|`(?:\\[\s\S]|[^`\\])*`|[\w$]+|[^\s]/g;
    const regexLiteral = /\/(?:\\.|[^/\\[\r\n]|\[(?:\\.|[^\]\\\r\n])*\])+\/[a-z]*/y;
    const refs = [];
    // Static imports read a clause up to "from". For calls, wait for
    // the closing delimiter so require("./dir/" + name) is ignored.
    let last = "", state = "", pending, lastCall;
    let match;
    while ((match = tokens.exec(source))) {
      const token = match[0];
      if (token.startsWith("//") || token.startsWith("/*")) continue;
      if (token === "/" && (!last || /^(?:return|throw|case|[=(:,!&|?;{\[])$/.test(last))) {
        regexLiteral.lastIndex = match.index;
        if (regexLiteral.test(source)) {
          tokens.lastIndex = regexLiteral.lastIndex;
          last = "regex";
          state = "";
          continue;
        }
      }
      const quoted = token.startsWith('"') || token.startsWith("'");
      if (state === "endCall") {
        if (token === ")" || (token === "," && lastCall === "import")) refs.push(pending);
        state = "";
      }
      if (quoted) {
        const path = token.slice(1,-1);
        pending = null;
        if (/^\.\.?(?:\/|$)/.test(path) || aliases.some(a=>matches(a,path))) {
          if (state === "import" || state === "from") refs.push(path);
          if (state === "call") pending = path;
        }
        state = state === "call" && pending ? "endCall" : "";
      } else if (last !== "." && ["import","export","require"].includes(token)) {
        state = token;
      } else if (token === "(" && (state === "require" || state === "import")) {
        lastCall = state;
        state = "call";
      } else if (["import","export","clause"].includes(state) && /^[\w$*,{}]+$/.test(token)) {
        state = token === "from" ? "from" : "clause";
      } else {
        state = "";
      }
      last = token;
    }
    return refs;
  }

  function includes(source) {
    // Match directives before consuming ordinary string literals.
    const pattern = /\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|R"([^\s()\\]{0,16})\([\s\S]*?\)\1"|^[ \t]*#[ \t]*include[ \t]*"([^"\r\n]+)"|"(?:\\[\s\S]|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/gm;
    const refs = [];
    for (const match of source.matchAll(pattern)) {
      if (match[2]) refs.push(match[2]);
    }
    return refs;
  }

  function local(path) {
    return typeof path==="string" && path.length>0 && !/^(?:[/\\]|[A-Za-z]:)/.test(path);
  }

  function includeDirs(input) {
    return [...new Set(input.map(path=>{
      const dir=local(path) ? normalize(path.replaceAll("\\","/")) : null;
      if (dir===null) throw Error("Use include directories inside the project, such as libs/include.");
      return dir;
    }))];
  }

  function parseConfig(text) {
    // Preserve strings when removing JSONC comments and trailing commas.
    const json=text.replace(/"(?:\\.|[^"\\])*"|\/\/[^\r\n]*|\/\*[\s\S]*?\*\//g,
      token=>token.startsWith('"') ? token : " ")
      .replace(/"(?:\\.|[^"\\])*"|,(?=\s*[}\]])/g,token=>token===","?"":token);
    const config=JSON.parse(json.trim());
    const {paths={},baseUrl="."}=config.compilerOptions || {};
    const root=includeDirs([baseUrl])[0];
    if (!paths || typeof paths!=="object" || Array.isArray(paths)) throw Error("Invalid paths");
    return Object.entries(paths).map(([pattern,targets])=>{
      const [prefix,suffix,...extra]=pattern.split("*");
      if (!pattern || extra.length || !Array.isArray(targets) || !targets.length ||
          targets.some(t=>!local(t) || t.split("*").length>2)) throw Error("Invalid alias");
      return {prefix,suffix,targets:targets.map(t=>(root?root+"/":"")+t.replaceAll("\\","/"))};
    }).sort((a,b)=>Number(a.suffix!==undefined)-Number(b.suffix!==undefined) || b.prefix.length-a.prefix.length);
  }

  function matches({prefix,suffix},ref) {
    return suffix===undefined ? ref===prefix :
      ref.startsWith(prefix) && ref.endsWith(suffix) && ref.length>=prefix.length+suffix.length;
  }

  function resolve(graph,path,ref,js,aliases,dirs) {
    const dir=path.slice(0,path.lastIndexOf("/")+1);
    if (!js) {
      if (!local(ref)) return;
      ref=ref.replaceAll("\\","/");
      for (const prefix of [dir,...dirs,"","include/"]) {
        const candidate=normalize(prefix+ref);
        if (graph.has(candidate)) return candidate;
      }
      return;
    }
    if (/^\.\.?(?:\/|$)/.test(ref)) return resolveJS(graph,dir+ref);
    const alias=aliases.find(a=>matches(a,ref));
    if (!alias) return;
    const capture=ref.slice(alias.prefix.length,ref.length-(alias.suffix||"").length);
    for (const target of alias.targets) {
      const match=resolveJS(graph,target.replace("*",()=>capture));
      if (match) return match;
    }
  }

  function resolveJS(graph,ref) {
    const base=normalize(ref);
    if (base===null) return;
    if (graph.has(base)) return base;
    if (base.endsWith(".js")) {
      for (const ext of [".ts",".tsx"]) {
        const candidate = base.slice(0,-3)+ext;
        if (graph.has(candidate)) return candidate;
      }
    }
    const index = base ? base+"/index" : "index";
    const directory = /(?:^|\/)\.{0,2}$/.test(ref);
    for (const prefix of directory ? [index] : [base,index]) {
      for (const ext of extensions) {
        if (graph.has(prefix+ext)) return prefix+ext;
      }
    }
  }

  function* scan(files,{aliases=[],directories=[]}={}) {
    const dirs=includeDirs(directories).map(d=>d?d+"/":"");
    const graph = new Map();
    for (const [path, content] of files) {
      graph.set(path, {path, lines:content ? content.split(/\n/).length - Number(content.endsWith("\n")) : 0,
        imports:[], users:[], missing:[]});
    }
    for (const [path, source] of files) {
      const file = graph.get(path);
      const js = extensions.some(ext=>path.toLowerCase().endsWith(ext));
      const refs = js ? jsReferences(source,aliases) : includes(source);
      const seen=new Set();
      for (const ref of new Set(refs)) {
        const target = resolve(graph,path,ref,js,aliases,dirs);
        if (!target) file.missing.push(ref);
        else if (!seen.has(target)) {
          seen.add(target);
          file.imports.push(target);
          graph.get(target).users.push(path);
        }
      }
      yield;
    }
    return graph;
  }

  // Reverse breadth-first traversal records one shortest path per caller.
  function impact(graph, path) {
    const previous = new Map([[path,null]]);
    for (const node of previous.keys()) {
      for (const user of graph.get(node).users) {
        if (!previous.has(user)) previous.set(user,node);
      }
    }
    previous.delete(path);
    return previous;
  }
  function analyze(files,options) {
    const steps=scan(files,options);
    let step;
    do { step=steps.next(); } while (!step.done);
    return step.value;
  }

  async function analyzeAsync(files,options,cancelled) {
    const steps=scan(files,options);
    while (!cancelled()) {
      const start=performance.now();
      do {
        const step=steps.next();
        if (step.done) return step.value;
      } while (performance.now()-start<12);
      await new Promise(resolve=>setTimeout(resolve,0));
    }
  }

  function route(previous,user) {
    const paths=[user];
    while (previous.has(user)) {
      user=previous.get(user);
      paths.push(user);
    }
    return paths;
  }

  function cycle(graph,path,previous) {
    const imports=new Set(graph.get(path).imports);
    if (imports.has(path)) return [path,path];
    for (const user of previous.keys()) {
      if (imports.has(user)) return [path,...route(previous,user)];
    }
    return [];
  }
  // Place files after their importers. When only cycles remain, start
  // another traversal and keep every back edge for the renderer.
  function layers(graph) {
    const remaining=new Map(), depth=new Map(), queue=[], columns=[];
    for (const [path,file] of graph) {
      remaining.set(path,file.users.length);
      if (!file.users.length) queue.push(path);
    }
    let head=0;
    while (remaining.size) {
      if (head===queue.length) queue.push(remaining.keys().next().value);
      const path=queue[head++];
      remaining.delete(path);
      const level=depth.get(path)||0;
      (columns[level]??=[]).push(path);
      for (const target of graph.get(path).imports) {
        if (!remaining.has(target)) continue;
        depth.set(target,Math.max(depth.get(target)||0,level+1));
        const n=remaining.get(target)-1;
        remaining.set(target,n);
        if (!n) queue.push(target);
      }
    }
    return columns;
  }
  function directory(path) {
    return path.slice(0,path.lastIndexOf("/")+1)||"./";
  }
  function folders(graph,expanded=new Set()) {
    const groups=new Map();
    const parent=path=>expanded.has(directory(path))?path:directory(path);
    for(const path of graph.keys()) {
      const dir=parent(path);
      if(!groups.has(dir)) {
        const node={path:dir,imports:new Set(),users:new Set()};
        if(dir!==path) node.files=[];
        groups.set(dir,node);
      }
      groups.get(dir).files?.push(path);
    }
    for(const [path,file] of graph) {
      const from=parent(path);
      for(const target of file.imports) {
        const to=parent(target);
        if(from===to && groups.get(from).files) continue;
        groups.get(from).imports.add(to);
        groups.get(to).users.add(from);
      }
    }
    for(const group of groups.values()) {
      group.imports=[...group.imports];
      group.users=[...group.users];
    }
    return groups;
  }

  // Iterative Kosaraju traversal. Only retain components that contain a loop.
  function cycleGroups(graph) {
    const visited=new Set(), order=[], groups=new Map();
    for(const root of graph.keys()) {
      if(visited.has(root)) continue;
      visited.add(root);
      const stack=[{path:root,index:0}];
      while(stack.length) {
        const top=stack.at(-1), edges=graph.get(top.path).imports;
        if(top.index===edges.length) {
          order.push(stack.pop().path);
          continue;
        }
        const child=edges[top.index++];
        if(!visited.has(child)) {
          visited.add(child);
          stack.push({path:child,index:0});
        }
      }
    }
    visited.clear();
    for(const root of order.reverse()) {
      if(visited.has(root)) continue;
      const members=[root];
      visited.add(root);
      for(const path of members) {
        for(const user of graph.get(path).users) {
          if(visited.has(user)) continue;
          visited.add(user);
          members.push(user);
        }
      }
      if(members.length>1 || graph.get(root).imports.includes(root)) {
        for(const path of members) groups.set(path,root);
      }
    }
    return groups;
  }
  // Keep the normal layered layout unless its bounding box wastes most
  // of the viewport. Pack extreme graphs in dependency order.
  function mapLayout(model) {
    let columns=layers(model);
    const tallest=Math.max(1,...columns.map(c=>c.length));
    const aspect=columns.length*256/(tallest*86);
    if(model.size>8 && (aspect>5 || aspect<0.55 || columns.length*tallest>model.size*3)) {
      const ordered=columns.flat();
      const rows=Math.ceil(Math.sqrt(model.size*1.7));
      columns=[];
      for(let i=0;i<ordered.length;i+=rows) columns.push(ordered.slice(i,i+rows));
    }
    const points=new Map();
    const height=Math.max(1,...columns.map(c=>c.length))*86+84;
    columns.forEach((column,i)=>column.forEach((path,j)=>{
      points.set(path,{x:i*256+128,y:height/2+(j-(column.length-1)/2)*86});
    }));
    return {points,width:Math.max(1,columns.length)*256,height};
  }

  // Reserve distinct attachment points on each side of a node. Order nearby
  // links by row, with bypasses above (forward) or below (backward).
  function linkRouter(model,{points,height}) {
    const ports=new Map();
    for(const [path,{x,y}] of points) {
      const sides=[[],[]], out=new Map(), incoming=new Map();
      ports.set(path,{out,incoming});
      function add(other,source) {
        if(other===path) return;
        const p=points.get(other);
        const right=p.x===x ? (p.y>y)===source : p.x>x;
        const bypass=Math.abs(p.x-x)>256;
        const order=bypass ? (right===source?-height:height)+p.y : p.y;
        sides[Number(right)].push({other,order,source});
      }
      for(const to of model.get(path).imports) add(to,true);
      for(const from of model.get(path).users) add(from,false);
      for(const side of sides) {
        side.sort((a,b)=>a.order-b.order || Number(a.source)-Number(b.source));
        const spacing=Math.min(14,32/Math.max(1,side.length-1));
        side.forEach(({other,source},i)=>{
          const offset=Math.round((i-(side.length-1)/2)*spacing);
          (source?out:incoming).set(other,offset);
        });
      }
    }
    // Allocate from the start of each interval. Reuse free tracks first,
    // then the least occupied track when all tracks overlap.
    const tracks=new Map();
    function reserve(key,start,end,count) {
      if(!tracks.has(key)) tracks.set(key,Array(count).fill(-1));
      const ends=tracks.get(key);
      let lane=ends.findIndex(last=>last<start);
      if(lane<0) lane=ends.indexOf(Math.min(...ends));
      ends[lane]=Math.max(end,ends[lane]);
      return lane;
    }
    // Layout iteration runs left to right, then top to bottom. Start each
    // interval at its earlier endpoint, even for a reverse dependency.
    function assign(from,to,x,y,u,v) {
      const source=ports.get(from).out;
      const lane=x===u
        ? reserve(x+(v>y?1:-1),Math.min(y,v),Math.max(y,v),4)
        : reserve(u>x?"top":"bottom",Math.min(x,u),Math.max(x,u),6);
      // Offsets span -16..16. One integer keeps both values without
      // allocating a separate routing object for every long connection.
      source.set(to,source.get(to)+64*(lane+1));
    }
    for(const [path,{x,y}] of points) {
      for(const to of ports.get(path).out.keys()) {
        const p=points.get(to);
        if(p.x>x+256 || (p.x===x && p.y>y)) assign(path,to,x,y,p.x,p.y);
      }
      for(const from of ports.get(path).incoming.keys()) {
        const p=points.get(from);
        if(p.x>x+256 || (p.x===x && p.y>y)) assign(from,path,p.x,p.y,x,y);
      }
    }
    return function connection(from,to) {
      const {x,y}=points.get(from),{x:u,y:v}=points.get(to);
      if(from===to) return `M${x-32} ${y-26} c0 -36 64 -36 64 0 m-5 -9 l5 9 5 -9`;
      const code=ports.get(from).out.get(to);
      const lane=Math.round(code/64)-1;
      const a=y+code-64*(lane+1), b=v+ports.get(to).incoming.get(from);
      const sign=(x===u?v>y:u>x)?1:-1;
      const start=x+94*sign;
      const end=x===u?start:u-94*sign;
      let path=`M${start} ${a}`;
      if(x===u) {
        const bend=start+(14+lane*5)*sign;
        path+=` H${bend} V${b} H${end}`;
      } else if(lane<0) {
        path+=` C${x+130*sign} ${a} ${u-130*sign} ${b} ${end} ${b}`;
      } else {
        const track=sign>0?5+lane*5:height-5-lane*5;
        const inset=106+lane*4;
        path+=` H${x+inset*sign} V${track} H${u-inset*sign} V${b} H${end}`;
      }
      const arrow=x===u?-sign:sign;
      return path+` m${-8*arrow} -4 l${8*arrow} 4 ${-8*arrow} 4`;
    };
  }

  function compactLabel(value,max) {
    const chars=Array.from(value);
    if(chars.length<=max) return value;
    const left=Math.floor((max-1)/2);
    return chars.slice(0,left).join("")+"…"+chars.slice(left+1-max).join("");
  }
  return {analyze, analyzeAsync, impact, route, cycle, supported, parseConfig, includeDirs, layers, directory, folders, cycleGroups, mapLayout, linkRouter, compactLabel};
}
const Scope=createScope();
if (typeof module !== "undefined") module.exports = Scope;
