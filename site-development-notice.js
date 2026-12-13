/* 상단 한 줄 공지 — 2026-12-12 UI·UX 2단계 #21
 *
 * 예전에는 하루 한 번 모달 창(autofocus)이 첫 화면을 가렸다. 이제는 화면을 가리지 않는
 * 한 줄 띠로 띄우고, '다시 보지 않기'를 누르면 이 브라우저에 그 선택을 저장한다.
 */
(() => {
  'use strict';
  const KEY_HIDE = 'twist:development-notice:hide';
  try { if (localStorage.getItem(KEY_HIDE) === '1') return; } catch {}

  const english = /^en(?:-|$)/i.test(document.documentElement.lang);
  const bar = document.createElement('div');
  bar.id = 'site-development-notice';
  bar.className = 'sdn-bar';
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', english ? 'Site notice' : '사이트 공지');

  const text = document.createElement('p');
  text.className = 'sdn-text';
  text.innerHTML = english
    ? '<b>We’re building a better version.</b> Screens and numbers are checked every day, and every figure shows when it was last confirmed.'
    : '<b>지금, 더 나은 판을 만들고 있습니다.</b> 화면과 숫자를 매일 손보고, 모든 수치에 마지막 확인 시점을 함께 적습니다.';

  const actions = document.createElement('div');
  actions.className = 'sdn-actions';

  const never = document.createElement('button');
  never.type = 'button';
  never.className = 'sdn-never';
  never.textContent = english ? 'Don’t show again' : '다시 보지 않기';
  never.addEventListener('click', () => {
    try { localStorage.setItem(KEY_HIDE, '1'); } catch {}
    bar.remove();
  });

  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'sdn-close';
  close.setAttribute('aria-label', english ? 'Dismiss notice' : '공지 닫기');
  close.textContent = '×';
  close.addEventListener('click', () => bar.remove());

  actions.append(never, close);
  bar.append(text, actions);

  /* @private-only:start */
  // 개발 노트는 개인용 빌드에서만 붙는다. 상업용 빌드는 이 블록 자체가 빠진다.
  if (document.documentElement.dataset.build === 'private') {
    const notes = document.createElement('a');
    notes.className = 'sdn-link';
    notes.setAttribute('data-private-only', '');
    notes.href = english ? 'notes.html?lang=en' : 'notes.html';
    notes.textContent = english ? 'Dev notes' : '개발 노트';
    bar.insertBefore(notes, actions);
  }
  /* @private-only:end */

  const mount = () => {
    const skip = document.querySelector('a.skip');
    if (skip && skip.nextSibling) skip.after(bar);
    else document.body.prepend(bar);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true });
  else mount();
})();
