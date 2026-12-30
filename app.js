"use strict";
const $ = id=>document.getElementById(id);
let graph, selected, project, version=0;
function button(label,path) {
  const b=document.createElement("button");
  b.textContent=label;
  b.onclick=()=>select(path);
  return b;
}
function list() {
  const query=$("search").value.toLowerCase();
  const items=[];
  for(const path of graph.keys()) {
    if(!path.toLowerCase().includes(query)) continue;
    const b=button(path.split("/").pop(),path);
    b.setAttribute("aria-current",String(path===selected));
    const dir=document.createElement("span");
    dir.textContent=path.slice(0,path.lastIndexOf("/")+1)||"./";
    b.append(dir);
    items.push(b);
  }
  $("files").replaceChildren(...(items.length?items:["No matching files"]));
}
function draw(file) {
  const svg=$("map");
  svg.replaceChildren();
  const height=Math.max(360,80+74*Math.max(file.users.length,file.imports.length));
  svg.setAttribute("viewBox","0 0 900 "+height);
  svg.style.aspectRatio="900 / "+height;
  function add(tag,attrs={},parent=svg,value="") {
    const el=document.createElementNS(svg.namespaceURI,tag);
    for(const [k,v] of Object.entries(attrs)) el.setAttribute(k,v);
    el.textContent=value;
    parent.append(el);
    return el;
  }
  const mid=height/2+14;
  const colors=["#90baff","#b9f582","#d2acff"];
  const columns=[file.users,[selected],file.imports];
  columns.forEach((paths,i)=>{
    const x=150+i*300, color=colors[i];
    const label=(x,y,text,fill,size=13,parent=svg)=>add("text",{x,y,fill,"font-family":"monospace","font-size":size,"text-anchor":"middle"},parent,text);
    label(x,34,["IMPORTED BY","SELECTED FILE","IMPORTS"][i],color);
    if(!paths.length) label(x,mid,"None detected","#8d9bac");
    paths.forEach((path,j)=>{
      const y=mid+(j-(paths.length-1)/2)*74;
      if(i!==1) {
        const a=i===0?265:565, b=a+70, start=i===0?y:mid, end=i===0?mid:y;
        add("path",{d:"M"+a+" "+start+" C"+(a+36)+" "+start+" "+(b-36)+" "+end+" "+b+" "+end,fill:"none",stroke:color,opacity:.75,"stroke-width":1.6});
        add("path",{d:"M"+b+" "+end+" l-8 -4 v8 z",fill:color});
      }
      const g=add("g",{role:"button",tabindex:0,"aria-label":path});
      add("title",{},g,path);
      add("rect",{x:x-114,y:y-27,width:228,height:54,rx:10,fill:i===1?"#233626":"#19212c",stroke:color},g);
      const short=s=>s.length>24?"…"+s.slice(-23):s;
      label(x,y-2,short(path.split("/").pop()),color,15,g);
      label(x,y+15,short(path.slice(0,path.lastIndexOf("/")+1)||"./"),"#a7b3c2",12,g);
      g.onclick=()=>select(path);
      g.onkeydown=e=>{if(["Enter"," "].includes(e.key)){e.preventDefault();select(path)}};
    });
  });
  svg.parentElement.scrollTop=(svg.parentElement.scrollHeight-svg.parentElement.clientHeight)/2;
  svg.parentElement.scrollLeft=(svg.parentElement.scrollWidth-svg.parentElement.clientWidth)/2;
}
function overview(active,grouped=false) {
  $("group").setAttribute("aria-pressed",String(grouped));
  $("members").hidden=true;
  $("members").replaceChildren();
  $("overview").hidden=!active;
  $("map").parentElement.hidden=active;
  $("impact").hidden=active;
  $("lines").hidden=active;
  $("focusFile").setAttribute("aria-pressed",String(!active));
  $("allFiles").setAttribute("aria-pressed",String(active));
  if(!active) {
    $("network").replaceChildren();
    return;
  }
  const svg=$("network"), frame=svg.parentElement;
  svg.replaceChildren();
  const folders=Scope.folders(graph);
  const model=grouped?folders:graph;
  const loops=Scope.cycleGroups(model);
  const columns=Scope.layers(model);
  const files=[...graph.values()];
  const metrics=[
    ["Files",graph.size],["Folders",folders.size],
    ["Lines",files.reduce((sum,f)=>sum+f.lines,0)],
    ["Links",files.reduce((sum,f)=>sum+f.imports.length,0)],
    ["Isolated",files.filter(f=>!f.users.length&&!f.imports.length).length],
    [grouped?"Cyclic folders":"Cyclic files",loops.size]
  ];
  $("metrics").replaceChildren(...metrics.map(([label,value])=>{
    const tile=document.createElement("div"), n=document.createElement("b");
    n.textContent=value.toLocaleString();
    tile.append(n,label);
    return tile;
  }));
  svg.setAttribute("aria-label",grouped?"Folder dependencies":"All files and resolved imports");
  const width=columns.length*256, height=Math.max(...columns.map(c=>c.length))*82+84;
  svg.setAttribute("viewBox","0 0 "+width+" "+height);
  function make(tag,attrs,parent=svg,text="") {
    const el=document.createElementNS(svg.namespaceURI,tag);
    for(const [key,value] of Object.entries(attrs)) el.setAttribute(key,value);
    el.textContent=text;
    parent.append(el);
    return el;
  }
  const defs=make("defs",{});
  for(const [id,fill] of [["arrow","#90baff"],["loop","#ff998b"]]) {
    const marker=make("marker",{id,viewBox:"0 0 10 10",refX:9,refY:5,
      markerWidth:6,markerHeight:6,orient:"auto"},defs);
    make("path",{d:"M0 0 L10 5 L0 10 Z",fill},marker);
  }
  const edges=[], nodes=new Map();
  function trace(path) {
    const file=model.get(path);
    const near=file && new Set([path,...file.imports,...file.users]);
    for(const [key,node] of nodes) node.classList.toggle("muted",!!near&&!near.has(key));
    for(const [from,to,edge] of edges) {
      const linked=from===path||to===path;
      edge.classList.toggle("muted",!!near&&!linked);
      edge.classList.toggle("traced",linked);
    }
  }
  const points=new Map();
  columns.forEach((column,i)=>column.forEach((path,j)=>{
    points.set(path,{x:i*256+128,y:height/2+(j-(column.length-1)/2)*82});
  }));
  for(const [path,{x,y}] of points) {
    for(const target of model.get(path).imports) {
      const {x:u,y:v}=points.get(target);
      let d;
      if(path===target) d=`M${x-32} ${y-26} c0 -48 64 -48 64 0`;
      else if(u===x+256) d=`M${x+94} ${y} C${x+132} ${y} ${u-132} ${v} ${u-94} ${v}`;
      else {
        const lane=u>x?22:height-22;
        d=`M${x+94} ${y} Q${x+114} ${y} ${x+114} ${lane} H${u-114} Q${u-114} ${v} ${u-94} ${v}`;
      }
      const loop=loops.has(path)&&loops.get(path)===loops.get(target);
      const edge=make("path",{d,fill:"none",stroke:loop?"#ff998b":"#90baff","stroke-width":1.8,
        "marker-end":loop?"url(#loop)":"url(#arrow)"});
      edges.push([path,target,edge]);
      make("title",{},edge,path+" → "+target);
    }
  }
  for(const [path,{x,y}] of points) {
    const node=make("g",{role:"button",tabindex:0,"aria-label":path});
    nodes.set(path,node);
    node.onmouseenter=node.onfocus=()=>trace(path);
    node.onmouseleave=node.onblur=()=>trace();
    const color=loops.has(path)?"#ff998b":path===selected?"#b9f582":"#c3d8fc";
    make("title",{},node,path);
    make("rect",{x:x-93,y:y-26,width:186,height:52,rx:9,
      fill:path===selected?"#233626":"#19212c",stroke:color},node);
    const short=s=>s.length>20?"…"+s.slice(-19):s;
    make("text",{x,y:y-2,fill:color},node,short(path.split("/").pop()));
    make("text",{x,y:y+15,fill:"#a7b3c2","font-size":12},node,short(path.slice(0,path.lastIndexOf("/")+1)||"./"));
    if(grouped) {
      const files=model.get(path).files;
      const labels=node.querySelectorAll("text");
      labels[0].textContent=short(path);
      labels[1].textContent=files.length+(files.length===1?" file":" files");
    }
    node.onclick=()=>{
      if(!grouped) return select(path);
      const panel=$("members");
      panel.hidden=false;
      panel.replaceChildren(path,document.createElement("br"),
        ...model.get(path).files.map(p=>button(p.split("/").pop(),p)));
      panel.querySelector("button").focus();
    };
    node.onkeydown=e=>{
      if(["Enter"," "].includes(e.key)) { e.preventDefault(); node.onclick(); if(!grouped) $("focusFile").focus(); }
    };
  }
  let scale=1;
  function zoom(factor) {
    const cx=(frame.scrollLeft+frame.clientWidth/2)/scale;
    const cy=(frame.scrollTop+frame.clientHeight/2)/scale;
    const fit=Math.min(1.35,frame.clientWidth/width,frame.clientHeight/height);
    scale=factor?Math.max(fit,Math.min(3,scale*factor)):fit;
    svg.style.width=width*scale+"px";
    svg.style.height=height*scale+"px";
    frame.scrollLeft=cx*scale-frame.clientWidth/2;
    frame.scrollTop=cy*scale-frame.clientHeight/2;
  }
  $("more").onclick=()=>zoom(1.5);
  $("less").onclick=()=>zoom(1/1.5);
  $("fit").onclick=()=>zoom(0);
  zoom(0);
}
$("allFiles").onclick=()=>overview(true);
$("group").onclick=()=>overview(true,$("group").getAttribute("aria-pressed")!=="true");
$("focusFile").onclick=()=>select(selected);
const viewport=$("network").parentElement;
let drag;
viewport.onpointerdown=e=>{
  if(e.button!==0||e.target.closest("g")||drag) return;
  viewport.setPointerCapture(e.pointerId);
  drag={id:e.pointerId,x:e.clientX+viewport.scrollLeft,y:e.clientY+viewport.scrollTop};
};
viewport.onpointermove=e=>{
  if(drag?.id===e.pointerId) viewport.scrollTo(drag.x-e.clientX,drag.y-e.clientY);
};
viewport.onlostpointercapture=()=>{ drag=null; };

