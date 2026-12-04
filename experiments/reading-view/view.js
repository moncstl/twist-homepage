import {buildView,normalize,defaults,goals,levels,presets,rhythms} from "./reading-model.js";
const key="twist-reading-view-v1";
const $=id=>document.getElementById(id);
const fields=["rhythm","level","goal","last"];
let prefs=defaults;
try{prefs=normalize(JSON.parse(localStorage.getItem(key)));}catch{}
for(const [field,options] of Object.entries({rhythm:rhythms,level:levels,goal:goals})){
  for(const [k,label] of Object.entries(options)) $(field).add(new Option(Array.isArray(label)?label[0]:label,k));
}
function el(tag,text,className){
  const node=document.createElement(tag); if(text) node.textContent=text;
  if(className) node.className=className;
  return node;
}
function render(announce){
  const v=buildView(prefs);
  for(const f of fields) $(f).value=v.p[f];
  $("crumb").textContent=[rhythms[v.p.rhythm][0],levels[v.p.level],goals[v.p.goal]].join(" / ");
  $("dash-title").textContent=v.heading;
  $("dash-desc").textContent=v.sub;
  $("review").hidden=v.day||v.p.goal==="learn";
  $("next").textContent=v.next?"다음 점검일 "+v.next:"다음 점검일";
  $("review-note").textContent=v.next?"이 날짜는 달력상의 점검 기준일입니다. 휴장 조정·알림·주문은 하지 않습니다.":"마지막 점검일을 넣으면 기준일을 계산합니다.";
  $("cards").replaceChildren(...v.items.map((x,i)=>{
    const card=el("article","","card"), cap=el("span",String(i+1).padStart(2,"0"),"step"),
      link=el("a",x.link[0]+" ↗");
    link.href="../../index.html"+x.link[1];
    card.append(cap,el("h3",x.title),el("p",x.detail),link);
    return card;
  }));
  if(announce) $("status").textContent=v.heading+" 화면을 표시합니다.";
}
function update(value){
  prefs=normalize(value);
  try{localStorage.setItem(key,JSON.stringify(prefs));}catch{}
  render(true);
}
for(const f of fields) $(f).addEventListener("change",()=>update({...prefs,[f]:$(f).value}));
$("presets").addEventListener("click",event=>{
 const preset=event.target.closest("button")?.dataset.preset;
 if(preset && Object.hasOwn(presets,preset)) update({...prefs,...presets[preset]});
});
$("reset").addEventListener("click",()=>update(defaults));
render(false);
