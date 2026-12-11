(() => {
  'use strict';
  const key = 'twist:development-notice:seen-kst:v3';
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
  const small = document.createElement('p');
  const form = document.createElement('form');
  const button = document.createElement('button');
  dialog.id = 'site-development-notice';
  title.id = 'site-development-notice-title';
  description.id = 'site-development-notice-description';
  dialog.setAttribute('aria-labelledby', title.id);
  dialog.setAttribute('aria-describedby', description.id);
  title.textContent = english ? 'We’re building a better version' : '지금, 더 나은 판을 만들고 있습니다';
  description.textContent = english
    ? 'We check the screens and the numbers every day. Every figure shows when it was last confirmed. If something looks off, tell us — that becomes the next fix.'
    : '화면과 숫자를 매일 손보고 있습니다. 모든 수치에는 마지막 확인 시점을 함께 적습니다. 불편한 점이 보이면 편하게 알려주세요. 그게 다음 수정 순서가 됩니다.';
  small.className = 'sdn-small';
  small.textContent = english ? 'This notice appears once a day.' : '이 안내는 하루에 한 번만 표시됩니다.';
  form.method = 'dialog';
  button.type = 'submit';
  button.autofocus = true;
  button.textContent = english ? 'Explore' : '둘러보기';
  form.append(button);
  /* @private-only:start */
  // 개발 노트는 개인용 빌드에서만 붙는다. 상업용 빌드는 이 블록 자체가 빠진다.
  if (document.documentElement.dataset.build === 'private') {
    const notes = document.createElement('a');
    notes.className = 'sdn-link';
    notes.setAttribute('data-private-only', '');
    notes.href = english ? 'notes.html?lang=en' : 'notes.html';
    notes.textContent = english ? 'Dev notes' : '개발 노트';
    form.prepend(notes);
  }
  /* @private-only:end */
  dialog.append(title, description, form, small);
  // ESC는 <dialog> 기본 동작, 바깥(백드롭) 클릭도 닫기로 둔다.
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => {
    dialog.remove();
  }, {once: true});
  document.body.append(dialog);
  dialog.showModal();
  try { localStorage.setItem(key, day); } catch {}
  try { sessionStorage.setItem(key, day); } catch {}
})();