function download(blob,name) {
  const link=document.createElement("a");
  link.href=URL.createObjectURL(blob);
  link.download=name;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}
async function exportMap(format) {
  const copy=$("network").cloneNode(true);
  const {width,height}=$("network").viewBox.baseVal;
  copy.removeAttribute("style");
  copy.setAttribute("width",width);
  copy.setAttribute("height",height);
  copy.setAttribute("font-family","monospace");
  copy.setAttribute("font-size","14");
  copy.setAttribute("text-anchor","middle");
  const bg=document.createElementNS(copy.namespaceURI,"rect");
  bg.setAttribute("width","100%");
  bg.setAttribute("height","100%");
  bg.setAttribute("fill","#0e1218");
  copy.prepend(bg);
  const svg=new Blob([new XMLSerializer().serializeToString(copy)],{type:"image/svg+xml"});
  if(format==="svg") return download(svg,"reposcope.svg");
  const image=new Image();
  image.src=URL.createObjectURL(svg);
  try {
    await image.decode();
    const canvas=document.createElement("canvas");
    const scale=Math.min(2,8192/width,8192/height,Math.sqrt(16000000/(width*height)));
    canvas.width=Math.ceil(width*scale);
    canvas.height=Math.ceil(height*scale);
    canvas.getContext("2d").drawImage(image,0,0,canvas.width,canvas.height);
    const png=await new Promise(resolve=>canvas.toBlob(resolve));
    if(!png) throw Error("PNG encoding failed");
    download(png,"reposcope.png");
  } catch {
    $("notice").textContent="Could not render PNG. Try Save SVG for a scalable map.";
  } finally { URL.revokeObjectURL(image.src); }
}
$("svgExport").onclick=()=>exportMap("svg");
$("pngExport").onclick=()=>exportMap("png");

