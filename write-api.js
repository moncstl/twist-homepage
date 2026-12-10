/* 쓰기 API 경계 — write-api.js (2026-12-11)
 *
 * 글·댓글을 서버로 보내는 유일한 통로. 서버 주소가 없거나 인증 확인이 안 됐으면
 * **요청을 만들지 않고** 실패한다(fail-closed). 서버(Cloudflare Worker)는 같은 요청에 대해
 * 세션·토큰을 다시 검사해야 하며, 이 파일의 검사는 화면 편의일 뿐이다.
 */
(() => {
  'use strict';
  const base = () => (window.WRITE_API_URL || '').replace(/\/$/, '');

  async function post(path, payload) {
    const api = base();
    if (!api) throw new Error('서버가 아직 연결되지 않았습니다.');
    const auth = window.SiteWriteAuth;
    if (!auth || !auth.requireOwner()) throw new Error('글쓰기 권한이 없습니다.');
    const res = await fetch(api + path, {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.status === 401 || res.status === 403) throw new Error('글쓰기 권한이 없습니다.');
    if (!res.ok) throw new Error('저장하지 못했습니다.');
    return res.json().catch(() => ({}));
  }

  window.SiteWriteApi = {
    postComment: (post_id, body, parent_id) => post('/api/comments', { post_id, body, parent_id: parent_id || null }),
    postPost: (title, body) => post('/api/posts', { title, body }),
  };
})();
