(() => {
  'use strict';
  const key = 'twist:development-notice:v1';
  try { if (sessionStorage.getItem(key) === 'dismissed') return; } catch {}
  const dialog = document.createElement('dialog');
  if (typeof dialog.showModal !== 'function') return;
  const english = /^en(?:-|$)/i.test(document.documentElement.lang);
  const title = document.createElement('h2');
  const description = document.createElement('p');
  const form = document.createElement('form');
  const button = document.createElement('button');
  dialog.id = 'site-development-notice';
  title.id = 'site-development-notice-title';
  description.id = 'site-development-notice-description';
  dialog.setAttribute('aria-labelledby', title.id);
  dialog.setAttribute('aria-describedby', description.id);
  title.textContent = english ? 'Site under development' : '시스템 개발 중';
  description.textContent = english
    ? 'We’re still building the site. Some data and features may be incomplete.'
    : '일부 데이터와 기능은 아직 준비 중입니다.';
  form.method = 'dialog';
  button.type = 'submit';
  button.autofocus = true;
  button.textContent = english ? 'Continue to the site' : '홈페이지 보기';
  form.append(button);
  dialog.append(title, description, form);
  dialog.addEventListener('close', () => {
    try { sessionStorage.setItem(key, 'dismissed'); } catch {}
    dialog.remove();
  }, {once: true});
  document.body.append(dialog);
  dialog.showModal();
})();
