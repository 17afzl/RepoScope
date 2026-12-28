"use strict";
const Scope = (() => {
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

  function references(source, js) {
    const clean = source.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\/\/[^\n]*|\/\*[\s\S]*?\*\//g,
      token => token.startsWith("/") ? " " : token);
    if (!js) return Array.from(clean.matchAll(/^\s*#\s*include\s*"([^"\n]+)"/gm), m=>m[1]);
    const pattern = /\b(?:import|export)\s+(?:[\w\s*{},$]+?\s+from\s*)?["'](\.\.?\/[^'"\n]+)["']|\b(?:require|import)\s*\(\s*["'](\.\.?\/[^'"\n]+)["']\s*\)/g;
    return Array.from(clean.matchAll(pattern), m=>m[1] || m[2]);
  }

  function analyze(files) {
    const graph = new Map();
    for (const [path, content] of files) {
      graph.set(path, {path, lines:content ? content.split(/\n/).length - Number(content.endsWith("\n")) : 0,
        imports:[], users:[], missing:[]});
    }
    for (const [path, source] of files) {
      const file = graph.get(path);
      const js = extensions.some(ext=>path.endsWith(ext));
      for (const ref of new Set(references(source, js))) {
        const base = normalize(path.slice(0,path.lastIndexOf("/")+1)+ref);
        const candidates = [base];
        if (js && base) {
          if (base.endsWith(".js")) candidates.push(base.slice(0,-3)+".ts",base.slice(0,-3)+".tsx");
          for (const prefix of [base,base+"/index"]) {
            for (const ext of extensions) candidates.push(prefix+ext);
          }
        } else if (!js) candidates.push(normalize(ref),normalize("include/"+ref));
        const target = candidates.find(name=>graph.has(name));
        if (!target) file.missing.push(ref);
        else if (!file.imports.includes(target)) {
          file.imports.push(target);
          graph.get(target).users.push(path);
        }
      }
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
  return {analyze, impact, supported};
})();
if (typeof module !== "undefined") module.exports = Scope;
