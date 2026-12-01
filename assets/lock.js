// 사이트 잠금 해제: <script id="locked">의 암호문을 암호로 풀어 <main>에 넣는다.
// 암호에서 만든 키는 이 기기(localStorage)에만 저장해 다음 페이지부터는 다시 묻지 않는다.
(function () {
  const KEY = 'com2-lock-key';
  const holder = document.getElementById('locked');
  const main = holder.parentElement;
  const data = JSON.parse(holder.textContent);
  const gate = document.getElementById('lock-gate');
  const msg = document.getElementById('lock-msg');
  const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const toB64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));

  // 잠그기 버튼은 이 스크립트보다 아래(푸터)에 있으므로 문서 전체에서 클릭을 받는다.
  document.addEventListener('click', e => {
    if (!e.target.closest('#lock-now')) return;
    try { localStorage.removeItem(KEY); } catch (err) {}
    location.reload();
  });

  async function open(raw) {
    const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(data.iv) }, key, b64(data.ct));
    return new TextDecoder().decode(plain);
  }

  async function show(html) {
    main.innerHTML = html;
    // innerHTML로 넣은 <script>는 실행되지 않으므로 순서대로 다시 만들어 실행한다.
    for (const old of [...main.querySelectorAll('script')]) {
      const s = document.createElement('script');
      for (const a of old.attributes) s.setAttribute(a.name, a.value);
      s.textContent = old.textContent;
      const loaded = old.src ? new Promise(r => { s.onload = s.onerror = r; }) : null;
      old.replaceWith(s);
      if (loaded) await loaded;
    }
    if (location.hash) { const t = document.getElementById(location.hash.slice(1)); if (t) t.scrollIntoView(); }
  }

  async function start() {
    let saved = null;
    try { saved = localStorage.getItem(KEY); } catch (e) {}
    if (saved) {
      try { return await show(await open(b64(saved))); } catch (e) { try { localStorage.removeItem(KEY); } catch (e2) {} }
    }
    gate.hidden = false;
    document.getElementById('lock-pw').focus();
  }

  gate.addEventListener('submit', async e => {
    e.preventDefault();
    const pw = document.getElementById('lock-pw').value;
    msg.textContent = '확인 중…';
    try {
      const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
      const raw = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: b64(data.salt), iterations: data.iter }, base, 256);
      const html = await open(raw);
      try { localStorage.setItem(KEY, toB64(raw)); } catch (e2) {}
      await show(html);
    } catch (err) {
      msg.textContent = '암호가 맞지 않습니다. 다시 입력해 주세요.';
      document.getElementById('lock-pw').select();
    }
  });

  if (!window.crypto || !crypto.subtle) {
    gate.hidden = false;
    msg.textContent = '이 브라우저에서는 잠금 해제를 할 수 없습니다. 최신 크롬·엣지·사파리로 열어 주세요.';
    return;
  }
  start();
})();
