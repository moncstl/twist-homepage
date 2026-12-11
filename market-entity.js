/* Public master identity: kind + code. Never infer a code from display text. */
(function(root){
  const patterns=Object.freeze({
    stock:/^(?:[A-Z0-9]{6}|[A-Z][A-Z0-9.\-]{0,14})$/,
    etf:/^[A-Z0-9]{6}$/,
    sector:/^[0-9]{1,6}$/,
    index:/^(?:KOSPI|KOSDAQ)$/
  });
  function action(kind,code,name,base='market-detail.html'){
    if(!Object.hasOwn(patterns,kind)||typeof code!=='string'||!patterns[kind].test(code))return null;
    const label=String(name||code).trim()||code;
    return {kind,code,label,href:base+'#detail/'+kind+'/'+encodeURIComponent(code),text:'상세 보기',aria:label+' 상세 보기'};
  }
  const api=Object.freeze({action});
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.RadarEntityAction=api;
})(globalThis);
