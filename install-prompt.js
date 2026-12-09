/* 홈 화면에 추가 — PC·모바일 공통 (의존성 없음) */
(function () {
  var KEY_DISMISS = 'installPromptDismissedAt';
  var deferred = null;

  function isStandalone() {
    return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
      window.navigator.standalone === true;
  }
  function isIOS() {
    return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }
  function setState(state) {
    var els = document.querySelectorAll('[data-install-slot]');
    for (var i = 0; i < els.length; i++) {
      els[i].hidden = (state === 'done');
      els[i].dataset.state = state;
      var label = els[i].querySelector('[data-install-label]');
      if (label) label.textContent = state === 'ios' ? '홈 화면에 추가' : '앱으로 설치';
    }
  }
  function openSheet(kind) {
    var tpl = document.getElementById('install-sheet');
    if (!tpl || !tpl.content) { alert('브라우저 메뉴에서 "홈 화면에 추가"를 선택해 주세요.'); return; }
    var dlg = tpl.content.cloneNode(true).firstElementChild;
    var body = dlg.querySelector('[data-ios]');
    var gen = dlg.querySelector('[data-generic]');
    if (kind === 'ios') { if (body) body.hidden = false; if (gen) gen.hidden = true; }
    else { if (body) body.hidden = true; if (gen) gen.hidden = false; }
    document.body.appendChild(dlg);
    if (dlg.showModal) dlg.showModal();
    dlg.addEventListener('close', function () { dlg.remove(); }, { once: true });
  }

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault(); deferred = e;
    if (!isStandalone()) setState('install');
  });
  window.addEventListener('appinstalled', function () { deferred = null; setState('done'); });

  document.addEventListener('click', function (e) {
    var btn = e.target.closest && e.target.closest('[data-install]');
    if (!btn) return;
    if (isStandalone()) return;
    if (deferred && deferred.prompt) {
      deferred.prompt();
      Promise.resolve(deferred.userChoice).then(function (res) {
        deferred = null;
        if (res && res.outcome === 'accepted') setState('done');
        else { try { localStorage.setItem(KEY_DISMISS, String(Date.now())); } catch (err) {} setState('done'); }
      }).catch(function () {});
      return;
    }
    openSheet(isIOS() ? 'ios' : 'generic');
  });

  document.addEventListener('DOMContentLoaded', function () {
    if (isStandalone()) { setState('done'); return; }
    setState(isIOS() ? 'ios' : 'install');
  });
})();
