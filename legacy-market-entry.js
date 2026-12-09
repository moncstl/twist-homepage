(() => {
  // Only the old landing page is superseded. Analytical deep links keep their addresses.
  if (new URLSearchParams(location.search).get('archive')==='1') return;
  const redirect=()=>{
    if (!location.hash || location.hash==='#view/home') location.replace('./index.html');
  };
  redirect();
  addEventListener('hashchange',redirect);
})();
