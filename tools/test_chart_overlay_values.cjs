const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const path=require('node:path');
const ctx={window:{}};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..','technical.js'),'utf8'),ctx);
const v=Array.from({length:152},(_,i)=>50+(i%13)*3+Math.floor(i/5)-(i%7)*2);
const result=ctx.window.RadarTechnical.analyze(v.map(x=>[null,null,null,null,x]));
const mean=a=>a.reduce((s,n)=>s+n,0)/a.length;
const near=(a,b)=>{if(b===null) assert.equal(a,null);else assert(Math.abs(a-b)<1e-9,[a,b]);};
function ema(values,n){
  const a=[];
  for(let i=0;i<values.length;i++) a.push(i<n-1?null:i===n-1?mean(values.slice(0,n)):values[i]*(2/(n+1))+a[i-1]*(1-2/(n+1)));
  return a;
}
const f=ema(v,12),s=ema(v,26),m=f.map((x,i)=>i<25?null:x-s[i]);
const sig=ema(m.slice(25),9);
const delta=v.slice(1).map((x,i)=>x-v[i]), loss=x=>Math.max(-x,0), gain=x=>Math.max(x,0);
for(let i=0;i<v.length;i++){
  const avg=(n,j=i)=>j+1<n?null:mean(v.slice(j+1-n,j+1));
  for(const n of [5,20,60,120])near(result.averages[n][i],avg(n));
  const cross=(j)=>avg(5,j)-avg(20,j);
  assert.equal(result.crosses[i],i<20?null:cross(i)>0&&cross(i-1)<=0?'up':cross(i)<0&&cross(i-1)>=0?'down':null);
  if(i<19)near(result.bb[i],null);else {
    const a=avg(20), w=v.slice(i-19,i+1), r=2*Math.sqrt(mean(w.map(x=>Math.pow(x,2)))-a*a);
    near(result.bb[i][0],a-r);near(result.bb[i][1],a+r);
  }
  near(result.macd[i],m[i]);near(result.signal[i],i<25?null:sig[i-25]);
  if(i<14)near(result.rsi[i],null);else{
    // Closed-form Wilder smoothing, independently of iterative library state.
    const w=(fn)=>mean(delta.slice(0,14).map(fn))*Math.pow(13/14,i-14)+delta.slice(14,i).reduce((sum,d,j)=>sum+fn(d)/14*Math.pow(13/14,i-15-j),0);
    const g=w(gain), l=w(loss);
    near(result.rsi[i],100*g/(g+l));
  }
}
for(const [sign,expected] of [[1,100],[0,50],[-1,0]]){
  const r=ctx.window.RadarTechnical.analyze(Array.from({length:15},(_,i)=>[null,null,null,null,100+sign*i]));
  near(r.rsi[14],expected);
}
console.log('152 independent rows: MA5/20/60/120, Bollinger population stddev, RSI Wilder, MACD + signal, crossovers');
