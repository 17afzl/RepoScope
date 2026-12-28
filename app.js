"use strict";
const $ = id=>document.getElementById(id);
let graph, selected, version=0;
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
function select(path) {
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
  for(const [user,next] of affected) {
    box.append(button(user+(next===path?"":" via "+next),user));
  }
  if(file.missing.length) {
    const details=document.createElement("details"), summary=document.createElement("summary");
    summary.textContent=file.missing.length+" unresolved in this file";
    details.append(summary,file.missing.join(", "));
    box.append(details);
  }
}
function load(name,files,demo=false) {
  graph=Scope.analyze(files);
  const nodes=[...graph.values()].sort((a,b)=>b.users.length-a.users.length);
  $("name").textContent=name;
  $("tag").textContent=demo?"DEMO":"LOCAL";
  $("status").textContent=nodes.length+" files · "+nodes.reduce((n,f)=>n+f.imports.length,0)+" connections · "+nodes.reduce((n,f)=>n+f.missing.length,0)+" unresolved references";
  $("search").value="";
  select(nodes[0].path);
}
$("folder").onchange=async e=>{
  const id=++version;
  const files=Array.from(e.target.files).filter(f=>Scope.supported.test(f.name)&&!/(^|\/)(node_modules|\.git|dist|build|vendor|coverage|\.next)\//.test(f.webkitRelativePath.split("/").slice(1).join("/")));
  e.target.value="";
  if(!files.length || files.length>2000 || files.reduce((s,f)=>s+f.size,0)>25000000) {
    return alert("Choose a folder with 1–2,000 supported files totaling at most 25 MB. The current map is unchanged.");
  }
  try {
    const contents=new Map();
    for(const f of files.sort((a,b)=>a.webkitRelativePath.localeCompare(b.webkitRelativePath))) {
      if(id!==version) return;
      contents.set(f.webkitRelativePath.split("/").slice(1).join("/"),await f.text());
    }
    if(id===version) load(files[0].webkitRelativePath.split("/")[0],contents);
  } catch {alert("Could not read the folder. Check access and try again.")}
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
  load("orbit-store",new Map([
    ["src/cart.ts",'import { money } from "./lib/money";\nimport { tax } from "./lib/tax";\nexport const total = n => money(n + tax(n));'],
    ["src/lib/money.ts","export const money = n => n.toFixed(2);"],
    ["src/lib/tax.ts","export const tax = n => n * 0.19;"],
    ["src/pages/Checkout.tsx",'import { total } from "../cart";'],
    ["src/pages/Basket.tsx",'import { total } from "../cart";'],
    ["tests/cart.test.ts",'import { total } from "../src/cart";'],
    ["src/main.tsx",'import "./pages/Checkout";\nimport "./pages/Basket";']
  ]),true);
};
$("demo").click();
