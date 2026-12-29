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
function overview(active) {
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
  const columns=Scope.layers(graph);
  const width=columns.length*256, height=Math.max(...columns.map(c=>c.length))*82+84;
  svg.setAttribute("viewBox","0 0 "+width+" "+height);
  function make(tag,attrs,parent=svg,text="") {
    const el=document.createElementNS(svg.namespaceURI,tag);
    for(const [key,value] of Object.entries(attrs)) el.setAttribute(key,value);
    el.textContent=text;
    parent.append(el);
    return el;
  }
  const marker=make("marker",{id:"arrow",viewBox:"0 0 10 10",refX:9,refY:5,
    markerWidth:6,markerHeight:6,orient:"auto"},make("defs",{}));
  make("path",{d:"M0 0 L10 5 L0 10 Z",fill:"#90baff"},marker);
  const points=new Map();
  columns.forEach((column,i)=>column.forEach((path,j)=>{
    points.set(path,{x:i*256+128,y:height/2+(j-(column.length-1)/2)*82});
  }));
  for(const [path,{x,y}] of points) {
    for(const target of graph.get(path).imports) {
      const {x:u,y:v}=points.get(target);
      let d;
      if(path===target) d=`M${x-32} ${y-26} c0 -48 64 -48 64 0`;
      else if(u===x+256) d=`M${x+94} ${y} C${x+132} ${y} ${u-132} ${v} ${u-94} ${v}`;
      else {
        const lane=u>x?22:height-22;
        d=`M${x+94} ${y} Q${x+114} ${y} ${x+114} ${lane} H${u-114} Q${u-114} ${v} ${u-94} ${v}`;
      }
      const edge=make("path",{d,fill:"none",stroke:"#90baff","stroke-width":1.8,"marker-end":"url(#arrow)"});
      make("title",{},edge,path+" → "+target);
    }
  }
  for(const [path,{x,y}] of points) {
    const node=make("g",{role:"button",tabindex:0,"aria-label":path});
    const color=path===selected?"#b9f582":"#c3d8fc";
    make("title",{},node,path);
    make("rect",{x:x-93,y:y-26,width:186,height:52,rx:9,
      fill:path===selected?"#233626":"#19212c",stroke:color},node);
    const short=s=>s.length>20?"…"+s.slice(-19):s;
    make("text",{x,y:y-2,fill:color},node,short(path.split("/").pop()));
    make("text",{x,y:y+15,fill:"#a7b3c2","font-size":12},node,short(path.slice(0,path.lastIndexOf("/")+1)||"./"));
    node.onclick=()=>select(path);
    node.onkeydown=e=>{
      if(["Enter"," "].includes(e.key)) { e.preventDefault(); select(path); $("focusFile").focus(); }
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
$("focusFile").onclick=()=>select(selected);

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
    $("resume").textContent="Resume "+project.name+" →";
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
    version++;
    $("notice").textContent=project.warning||"";
    showHome(true);
  }
};
$("resume").onclick=()=>{
  version++;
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
async function run(data,id,keep=false) {
  $("notice").textContent="Analyzing files…";
  const result=await Scope.analyzeAsync(data.files,data,()=>id!==version);
  if(id===version) display(data,result,keep);
}
$("filter").oninput=()=>diagnostics();
$("options").onsubmit=async e=>{
  e.preventDefault();
  const id=++version;
  try {
    const directories=Scope.includeDirs($("dirs").value.split("\n").map(d=>d.trim()).filter(Boolean));
    await run({...project,directories},id,true);
  } catch(error) {
    if(id===version) $("notice").textContent=error.message;
  }
};
$("folder").onchange=async e=>{
  const id=++version;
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
$("save").onclick=()=>{
  const link=document.createElement("a");
  link.href=URL.createObjectURL(new Blob([JSON.stringify([...graph.values()],null,2)],{type:"application/json"}));
  link.download="reposcope.json";
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),1000);
};
$("demo").onclick=()=>{
  version++;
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
$("demo").click();
