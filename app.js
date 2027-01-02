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
  const query=$("search").value.trim().toLowerCase();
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
const measure=document.createElement("canvas").getContext("2d");
function fitLabel(text,max,size,width) {
  measure.font=size+"px monospace";
  let label=Scope.compactLabel(text,max);
  while(max>3 && measure.measureText(label).width>width) label=Scope.compactLabel(text,--max);
  return label;
}
let completeExport;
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
      label(x,y-2,fitLabel(path.split("/").pop(),23,15,212),color,15,g);
      label(x,y+15,fitLabel(path.slice(0,path.lastIndexOf("/")+1)||"./",27,12,212),"#a7b3c2",12,g);
      g.onclick=()=>select(path);
      g.onkeydown=e=>{if(["Enter"," "].includes(e.key)){e.preventDefault();select(path)}};
    });
  });
  svg.parentElement.scrollTop=(svg.parentElement.scrollHeight-svg.parentElement.clientHeight)/2;
  svg.parentElement.scrollLeft=(svg.parentElement.scrollWidth-svg.parentElement.clientWidth)/2;
}
// The navigator lives outside the exported SVG. Draw lightweight silhouettes
// once, then update just the viewport rectangle as the user pans.
function attachNavigator(frame,points,width,height,loops,make,getScale,zoom) {
  const mini=$("minimap"), toggle=$("toggleMini");
  const pad=Math.max(width,height)*0.025;
  mini.setAttribute("viewBox",`${-pad} ${-pad} ${width+2*pad} ${height+2*pad}`);
  // Avoid duplicating heavy geometry in dense maps.
  const paths=frame.querySelectorAll(".links path");
  if(paths.length<=8) for(const path of paths) {
    make("path",{d:path.getAttribute("d"),stroke:path.getAttribute("stroke"),fill:"none",
      "stroke-opacity":0.55,"stroke-width":1,"vector-effect":"non-scaling-stroke"},mini);
  }
  const marks=[[],[],[]];
  for(const [path,{x,y}] of points) {
    const category=path===selected || path===Scope.directory(selected)?2:loops.has(path)?1:0;
    marks[category].push(`M${x-93} ${y-26}h186v52h-186Z`);
  }
  marks.forEach((parts,i)=>make("path",{d:parts.join(" "),fill:["#819cc4","#ff998b","#b9f582"][i]},mini));
  const box=make("rect",{fill:"#b9f582","fill-opacity":0.12,stroke:"#b9f582",
    "stroke-width":2,"vector-effect":"non-scaling-stroke"},mini);
  function sync() {
    const scale=getScale();
    const w=Math.min(width,frame.clientWidth/scale), h=Math.min(height,frame.clientHeight/scale);
    box.setAttribute("x",Math.min(width-w,frame.scrollLeft/scale));
    box.setAttribute("y",Math.min(height-h,frame.scrollTop/scale));
    box.setAttribute("width",w);
    box.setAttribute("height",h);
  }
  const events=new AbortController(), options={signal:events.signal};
  frame.addEventListener("scroll",sync,options);
  const observer=new ResizeObserver(sync);
  observer.observe(frame);
  toggle.addEventListener("click",()=>{
    toggle.setAttribute("aria-expanded",String(toggle.getAttribute("aria-expanded")!=="true"));
  },options);
  function jump(e) {
    const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(mini.getScreenCTM().inverse());
    const x=Math.max(0,Math.min(width,p.x)), y=Math.max(0,Math.min(height,p.y));
    if(getScale()*width<=frame.clientWidth+1 && getScale()*height<=frame.clientHeight+1) {
      zoom(2);
    }
    frame.scrollTo(x*getScale()-frame.clientWidth/2,y*getScale()-frame.clientHeight/2);
    sync();
  }
  mini.addEventListener("pointerdown",e=>{
    if(e.button!==0 || !e.isPrimary) return;
    mini.setPointerCapture(e.pointerId);
    jump(e);
  },options);
  mini.addEventListener("pointermove",e=>{
    if(mini.hasPointerCapture(e.pointerId)) jump(e);
  },options);
  mini.addEventListener("keydown",e=>{
    const step={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
    if(!step) return;
    e.preventDefault();
    frame.scrollBy(step[0]*frame.clientWidth/3,step[1]*frame.clientHeight/3);
  },options);
  sync();
  return {sync,detach(){events.abort();observer.disconnect();mini.replaceChildren();}};
}
let mapNavigator;
function overview(active,grouped=false,expanded=new Set(),focusPath=null,search=null) {
  mapNavigator?.detach();
  mapNavigator=null;
  $("group").setAttribute("aria-pressed",String(grouped));
  $("members").hidden=true;
  $("members").replaceChildren();
  $("overview").hidden=!active;
  $("map").parentElement.hidden=active;
  $("impact").hidden=active;
  $("lines").hidden=active;
  $("focusFile").setAttribute("aria-pressed",String(!active));
  $("allFiles").setAttribute("aria-pressed",String(active));
  completeExport=null;
  $("network").classList.remove("tracing","compact");
  $("fullPath").textContent=$("match").textContent=$("findNode").value="";
  $("findNode").placeholder=grouped?"Find a folder or file":"Find a file on the map";
  if(!active) {
    $("locate").onsubmit=$("fit").onclick=$("more").onclick=$("less").onclick=null;
    $("direction").onchange=null;
    $("network").replaceChildren();
    return;
  }
  const svg=$("network"), frame=svg.parentElement;
  svg.replaceChildren();
  const folders=Scope.folders(graph);
  const model=!grouped?graph:expanded.size?Scope.folders(graph,expanded):folders;
  const isFolder=path=>grouped && model.has(path) && !!model.get(path).files;
  if(grouped) {
    const panel=$("members");
    panel.hidden=false;
    panel.append(expanded.size?"Collapse a folder":"Select a folder to expand its files.");
    for(const dir of expanded) {
      const collapse=document.createElement("button");
      collapse.textContent="− "+dir;
      collapse.setAttribute("aria-label","Collapse "+dir);
      collapse.onclick=()=>{
        expanded.delete(dir);
        overview(true,true,expanded,dir);
      };
      panel.append(collapse);
    }
    if(expanded.size>1) {
      const all=document.createElement("button");
      all.textContent="Collapse all";
      all.onclick=()=>{overview(true,true);$("group").focus();};
      panel.append(all);
    }
  }
  const loops=Scope.cycleGroups(model);
  const {points,width,height}=Scope.mapLayout(model);
  const files=[...graph.values()];
  const metrics=[
    ["Files",graph.size],["Folders",folders.size],
    ["Lines",files.reduce((sum,f)=>sum+f.lines,0)],
    ["Links",files.reduce((sum,f)=>sum+f.imports.length,0)],
    ["Isolated",files.filter(f=>!f.users.length&&!f.imports.length).length],
    [expanded.size?"Cyclic nodes":grouped?"Cyclic folders":"Cyclic files",loops.size]
  ];
  $("metrics").replaceChildren(...metrics.map(([label,value])=>{
    const tile=document.createElement("div"), n=document.createElement("b");
    n.textContent=value.toLocaleString();
    tile.append(n,label);
    return tile;
  }));
  svg.setAttribute("aria-label",expanded.size?"Folder and file dependencies":grouped?"Folder dependencies":"All files and resolved imports");
  svg.setAttribute("viewBox","0 0 "+width+" "+height);
  function make(tag,attrs,parent=svg,text="") {
    const el=document.createElementNS(svg.namespaceURI,tag);
    for(const [key,value] of Object.entries(attrs)) el.setAttribute(key,value);
    el.textContent=text;
    parent.append(el);
    return el;
  }
  const nodes=new Map();
  const links=make("g",{class:"links"});
  const highlight=make("g",{class:"highlight"});
  // The paths in a batch share a stroke. Draw arrowheads explicitly because
  // marker-end would only decorate the final subpath of each batch.
  const connection=Scope.linkRouter(model,{points,height});
  const direction=$("direction");
  const showImports=()=>direction.value!=="users";
  const showUsers=()=>direction.value!=="imports";
  function paint(parent,only) {
    const batches=[[],[]];
    function flush(i) {
      if(!batches[i].length) return;
      make("path",{d:batches[i].join(" "),fill:"none",stroke:i?"#ff998b":"#90baff",
        "stroke-width":only?3:1.8},parent);
      batches[i]=[];
    }
    function add(from,to) {
      const i=loops.has(from)&&loops.get(from)===loops.get(to)?1:0;
      batches[i].push(connection(from,to));
      if(batches[i].length===256) flush(i);
    }
    if(only) {
      if(showImports()) for(const to of model.get(only).imports) add(only,to);
      if(showUsers()) for(const from of model.get(only).users) if(from!==only || !showImports()) add(from,only);
    } else {
      for(const [from,file] of model) for(const to of file.imports) add(from,to);
    }
    flush(0);
    flush(1);
  }
  paint(links);
  let near=[], hovered, focused;
  function trace() {
    const fallback=direction.value==="both"?null:
      model.has(selected)?selected:Scope.directory(selected);
    const path=hovered||focused||fallback;
    for(const key of near) nodes.get(key).classList.remove("near");
    near=[];
    highlight.replaceChildren();
    svg.classList.toggle("tracing",!!path);
    $("fullPath").textContent=path||"";
    if(!path) return;
    const file=model.get(path);
    if(direction.value!=="both") {
      const count=showImports()?file.imports.length:file.users.length;
      $("fullPath").textContent+=showImports()?" · Imports "+count:" · Used by "+count;
    }
    near=[path,...(showImports()?file.imports:[]),...(showUsers()?file.users:[])];
    for(const key of near) nodes.get(key).classList.add("near");
    paint(highlight,path);
  }
  direction.onchange=trace;
  function labelNode(node,path) {
    const {x,y}=points.get(path);
    const count=model.get(path).files?.length;
    const title=isFolder(path)?"+ "+path:path.split("/").pop();
    const subtitle=isFolder(path)?count+(count===1?" file":" files"):path.slice(0,path.lastIndexOf("/")+1)||"./";
    make("text",{x,y:y-2,fill:node.firstElementChild.getAttribute("stroke")},node,fitLabel(title,20,14,170));
    make("text",{x,y:y+15,fill:"#a7b3c2","font-size":12},node,fitLabel(subtitle,23,12,170));
  }
  // At overview scale only draw shapes. Restore labels when zooming or exporting.
  function labels(root) {
    for(const node of root.querySelectorAll(".item")) {
      if(node.childElementCount===1) labelNode(node,node.getAttribute("aria-label"));
    }
  }
  completeExport=labels;
  for(const [path,{x,y}] of points) {
    const node=make("g",{class:"item",role:"button",tabindex:0,"aria-label":path});
    nodes.set(path,node);
    node.onmouseenter=()=>{hovered=path;trace();};
    node.onmouseleave=()=>{hovered=null;trace();};
    node.onfocus=()=>{focused=path;trace();};
    node.onblur=()=>{focused=null;trace();};
    const color=loops.has(path)?"#ff998b":path===selected?"#b9f582":"#c3d8fc";
    make("rect",{x:x-93,y:y-26,width:186,height:52,rx:9,
      fill:path===selected?"#233626":"#19212c",stroke:color},node);
    node.onclick=()=>{
      if(!isFolder(path)) return select(path);
      expanded.add(path);
      overview(true,true,expanded,model.get(path).files[0]);
    };
    node.onkeydown=e=>{
      if(["Enter"," "].includes(e.key)) { e.preventDefault(); node.onclick(); if(!isFolder(path)) $("focusFile").focus(); }
    };
  }
  let scale=1;
  function zoom(factor,center) {
    const cx=(frame.scrollLeft+frame.clientWidth/2)/scale;
    const cy=(frame.scrollTop+frame.clientHeight/2)/scale;
    const fit=Math.min(1.35,frame.clientWidth/width,frame.clientHeight/height);
    scale=center?Math.max(1,scale):factor?Math.max(fit,Math.min(3,scale*factor)):fit;
    const compact=scale<0.58 && model.size>12;
    svg.classList.toggle("compact",compact);
    if(!compact && !svg.querySelector(".item text")) labels(svg);
    $("fit").textContent="Fit · "+Math.round(scale*100)+"%";
    $("legend").querySelector("span").textContent=compact
      ?"Zoom in or use Locate to read names. Hover or focus to trace links."
      :"Hover or focus to trace links. Drag the background to pan.";
    svg.style.width=width*scale+"px";
    svg.style.height=height*scale+"px";
    frame.scrollLeft=(center?.x??cx)*scale-frame.clientWidth/2;
    frame.scrollTop=(center?.y??cy)*scale-frame.clientHeight/2;
    mapNavigator?.sync();
  }
  function reveal(path) {
    zoom(1,points.get(path));
    nodes.get(path).focus({preventScroll:true});
    frame.scrollIntoView({block:"nearest"});
  }
  $("locate").onsubmit=e=>{
    e.preventDefault();
    const query=$("findNode").value.trim().toLowerCase();
    if(!query) return;
    if(search?.query!==query) {
      const keys=grouped?[...[...folders.keys()].filter(p=>!expanded.has(p)),...graph.keys()]:[...points.keys()];
      const matches=keys.filter(p=>p.toLowerCase().includes(query));
      matches.sort((a,b)=>Number(b.toLowerCase()===query)-Number(a.toLowerCase()===query));
      search={query,matches,cursor:0};
    }
    const {matches,cursor}=search;
    if(!matches.length) {
      $("match").textContent="No matches";
      return;
    }
    const path=matches[cursor];
    search.cursor=(cursor+1)%matches.length;
    if(!points.has(path) && graph.has(path)) {
      expanded.add(Scope.directory(path));
      const original=$("findNode").value;
      overview(true,true,expanded,path,search);
      $("findNode").value=original;
    } else {
      reveal(points.has(path)?path:folders.get(path).files[0]);
    }
    $("match").textContent=(cursor+1)+" of "+matches.length;
  };
  $("more").onclick=()=>zoom(1.5);
  $("less").onclick=()=>zoom(1/1.5);
  $("fit").onclick=()=>zoom(0);
  zoom(0);
  trace();
  mapNavigator=attachNavigator(frame,points,width,height,loops,make,()=>scale,zoom);
  if(focusPath) reveal(focusPath);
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
  completeExport(copy);
  copy.querySelector(".highlight").remove();
  copy.removeAttribute("class");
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
      const item=document.createElement("button");
      const source=document.createElement("span");
      source.textContent="Used by "+file.path;
      item.append(ref,source);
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
  if(!total) results.append(query?"No matches. Try another file or path.":"No missing connections detected.");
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
    summary.textContent=file.missing.length+(file.missing.length===1?" missing file connection":" missing file connections");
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
    $("resume").after($("notice"));
    $("greeting").focus({preventScroll:true});
    window.scrollTo(0,0);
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
  $("status").textContent=nodes.length+" files · "+count+(count===1?" connection":" connections")+" · "+data.aliases.length+(data.aliases.length===1?" alias rule":" alias rules");
  $("config").textContent=data.warning || (data.aliases.length ? data.aliases.length+(data.aliases.length===1?" alias rule":" alias rules")+" from root tsconfig.json" : "Add compilerOptions.paths to a root tsconfig.json to resolve aliases.");
  $("notice").textContent=data.warning || "";
  $("issueCount").textContent=missing;
  $("issueCount").classList.toggle("warning",missing>0);
  $("issueTools").hidden=!missing;
  $("editFolders").hidden=!nodes.some(f=>f.missing.length && !/\.[cm]?[jt]sx?$/i.test(f.path));
  if(!missing) $("filter").value="";
  $("saved").textContent=keep?"Map updated. "+missing+" missing "+(missing===1?"connection.":"connections."):"";
  $("dirs").value=data.directories.join("\n");
  if(!keep) {
    $("filter").value=$("search").value="";
    $("settings").open=$("issues").open=false;
    for(const info of document.querySelectorAll(".toolCard .info")) toggleHelp(info,false);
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
function toggleHelp(info,show) {
  $(info.getAttribute("aria-controls")).hidden=!show;
  info.setAttribute("aria-expanded",String(show));
}
for(const info of document.querySelectorAll(".toolCard .info")) {
  const panel=info.parentElement.querySelector("details");
  info.onclick=()=>{
    toggleHelp(info,!panel.open || info.getAttribute("aria-expanded")!=="true");
    panel.open=true;
  };
  panel.ontoggle=()=>{ if(!panel.open) toggleHelp(info,false); };
}
$("editFolders").onclick=()=>{
  $("settings").open=true;
  $("dirs").focus();
};
$("dirs").oninput=()=>{ $("saved").textContent=""; };
$("filter").oninput=()=>diagnostics();
$("options").onsubmit=async e=>{
  e.preventDefault();
  const id=nextScan();
  try {
    const directories=Scope.includeDirs($("dirs").value.split("\n").map(d=>d.trim()).filter(Boolean));
    await run({...project,directories},id,true);
  } catch(error) {
    if(id===version) {
      $("notice").textContent="";
      $("saved").textContent=error.message;
    }
  }
};
$("folder").onchange=async e=>{
  const id=nextScan();
  const entries=Array.from(e.target.files);
  e.target.value="";
  return readProject(entries,id);
};
const skipped=/(^|\/)(node_modules|\.git|dist|build|vendor|coverage|\.next)\//;
async function readProject(entries,id) {
  const relative=f=>f.webkitRelativePath.split("/").slice(1).join("/");
  const config=entries.find(f=>relative(f)==="tsconfig.json");
  const files=entries.filter(f=>Scope.supported.test(f.name)&&!skipped.test(relative(f)));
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
$("open").onclick=$("dropZone").onclick=()=>$("folder").click();
const drop=$("dropZone");
drop.ondragover=e=>{
  e.preventDefault();
  drop.classList.add("dragging");
};
drop.ondragleave=()=>drop.classList.remove("dragging");
drop.ondrop=async e=>{
  e.preventDefault();
  drop.classList.remove("dragging");
  const id=nextScan();
  const items=e.dataTransfer.items;
  const root=items.length===1 && items[0].webkitGetAsEntry?.();
  if(!root?.isDirectory) {
    $("notice").textContent="Drop one project folder, or choose Open folder.";
    return;
  }
  $("notice").textContent="Finding source files…";
  const entries=[], directories=[root];
  let size=0,count=0;
  try {
    // Browsers can split a directory across multiple readEntries calls.
    for(const dir of directories) {
      const reader=dir.createReader();
      while(id===version) {
        const batch=await new Promise((ok,fail)=>reader.readEntries(ok,fail));
        if(!batch.length) break;
        for(const entry of batch) {
          if(id!==version) return;
          const relative=entry.fullPath.slice(root.fullPath.length+1);
          if(entry.isDirectory) {
            if(!skipped.test(relative+"/")) directories.push(entry);
            continue;
          }
          if(!entry.isFile || (!Scope.supported.test(entry.name)&&relative!=="tsconfig.json")) continue;
          const file=await new Promise((ok,fail)=>entry.file(ok,fail));
          if(id!==version) return;
          size+=file.size;
          if(relative!=="tsconfig.json") count++;
          if(count>2000 || size>25000000) {
            $("notice").textContent="Choose a smaller folder (2,000 source files and 25 MB maximum).";
            return;
          }
          entries.push({name:file.name,size:file.size,webkitRelativePath:root.name+"/"+relative,text:()=>file.text()});
        }
      }
    }
    if(id===version) await readProject(entries,id);
  } catch {
    if(id===version) $("notice").textContent="Could not read the dropped folder. Try Open folder.";
  }
};
$("search").oninput=list;
$("save").onclick=()=>download(new Blob([JSON.stringify([...graph.values()],null,2)],{type:"application/json"}),"reposcope.json");
function demoFiles() {
  return new Map([
    ["src/cart.ts",'import { money } from "./lib/money";\nimport { tax } from "./lib/tax";\nexport const total = n => money(n + tax(n));'],
    ["src/lib/money.ts","export const money = n => n.toFixed(2);"],
    ["src/lib/tax.ts","export const tax = n => n * 0.19;"],
    ["src/pages/Checkout.tsx",'import { total } from "../cart";'],
    ["src/pages/Basket.tsx",'import { total } from "../cart";'],
    ["tests/cart.test.ts",'import { total } from "../src/cart";'],
    ["src/main.tsx",'import "./pages/Checkout";\nimport "./pages/Basket";']
  ]);
}
$("demo").onclick=()=>{
  nextScan();
  const files=demoFiles();
  display({name:"orbit-store",demo:true,files,aliases:[],directories:[]},Scope.analyze(files));
};

// The miniature is a six-file slice of the same sample used in the explorer.
function setupPreview() {
  const files=demoFiles();
  files.delete("src/main.tsx");
  const sample=Scope.analyze(files);
  const center=sample.get("src/cart.ts");
  const order=[...center.users,...center.imports,center.path];
  const positions=[[17,19.33],[17,50],[17,80.67],[83,33],[83,67],[50,50]];
  const paths=$("mini").querySelectorAll("path");
  let active;
  function highlight(path) {
    active=path;
    const file=sample.get(path);
    for(const [i,key] of order.entries()) {
      const direction=file.users.includes(key)?"in":file.imports.includes(key)?"out":"";
      buttons[i].className=direction;
      buttons[i].setAttribute("aria-pressed",String(key===path));
      if(paths[i]) {
        const connected=path===center.path||key===path;
        const outgoing=path===center.path?i>=center.users.length:i<center.users.length;
        paths[i].setAttribute("class",connected?(outgoing?"out":"active"):"");
      }
    }
    const n=file.users.length;
    $("summary").textContent=n+" direct "+(n===1?"dependent":"dependents")+" · "+file.imports.length+(file.imports.length===1?" import":" imports");
  }
  const buttons=order.map((path,i)=>{
    const b=document.createElement("button");
    b.textContent=path.split("/").pop();
    b.title=path;
    b.style.left=positions[i][0]+"%";
    b.style.top=positions[i][1]+"%";
    b.onclick=()=>highlight(path);
    $("mini").append(b);
    return b;
  });
  highlight(center.path);
  $("explore").onclick=()=>{
    $("demo").click();
    select(active);
  };
}
setupPreview();

const icons=[
  "M4 5h6v5H4z M14 14h6v5h-6z M7 10v6h7",
  "M3 12h17m-6-6 6 6-6 6M4 6h4M4 18h4",
  "M20 10a8 8 0 0 0-14-4L4 9m0-5v5h5M4 14a8 8 0 0 0 14 4l2-3m0 5v-5h-5",
  "M4 20V11M12 20V4M20 20v-6",
  "M16 16l5 5M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M10 6v5m0 3v.1",
  "M12 3v12m-5-5 5 5 5-5M4 15v6h16v-6"
];
document.querySelectorAll("#features article").forEach((card,i)=>{
  const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
  svg.setAttribute("viewBox","0 0 24 24");
  svg.setAttribute("aria-hidden","true");
  const path=document.createElementNS(svg.namespaceURI,"path");
  path.setAttribute("d",icons[i]);
  svg.append(path);
  card.prepend(svg);
});

$("stats").onclick=async()=>{
  const button=$("stats");
  button.disabled=true;
  $("counts").textContent="Loading…";
  try {
    const response=await fetch("https://api.github.com/repos/17afzl/RepoScope",
      {credentials:"omit",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(8000)});
    if(!response.ok) throw Error();
    const {stargazers_count:stars,forks_count:forks}=await response.json();
    if(!Number.isInteger(stars)||!Number.isInteger(forks)) throw Error();
    $("counts").textContent=stars+(stars===1?" star":" stars")+" · "+forks+(forks===1?" fork":" forks");
    button.hidden=true;
  } catch {
    $("counts").textContent="Stats unavailable. Try again when online.";
    button.disabled=false;
  }
};
if(new URLSearchParams(location.search).get("view")!=="demo") showHome(true);
else $("demo").click();
