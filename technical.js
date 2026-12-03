(function(){
'use strict';
function sma(values,n){
  let sum=0;
  return values.map((x,i)=>{
    sum+=x;if(i>=n)sum-=values[i-n];
    return i<n-1?null:sum/n;
  });
}
function ema(values,n){
  let last=null,sum=0;
  return values.map((x,i)=>{
    if(i<n){sum+=x;if(i<n-1)return null;last=sum/n;}
    else last+=(x-last)*2/(n+1);
    return last;
  });
}
function analyze(rows){
  const v=rows.map(r=>r[4]), averages=Object.fromEntries([5,20,60,120].map(n=>[n,sma(v,n)]));
  const base=averages[20], bb=base.map((x,i)=>{
    if(x===null)return null;
    let sum=0;for(let j=i-19;j<=i;j++)sum+=(v[j]-x)**2;
    const k=2*Math.sqrt(sum/20);return [x-k,x+k];
  });
  const e12=ema(v,12),e26=ema(v,26), macd=e26.map((x,i)=>x===null?null:e12[i]-x);
  const signal=Array(Math.min(25,v.length)).fill(null).concat(ema(macd.filter(x=>x!==null),9));
  let gain=0,loss=0;
  const rsi=v.map((x,i)=>{
    if(!i)return null;
    const delta=x-v[i-1],up=Math.max(0,delta),down=Math.max(0,-delta);
    if(i<=14){gain+=up;loss+=down;if(i<14)return null;gain/=14;loss/=14;}
    else {gain=(gain*13+up)/14;loss=(loss*13+down)/14;}
    return loss===0?(gain===0?50:100):100-100/(1+gain/loss);
  });
  const crosses=v.map((_,i)=>i>0&&averages[20][i-1]!==null?
    (averages[5][i]>averages[20][i]&&averages[5][i-1]<=averages[20][i-1]?'up':
     averages[5][i]<averages[20][i]&&averages[5][i-1]>=averages[20][i-1]?'down':null):null);
  return {averages,bb,macd,signal,rsi,crosses};
}
window.RadarTechnical={analyze,sma};
})();
