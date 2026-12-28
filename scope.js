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

  // Consume whole literals before looking for keywords. Keep quoted paths as
  // tokens so a real import can still use them, even across comments.
  function jsReferences(source) {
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
        if (/^\.\.?(?:\/|$)/.test(path)) {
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

  function resolve(graph, path, ref, js) {
    if (!js) ref = ref.replaceAll("\\","/");
    if (/^(?:\/|[A-Za-z]:)/.test(ref)) return;
    const dir = path.slice(0,path.lastIndexOf("/")+1);
    const base = normalize(dir+ref);
    if (base === null) return;
    if (graph.has(base)) return base;
    if (!js) {
      return [normalize(ref),normalize("include/"+ref)].find(name=>graph.has(name));
    }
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

  function analyze(files) {
    const graph = new Map();
    for (const [path, content] of files) {
      graph.set(path, {path, lines:content ? content.split(/\n/).length - Number(content.endsWith("\n")) : 0,
        imports:[], users:[], missing:[]});
    }
    for (const [path, source] of files) {
      const file = graph.get(path);
      const js = extensions.some(ext=>path.toLowerCase().endsWith(ext));
      const refs = js ? jsReferences(source) : includes(source);
      for (const ref of new Set(refs)) {
        const target = resolve(graph,path,ref,js);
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
