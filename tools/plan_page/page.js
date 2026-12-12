{
  const tabs = [...document.querySelectorAll('section.tab')];
  const links = [...document.querySelectorAll('nav a')];
  const show = () => {
    const h = location.hash.slice(1);
    const id = tabs.some((t) => t.id === h) ? h : document.body.dataset.tab;
    tabs.forEach((t) => t.classList.toggle('on', t.id === id));
    links.forEach((a) => {
      if (a.getAttribute('href') === '#' + id) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
  };
  window.addEventListener('hashchange', () => {
    show();
    window.scrollTo({ top: document.querySelector('nav').offsetTop, behavior: 'auto' });
  });
  show();

  const form = document.getElementById('reply');
  if (form) {
    const key = form.dataset.key;
    const msg = document.getElementById('msg');
    const notes = document.getElementById('notes');
    const qs = [...form.querySelectorAll('fieldset.q')];
    const compose = () => {
      const picks = qs.map((q, n) => n + 1 + ' ' + (q.querySelector('input:checked')?.value || '?'));
      const extra = notes.value.trim();
      msg.textContent = msg.dataset.lead + ' ' + picks.join('; ') + '.' + (extra ? '\nAlso: ' + extra : '');
    };
    const save = () => {
      try {
        const picks = qs.map((q) => q.querySelector('input:checked')?.value || '');
        localStorage.setItem(key, JSON.stringify({ picks, notes: notes.value }));
      } catch {
        // Storage can be missing in the viewer; the reply still works.
      }
    };
    try {
      const saved = JSON.parse(localStorage.getItem(key) || 'null');
      if (saved) {
        qs.forEach((q, n) => {
          const want = saved.picks && saved.picks[n];
          const input = [...q.querySelectorAll('input')].find((i) => i.value === want);
          if (input) input.checked = true;
        });
        notes.value = saved.notes || '';
      }
    } catch {
      // Nothing saved, or storage is missing.
    }
    form.addEventListener('change', () => {
      compose();
      save();
    });
    notes.addEventListener('input', () => {
      compose();
      save();
    });
    compose();
    document.getElementById('copy').addEventListener('click', async () => {
      const m = document.getElementById('cmsg');
      try {
        await navigator.clipboard.writeText(msg.textContent);
        m.textContent = 'Copied. Paste it into the chat.';
      } catch {
        const r = document.createRange();
        r.selectNodeContents(msg);
        const s = getSelection();
        s.removeAllRanges();
        s.addRange(r);
        m.textContent = 'Selected: copy it with your keyboard or long-press.';
      }
    });
  }
}
