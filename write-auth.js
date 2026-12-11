/* 사이트 글쓰기 권한 — write-auth.js (2026-12-11)
 *
 * 원칙: 인증 전에는 글쓰기·편집 UI를 **아예 숨긴다**(비활성 버튼도 두지 않는다).
 *       화면에서 숨기는 것은 편의일 뿐 보안이 아니다. 실제 차단은 서버(Worker)가
 *       세션·토큰을 검사해서 해야 하고, 이 파일은 그 검사 결과를 화면에 반영한다.
 *
 * 서버가 붙으면:
 *   window.WRITE_API_URL = 'https://<worker>.workers.dev';
 *   window.SiteWriteAuth.check();  // GET /api/whoami → { owner: true|false }
 * 서버가 없으면 잠금 유지(fail-closed).
 */
(() => {
  'use strict';
  const listeners = new Set();
  let owner = false;
  let checked = false;

  const emit = () => listeners.forEach(fn => { try { fn(owner); } catch (_) {} });

  async function check() {
    const api = (window.WRITE_API_URL || '').replace(/\/$/, '');
    if (!api) { checked = true; owner = false; emit(); return owner; }
    try {
      const res = await fetch(api + '/api/whoami', { credentials: 'include', cache: 'no-store' });
      const body = res.ok ? await res.json() : null;
      owner = !!(body && body.owner === true);
    } catch (_) {
      owner = false;
    }
    checked = true;
    emit();
    return owner;
  }

  /** 소유자일 때만 요소를 보여 준다. 인증 전에는 hidden 을 유지한다. */
  function revealForOwner(el) {
    if (!el) return;
    const apply = (isOwner) => {
      if (isOwner) el.removeAttribute('hidden');
      else el.setAttribute('hidden', '');
    };
    listeners.add(apply);
    apply(owner);
  }

  /** 쓰기 동작 직전에 부르는 방어선. 소유자가 아니면 실행하지 않고 false. */
  function requireOwner() {
    if (owner) return true;
    emit();
    return false;
  }

  window.SiteWriteAuth = {
    check,
    isOwner: () => owner,
    isChecked: () => checked,
    onChange: (fn) => { listeners.add(fn); fn(owner); return () => listeners.delete(fn); },
    revealForOwner,
    requireOwner,
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => { check(); }, { once: true });
  } else {
    check();
  }
})();
