(() => {
  const mode=new URLSearchParams(location.search).get('view');
  if(mode==='mobile'||!matchMedia('(min-width: 781px)').matches)return;
  if(location.hash&&!/^#(?:view|stock|story|search|detail)\//.test(location.hash))return;
  location.replace('./desktop-dashboard.html'+location.hash);
})();
