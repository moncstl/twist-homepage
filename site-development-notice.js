(() => {
  'use strict';
  const key = 'twist:development-notice:seen-kst:v2';
  const day = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Seoul', dateStyle: 'short'
  }).format(new Date());
  try { if (localStorage.getItem(key) === day) return; } catch {}
  try { if (sessionStorage.getItem(key) === day) return; } catch {}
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
  title.textContent = english ? 'We’re improving this site' : '지금 더 나은 판을 만들고 있습니다';
  description.textContent = english
    ? 'We’re checking the site’s screens and data. When a reference date is shown, use it to tell when the data applies.'
    : '화면과 데이터를 점검하고 있습니다. 자료를 보실 때 화면에 표시된 기준일을 함께 확인해 주세요.';
  form.method = 'dialog';
  button.type = 'submit';
  button.autofocus = true;
  button.textContent = english ? 'Explore the site' : '둘러보기';
  form.append(button);
  dialog.append(title, description, form);
  dialog.addEventListener('close', () => {
    dialog.remove();
  }, {once: true});
  document.body.append(dialog);
  dialog.showModal();
  try { localStorage.setItem(key, day); } catch {}
  try { sessionStorage.setItem(key, day); } catch {}
})();
