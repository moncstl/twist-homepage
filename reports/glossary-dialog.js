(() => {
  'use strict';
  if (typeof HTMLDialogElement === 'undefined' || !HTMLDialogElement.prototype.showModal) return;
  const controls = [...document.querySelectorAll('a[data-glossary-term]')];
  const ids = new Set(['eps','lifo','backlog','operating-cash-flow','percentage-point','futures','etf-nav','free-cash-flow','operating-profit','contract-assets']);
  if (!controls.length) return;
  const assets = new URL('../glossary/cards/', document.baseURI);
  const dialog = document.createElement('dialog');
  dialog.id = 'term-card-dialog';
  dialog.className = 'term-dialog';
  dialog.setAttribute('aria-labelledby', 'term-dialog-title');
  dialog.innerHTML = '<div class="term-dialog-head"><h2 id="term-dialog-title">용어 카드</h2><button type="button" class="term-dialog-close" aria-label="용어 카드 닫기" autofocus>닫기</button></div><div class="term-dialog-body" aria-live="polite"><p class="term-dialog-description"></p><img class="term-dialog-image" hidden alt=""></div><p class="term-dialog-footer"><a href="../glossary/index.html">그림 용어집 전체 보기</a></p>';
  document.body.append(dialog);
  const title = dialog.querySelector('h2');
  const close = dialog.querySelector('button');
  const description = dialog.querySelector('.term-dialog-description');
  const image = dialog.querySelector('img');
  const glossary = dialog.querySelector('.term-dialog-footer a');
  let opener = null, sequence = 0, manifest = null;
  function getManifest() {
    if (!manifest) manifest = fetch(new URL('manifest.json', assets)).then(response => {
      if (!response.ok) throw Error('Glossary manifest unavailable');
      return response.json();
    }).catch(error => { manifest = null; throw error; });
    return manifest;
  }
  function entryFrom(data, id) {
    const entries = data.cards || data.terms || data;
    const entry = Array.isArray(entries) ? entries.find(x => x.id === id) : entries[id];
    if (![entry?.title, entry?.alt, entry?.description].every(x => typeof x === 'string' && x.trim())) throw Error('Missing glossary entry');
    return entry;
  }
  function fallback(link, active) {
    if (active !== sequence || !dialog.open) return;
    description.textContent = '이 화면에서 카드를 불러오지 못했습니다. 그림 용어집에서 같은 항목을 볼 수 있습니다.';
    image.hidden = true;
    glossary.href = link.href;
    glossary.textContent = '그림 용어집에서 이 항목 보기';
  }
  image.addEventListener('error', () => {
    if (dialog.open && opener) fallback(opener, sequence);
  });
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    sequence++;
    const restore = opener;
    opener = null;
    if (restore?.isConnected) restore.focus({preventScroll:true});
  });
  for (const link of controls) {
    const id = link.dataset.glossaryTerm;
    if (!ids.has(id)) continue;
    link.setAttribute('aria-haspopup', 'dialog');
    link.setAttribute('aria-controls', dialog.id);
    link.addEventListener('click', event => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.defaultPrevented) return;
      if (dialog.open) return;
      try { dialog.showModal(); } catch { return; }
      event.preventDefault();
      opener = link;
      const active = ++sequence;
      title.textContent = link.dataset.termLabel;
      description.textContent = '그림 카드를 불러오고 있습니다.';
      glossary.href = '../glossary/index.html';
      glossary.textContent = '그림 용어집 전체 보기';
      image.hidden = true;
      image.removeAttribute('src');
      getManifest().then(data => {
        if (active !== sequence || !dialog.open) return;
        const entry = entryFrom(data, id);
        title.textContent = entry.title;
        description.textContent = entry.description;
        image.alt = entry.alt;
        image.hidden = false;
        image.src = new URL(id + '.png', assets).href;
      }).catch(() => fallback(link, active));
    });
  }
})();