function showRoute(paths) {
  const row=document.createElement("div");
  row.className="route";
  for(const path of paths) {
    if(row.childElementCount) row.append(" → ");
    row.append(button(path,path));
  }
  return row;
}
function diagnostics(limit=100) {
  const query=$("filter").value.trim().toLowerCase();
  const results=$("results");
  results.replaceChildren();
  let total=0;
  for(const file of graph.values()) {
    for(const ref of file.missing) {
      if(![file.path,ref].some(s=>s.toLowerCase().includes(query))) continue;
      if(++total>limit) continue;
      const item=button(file.path+" → "+ref,file.path);
      item.onclick=()=>{
        $("issues").open=false;
        $("search").value="";
        select(file.path);
        $("impact").querySelector("details").open=true;
        $("impact").scrollIntoView({block:"nearest"});
      };
      results.append(item);
    }
  }
  if(!total) results.append(query?"No matches":"No unresolved references detected");
  if(total>limit) {
    const more=document.createElement("button");
    more.textContent="Show more ("+limit+" of "+total+")";
    more.onclick=()=>diagnostics(limit+100);
    results.append(more);
  }
}
function select(path) {
  overview(false);
  selected=path;
  const file=graph.get(path);
  list();
  draw(file);
  $("lines").textContent=file.lines+" lines";
  const affected=Scope.impact(graph,path);
  const title=document.createElement("h2");
  title.textContent="What could change if you edit "+path.split("/").pop()+"?";
  const info=document.createElement("p");
  const direct=file.users.filter(p=>p!==path).length;
  info.textContent=affected.size+" potential dependents · "+direct+" direct · "+(affected.size-direct)+" indirect";
  const box=$("impact");
  box.replaceChildren(title,info);

  if(file.missing.length) {
    const details=document.createElement("details"), summary=document.createElement("summary");
    summary.textContent=file.missing.length+" unresolved in this file";
    details.append(summary,file.missing.join(", "));
    box.append(details);
  }
  const loop=Scope.cycle(graph,path,affected);
  if(loop.length) box.append("Circular dependency",showRoute(loop));
  for(const [user,next] of affected) {
    if(next===path) {
      box.append(button(user,user));
      continue;
    }
    const details=document.createElement("details"), summary=document.createElement("summary");
    summary.textContent=user+" via "+next;
    details.append(summary);
    details.ontoggle=()=>{
      if(details.open && details.childElementCount===1) details.append(showRoute(Scope.route(affected,user)));
    };
    box.append(details);
  }
}
function showHome(active) {
  $("welcome").hidden=!active;
  $("explorer").hidden=active;
  if(active) {
    $("actions").append($("open"),$("demo"));
    $("resume").hidden=!project;
    if(project) $("resume").textContent="Resume "+project.name+" →";
    $("welcome").append($("notice"));
    $("greeting").focus();
  } else {
    $("folder").before($("demo"),$("open"));
    $("explorer").querySelector(".workspace").before($("notice"));
    $("name").focus();
  }
}
$("home").onclick=()=>{
  if($("welcome").hidden) {
    nextScan();
    $("notice").textContent=project.warning||"";
    showHome(true);
  }
};
$("resume").onclick=()=>{
  nextScan();
  $("notice").textContent=project.warning||"";
  showHome(false);
};
function display(data,result,keep=false) {
  project=data;
  graph=result;
  const nodes=[...graph.values()].sort((a,b)=>b.users.length-a.users.length);
  const missing=nodes.reduce((n,f)=>n+f.missing.length,0);
  $("name").textContent=data.name;
  if(!$("welcome").hidden) showHome(false);
  $("tag").textContent=data.demo?"DEMO":"LOCAL";
  const count=nodes.reduce((n,f)=>n+f.imports.length,0);
  $("status").textContent=nodes.length+" files · "+count+(count===1?" connection":" connections")+" · "+data.aliases.length+" alias rules";
  $("config").textContent=data.warning || (data.aliases.length ? data.aliases.length+" alias rules from root tsconfig.json" : "Add compilerOptions.paths to a root tsconfig.json to resolve aliases.");
  $("notice").textContent=data.warning || "";
  $("issueCount").textContent=missing+" unresolved references";
  $("dirs").value=data.directories.join("\n");
  if(!keep) {
    $("filter").value=$("search").value="";
    $("settings").open=$("issues").open=false;
  }
  diagnostics();
  select(keep?selected:nodes[0].path);
}
// A blob keeps the worker usable when index.html is opened from disk.
let cancelScan;
function nextScan() {
  cancelScan?.();
  return ++version;
}
async function backgroundScan(data,id) {
  const {files,aliases,directories}=data;
  const fallback=()=>Scope.analyzeAsync(files,data,()=>id!==version);
  if(!window.Worker) return fallback();
  let url,worker,cancel;
  try {
    const source='"use strict";const engine=('+createScope.toString()+')();'+
      'onmessage=({data})=>postMessage(engine.analyze(data.files,data));';
    url=URL.createObjectURL(new Blob([source],{type:"text/javascript"}));
    worker=new Worker(url);
    return await new Promise((resolve,reject)=>{
      cancel=()=>resolve(null);
      cancelScan=cancel;
      worker.onmessage=e=>resolve(e.data);
      worker.onerror=e=>{e.preventDefault(); reject(e);};
      worker.onmessageerror=reject;
      worker.postMessage({files,aliases,directories});
    });
  } catch {
    if(id===version) return fallback();
  } finally {
    worker?.terminate();
    if(url) URL.revokeObjectURL(url);
    if(cancelScan===cancel) cancelScan=null;
  }
}
async function run(data,id,keep=false) {
  $("notice").textContent="Analyzing files…";
  const result=await backgroundScan(data,id);
  if(id===version) display(data,result,keep);
}
$("filter").oninput=()=>diagnostics();
$("options").onsubmit=async e=>{
  e.preventDefault();
  const id=nextScan();
  try {
    const directories=Scope.includeDirs($("dirs").value.split("\n").map(d=>d.trim()).filter(Boolean));
    await run({...project,directories},id,true);
  } catch(error) {
    if(id===version) $("notice").textContent=error.message;
  }
};
$("folder").onchange=async e=>{
  const id=nextScan();
  const entries=Array.from(e.target.files);
  e.target.value="";
  const relative=f=>f.webkitRelativePath.split("/").slice(1).join("/");
  const config=entries.find(f=>relative(f)==="tsconfig.json");
  const files=entries.filter(f=>Scope.supported.test(f.name)&&!/(^|\/)(node_modules|\.git|dist|build|vendor|coverage|\.next)\//.test(relative(f)));
  if(!files.length || files.length>2000 || files.reduce((s,f)=>s+f.size,config?.size||0)>25000000) {
    $("notice").textContent="Choose 1–2,000 source files within 25 MB including tsconfig.json. Map unchanged.";
    return;
  }
  $("notice").textContent="Reading files…";
  try {
    const data={name:files[0].webkitRelativePath.split("/")[0],files:new Map(),aliases:[],directories:[]};
    if(config) {
      try { data.aliases=Scope.parseConfig(await config.text()); }
      catch { data.warning="Could not parse root tsconfig.json. Aliases were skipped."; }
    }
    files.sort((a,b)=>a.webkitRelativePath.localeCompare(b.webkitRelativePath));
    for(let i=0;i<files.length;i+=24) {
      if(id!==version) return;
      const batch=files.slice(i,i+24);
      const texts=await Promise.all(batch.map(f=>f.text()));
      batch.forEach((f,j)=>data.files.set(relative(f),texts[j]));
    }
    if(id===version) await run(data,id);
  } catch {
    if(id===version) $("notice").textContent="Could not read or analyze this folder. Check access and try again.";
  }
};
$("open").onclick=()=>$("folder").click();
$("search").oninput=list;
$("save").onclick=()=>download(new Blob([JSON.stringify([...graph.values()],null,2)],{type:"application/json"}),"reposcope.json");
$("demo").onclick=()=>{
  nextScan();
  const files=new Map([
    ["src/cart.ts",'import { money } from "./lib/money";\nimport { tax } from "./lib/tax";\nexport const total = n => money(n + tax(n));'],
    ["src/lib/money.ts","export const money = n => n.toFixed(2);"],
    ["src/lib/tax.ts","export const tax = n => n * 0.19;"],
    ["src/pages/Checkout.tsx",'import { total } from "../cart";'],
    ["src/pages/Basket.tsx",'import { total } from "../cart";'],
    ["tests/cart.test.ts",'import { total } from "../src/cart";'],
    ["src/main.tsx",'import "./pages/Checkout";\nimport "./pages/Basket";']
  ]);
  display({name:"orbit-store",demo:true,files,aliases:[],directories:[]},Scope.analyze(files));
};
if(new URLSearchParams(location.search).get("view")==="home") showHome(true);
else $("demo").click();
