(() => {
  const root=document.querySelector('#v3-root'), latest=document.querySelector('#desktop-latest'), note=document.querySelector('#archive-caution');
  if(!root||!latest||!note)return;
  const open=()=>{
    const quotes=root.querySelector('#top');
    if(!quotes)return false;
    if(latest.parentNode!==quotes.parentNode)quotes.before(latest,note);
    latest.hidden=false;note.hidden=false;
    return true;
  };
  if(open())return;
  const watcher=new MutationObserver(()=>{if(open())watcher.disconnect();});
  watcher.observe(root,{childList:true,subtree:true});
  setTimeout(()=>{
    watcher.disconnect();
    if(latest.hidden){root.after(latest,note);latest.hidden=false;note.hidden=false;}
  },7000);
})();
