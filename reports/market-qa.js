export function delta(values) {
 if (!Array.isArray(values) || values.length!==6 || values.some(x=>!Number.isFinite(x)||x<0||x>100)) throw Error("현재·목표 비중을 각각 입력하세요.");
 const b=values.filter((_,i)=>i%2===0),t=values.filter((_,i)=>i%2===1);
 if (b.concat(t).some(n=>!Number.isSafeInteger(Math.round(n*100)))||[b,t].some(a=>Math.abs(a.reduce((x,v)=>x+v,0)-100)>.010001)) throw Error("현금을 포함한 현재와 목표 비중의 합은 각각 100%여야 합니다.");
 return t.map((x,i)=>Math.round((x-b[i])*100)/100);
}
if(typeof document!=="undefined"){
 const form=document.querySelector("#qa-balance");
 form?.addEventListener("submit",e=>e.preventDefault());
 document.querySelector("#qa-calc")?.addEventListener("click",()=>{
  const out=document.querySelector("#qa-output");
  try{ const d=delta(Array.from(form.querySelectorAll("input"),x=>x.valueAsNumber));
   out.textContent=d.map((v,i)=>["성장주","기타 자산","현금"][i]+" "+(v>0?"+":"")+v+"%p").join(" · ");
  }catch(e){out.textContent=e.message;}
 });
}
