/* ============================================================
   正文楼层 · 稿
   数据全在本地：localStorage
   ============================================================ */
(() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  const K_DOCS = 'zw2.docs';
  const K_ACTIVE = 'zw2.active';
  const K_SET = 'zw2.settings';

  const SAMPLE = `# 一 · 楼梯间的光

有些房子是被光照亮的，有些房子是被光记住的。

我小时候住的那栋楼，楼梯间有一扇对不准的窗。下午四点，光会从窗缝里斜着切进来，把台阶切成一段一段的亮与暗。我数过，一共十四级。走快了会踩空，走慢了会被照亮。

# 二 · 楼层

每一层都住着不同的人，每一层都有自己的一段正文。

> 写下的每一段，都是往上爬的一级台阶。

后来我搬走了。再后来我明白，写作这件事，也是这样子一级一级往上垒的：先有一行，再有一段，最后才有整栋楼。

---

所以这个本子只做一件事：你敲一行，它就替你排好一段。`

  /* ---------- 存储 ---------- */

  const loadJSON = (key, fallback) => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch { return fallback; }
  };

  const saveJSON = (key, val) => {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { console.warn('存储失败', e); }
  };

  const uid = () => 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  let docs = loadJSON(K_DOCS, null);
  if (!Array.isArray(docs) || !docs.length) {
    docs = [{
      id: uid(),
      title: '楼梯间的光',
      body: SAMPLE,
      created: Date.now(),
      updated: Date.now()
    }];
    saveJSON(K_DOCS, docs);
  }

  let activeId = localStorage.getItem(K_ACTIVE);
  if (!docs.some(d => d.id === activeId)) activeId = docs[0].id;

  const DEFAULT_SET = {
    theme: 'paper',
    font: 'song',
    fs: 18,
    lh: 2,
    measure: 32,
    indent: 2,
    floors: true,
    view: 'split',
    tab: 'outline'
  };

  let settings = Object.assign({}, DEFAULT_SET, loadJSON(K_SET, {}));

  /* ---------- 元素 ---------- */

  const body = document.body;
  const editor = $('#editor');
  const titleInput = $('#titleInput');
  const pageBody = $('#pageBody');
  const pageTitle = $('#pageTitle');
  const sheet = $('#sheet');
  const pagePane = $('#pagePane');
  const rawScroll = $('.raw__scroll');
  const statusText = $('#statusText');
  const countText = $('#countText');
  const saveDot = $('#saveDot');
  const outlineList = $('#outlineList');
  const outlineEmpty = $('#outlineEmpty');
  const statGrid = $('#statGrid');
  const drawer = $('#drawer');

  const current = () => docs.find(d => d.id === activeId) || docs[0];

  /* ---------- 解析 ---------- */

  const escapeHTML = (s) => s.replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

  const inline = (s) => escapeHTML(s)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code>$1</code>');

  const CN_PUNCT = /[\s\u3000-\u303f\uff00-\uffef。，、；：？！…—～·「」『』（）《》〈〉【】""'']/g;

  const countChars = (text) => text.replace(CN_PUNCT, '').length;

  function parseDoc(text) {
    const nodes = [];
    text.split('\n').forEach((raw, i) => {
      const line = raw.replace(/[\s\u3000]+$/, '').replace(/^[\s\u3000]+/, '');
      const t = line.trim();
      if (!t) { nodes.push({ type: 'gap', i }); return; }

      if (/^#{1,3}\s+/.test(line)) {
        const level = line.match(/^#+/)[0].length;
        nodes.push({ type: 'chapter', level, text: line.replace(/^#+\s+/, ''), i });
        return;
      }
      if (/^>\s?/.test(line)) {
        nodes.push({ type: 'quote', text: line.replace(/^>\s?/, ''), i });
        return;
      }
      if (/^-{3,}$/.test(t) || /^\*{3,}$/.test(t)) {
        nodes.push({ type: 'rule', i });
        return;
      }
      if (/^[-*]\s+/.test(line)) {
        nodes.push({ type: 'li', text: line.replace(/^[-*]\s+/, ''), i });
        return;
      }
      nodes.push({ type: 'p', text: line, i });
    });
    return nodes;
  }

  /* ---------- 渲染：纸面 ---------- */

  let renderQueued = false;

  function renderPage() {
    const doc = current();
    const nodes = parseDoc(doc.body);
    const html = [];

    nodes.forEach(n => {
      switch (n.type) {
        case 'chapter':
          html.push(`<h2 class="t-chapter${n.level > 1 ? ' t-chapter--2' : ''}" data-line="${n.i}">${inline(n.text)}</h2>`);
          break;
        case 'quote':
          html.push(`<blockquote class="t-quote" data-line="${n.i}">${inline(n.text)}</blockquote>`);
          break;
        case 'rule':
          html.push('<div class="t-rule" data-line="' + n.i + '"></div>');
          break;
        case 'li':
          html.push(`<p class="t-li" data-line="${n.i}">${inline(n.text)}</p>`);
          break;
        case 'p':
          html.push(`<p class="t-p" data-line="${n.i}">${inline(n.text)}</p>`);
          break;
        default:
          html.push('<div class="t-gap"></div>');
      }
    });

    pageBody.innerHTML = html.join('');
    pageTitle.textContent = doc.title || '未命名文稿';
    $('#emptyTip').style.display = doc.body.trim() ? 'none' : 'block';
  }

  function renderOutline() {
    const doc = current();
    const nodes = parseDoc(doc.body).filter(n => n.type === 'chapter');
    if (!nodes.length) {
      outlineList.innerHTML = '';
      outlineEmpty.style.display = '';
      return;
    }
    outlineEmpty.style.display = 'none';
    outlineList.innerHTML = nodes.map((n, idx) => {
      const seg = doc.body.split('\n').slice(n.i).join('\n');
      const nextChapter = seg.slice(1).search(/^#{1,3}\s+/m);
      const chunk = nextChapter === -1 ? seg : seg.slice(0, nextChapter + 1);
      const cnt = countChars(chunk.replace(/^#{1,3}\s+/gm, '').replace(/^> ?/gm, ''));
      return `<li><button class="outline__item" data-line="${n.i}">
        <span class="outline__no">${String(idx + 1).padStart(2, '0')}</span>
        <span class="outline__txt">${escapeHTML(n.text)}</span>
        <span class="outline__cnt">${cnt}</span>
      </button></li>`;
    }).join('');
  }

  function renderStats() {
    const doc = current();
    const nodes = parseDoc(doc.body);
    const paras = nodes.filter(n => n.type === 'p' || n.type === 'li');
    const chapters = nodes.filter(n => n.type === 'chapter');
    const quotes = nodes.filter(n => n.type === 'quote');
    const chars = countChars(doc.body);
    const withPunct = doc.body.replace(/\s/g, '').length;
    const lens = paras.map(p => countChars(p.text));
    const longest = lens.length ? Math.max(...lens) : 0;
    const avg = lens.length ? Math.round(lens.reduce((a, b) => a + b, 0) / lens.length) : 0;
    const minutes = chars ? Math.max(1, Math.round(chars / 400)) : 0;

    const items = [
      [chars, '字', '正文字数'],
      [withPunct, '字', '含标点'],
      [paras.length, '段', '段落'],
      [chapters.length, '章', '章节'],
      [quotes.length, '处', '引用'],
      [minutes, '分钟', '预计阅读']
    ];

    statGrid.innerHTML = items.map(([num, unit, label]) =>
      `<div class="stat"><div class="stat__num">${num}<small>${unit}</small></div><div class="stat__label">${label}</div></div>`
    ).join('') +
      `<div class="stat"><div class="stat__num">${avg}<small>字</small></div><div class="stat__label">平均段长</div></div>`;

    $('#meterLongest').textContent = longest + ' 字';
    $('#meterBar').style.width = Math.min(100, Math.round(longest / Math.max(1, Math.max(...lens, 1)) * 100)) + '%';

    const goal = Math.min(100, Math.round(chars / 2000 * 100));
    $('#meterGoal').textContent = goal + '%';
    $('#meterGoalBar').style.width = goal + '%';

    countText.textContent = chars.toLocaleString('zh-CN') + ' 字';
  }

  function renderAll() {
    const doc = current();
    editor.value = doc.body;
    titleInput.value = doc.title;
    pageBody.innerHTML = '';
    rawScroll.scrollTop = 0;
    sheet.scrollTop = 0;
    renderPage();
    renderOutline();
    renderStats();
    autosize();
  }

  function scheduleRender() {
    if (renderQueued) return;
    renderQueued = true;
    requestAnimationFrame(() => {
      renderQueued = false;
      renderPage();
      renderOutline();
      renderStats();
    });
  }

  /* ---------- 自动调整原稿高度 ---------- */

  function autosize() {
    editor.style.height = 'auto';
    editor.style.height = Math.max(rawScroll.clientHeight - 40, editor.scrollHeight) + 'px';
  }

  /* ---------- 保存 ---------- */

  let saveTimer = null;

  function setStatus(state) {
    saveDot.className = 'dot' + (state === 'saving' ? ' is-typing' : state === 'saved' ? ' is-saved' : '');
    if (state === 'saving') statusText.textContent = '记录中…';
    if (state === 'saved') statusText.textContent = '已存档';
    if (state === 'idle') statusText.textContent = '就绪';
  }

  function persist(immediate = false) {
    clearTimeout(saveTimer);
    const write = () => {
      const doc = current();
      doc.updated = Date.now();
      saveJSON(K_DOCS, docs);
      saveJSON(K_ACTIVE, activeId);
      setStatus('saved');
    };
    if (immediate) { write(); return; }
    setStatus('saving');
    saveTimer = setTimeout(write, 500);
  }

  function saveSettings() {
    saveJSON(K_SET, settings);
  }

  /* ---------- 应用设置 ---------- */

  function applySettings() {
    const root = document.documentElement;
    root.dataset.theme = settings.theme;
    root.dataset.font = settings.font;
    root.style.setProperty('--fs', settings.fs + 'px');
    root.style.setProperty('--lh', settings.lh);
    root.style.setProperty('--measure', settings.measure + 'em');
    root.style.setProperty('--measure-w', settings.measure * settings.fs + 'px');
    root.style.setProperty('--indent', settings.indent + 'em');
    body.classList.toggle('show-floors', !!settings.floors);
    body.dataset.view = settings.view;

    $('#fsRange').value = settings.fs;
    $('#lhRange').value = settings.lh;
    $('#measureRange').value = settings.measure;
    $('#fsVal').textContent = settings.fs;
    $('#lhVal').textContent = Number(settings.lh).toFixed(2).replace(/0$/, '');
    $('#measureVal').textContent = settings.measure;

    $$('.seg__btn').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === settings.view)));
    $$('#themeChips .chip').forEach(b => b.classList.toggle('is-on', b.dataset.theme === settings.theme));
    $$('#fontChips .chip').forEach(b => b.classList.toggle('is-on', b.dataset.font === settings.font));
    $$('#indentChips .chip').forEach(b => b.classList.toggle('is-on', Number(b.dataset.indent) === settings.indent));
    $('#floorsToggle').setAttribute('aria-checked', String(!!settings.floors));
    $$('.drawer__tab').forEach(t => t.classList.toggle('is-on', t.dataset.tab === settings.tab));
    $$('.tabpane').forEach(p => p.classList.toggle('is-on', p.dataset.pane === settings.tab));
  }

  /* ---------- 定位 ---------- */

  function lineScrollTop(lineIndex) {
    const cs = getComputedStyle(editor);
    const lh = parseFloat(cs.lineHeight) || 30;
    return Math.max(0, lineIndex * lh - rawScroll.clientHeight * 0.35);
  }

  function jumpToLine(lineIndex) {
    const pos = editor.value.split('\n').slice(0, lineIndex).join('\n').length + (lineIndex ? 1 : 0);
    editor.focus({ preventScroll: true });
    editor.setSelectionRange(pos, pos);
    rawScroll.scrollTo({ top: lineScrollTop(lineIndex), behavior: 'smooth' });

    const el = pageBody.querySelector(`[data-line="${lineIndex}"]`);
    if (el) {
      const top = el.offsetTop - sheet.clientHeight * 0.22;
      sheet.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
      $$('.outline__item').forEach(b => b.classList.toggle('is-on', Number(b.dataset.line) === lineIndex));
    }
  }

  /* ---------- 文稿列表 ---------- */

  function renderDocList() {
    const list = $('#docList');
    list.innerHTML = docs.slice().sort((a, b) => b.updated - a.updated).map(d => {
      const chars = countChars(d.body);
      const date = new Date(d.updated);
      const stamp = `${date.getMonth() + 1}月${date.getDate()}日 ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
      return `<li class="doclist__row${d.id === activeId ? ' is-on' : ''}" data-id="${d.id}">
        <div class="doclist__main">
          <div class="doclist__title">${escapeHTML(d.title || '未命名文稿')}</div>
          <div class="doclist__meta">${chars} 字 · ${stamp}</div>
        </div>
        <button class="doclist__del" data-del="${d.id}" aria-label="删除">✕</button>
      </li>`;
    }).join('');
  }

  /* ---------- 弹窗 ---------- */

  const openModal = (id) => {
    if (id === 'docModal') renderDocList();
    $('#' + id).classList.add('is-open');
  };
  const closeModal = (el) => el.classList.remove('is-open');

  /* ---------- 导入导出 ---------- */

  function download(filename, text) {
    const blob = new Blob(['\ufeff' + text], { type: 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 800);
  }

  function toPlainText(md) {
    return md.split('\n').map(line => {
      const t = line.trim();
      if (!t) return '';
      if (/^#{1,3}\s+/.test(line)) return line.replace(/^#+\s+/, '');
      if (/^>\s?/.test(line)) return '　　' + line.replace(/^>\s?/, '');
      if (/^-{3,}$/.test(t)) return '';
      if (/^[-*]\s+/.test(line)) return '　　· ' + line.replace(/^[-*]\s+/, '');
      return '　　' + line;
    }).join('\n').replace(/\n{3,}/g, '\n\n');
  }

  const safeName = (s) => (s || '未命名文稿').replace(/[\\/:*?"<>|]/g, '_').slice(0, 40);

  function doExport(kind) {
    const doc = current();
    if (kind === 'md') {
      download(safeName(doc.title) + '.md', `# ${doc.title}\n\n${doc.body}`);
    } else if (kind === 'txt') {
      download(safeName(doc.title) + '.txt', `${doc.title}\n\n${toPlainText(doc.body)}`);
    } else if (kind === 'clip') {
      navigator.clipboard.writeText(doc.body).then(() => {
        statusText.textContent = '已复制全文';
      }).catch(() => {
        editor.select();
        document.execCommand('copy');
      });
    } else if (kind === 'print') {
      window.print();
    }
    closeModal($('#exportModal'));
  }

  /* ---------- 事件 ---------- */

  editor.addEventListener('input', () => {
    current().body = editor.value;
    scheduleRender();
    persist();
    autosize();
  });

  titleInput.addEventListener('input', () => {
    current().title = titleInput.value;
    pageTitle.textContent = titleInput.value || '未命名文稿';
    persist();
  });

  editor.addEventListener('scroll', () => {
    if (settings.view !== 'split') return;
    const max = editor.scrollHeight - rawScroll.clientHeight;
    if (max <= 0) return;
    const ratio = rawScroll.scrollTop / max;
    sheet.scrollTop = ratio * (sheet.scrollHeight - sheet.clientHeight);
  });

  rawScroll.addEventListener('scroll', () => {
    if (settings.view !== 'split') return;
    const max = rawScroll.scrollHeight - rawScroll.clientHeight;
    if (max <= 0) return;
    const ratio = rawScroll.scrollTop / max;
    sheet.scrollTop = ratio * (sheet.scrollHeight - sheet.clientHeight);
  });

  window.addEventListener('resize', () => { autosize(); });

  // 视图切换
  $$('.seg__btn').forEach(btn => btn.addEventListener('click', () => {
    settings.view = btn.dataset.view;
    applySettings();
    saveSettings();
    autosize();
  }));

  // 侧栏开关
  $$('.rail__btn[data-drawer]').forEach(btn => btn.addEventListener('click', () => {
    const tab = btn.dataset.drawer;
    const closed = body.classList.contains('drawer-closed');
    if (!closed && settings.tab === tab) {
      body.classList.add('drawer-closed');
      return;
    }
    body.classList.remove('drawer-closed');
    settings.tab = tab;
    applySettings();
    saveSettings();
  }));

  $('#drawerClose').addEventListener('click', () => {
    body.classList.add('drawer-closed');
  });

  $$('.drawer__tab').forEach(tab => tab.addEventListener('click', () => {
    body.classList.remove('drawer-closed');
    settings.tab = tab.dataset.tab;
    applySettings();
    saveSettings();
  }));

  $('#outlineList').addEventListener('click', e => {
    const btn = e.target.closest('.outline__item');
    if (!btn) return;
    if (settings.view === 'page') { settings.view = 'raw'; applySettings(); saveSettings(); }
    jumpToLine(Number(btn.dataset.line));
  });

  // 排版设置
  $$('#themeChips .chip').forEach(b => b.addEventListener('click', () => {
    settings.theme = b.dataset.theme; applySettings(); saveSettings();
  }));
  $$('#fontChips .chip').forEach(b => b.addEventListener('click', () => {
    settings.font = b.dataset.font; applySettings(); saveSettings();
  }));
  $$('#indentChips .chip').forEach(b => b.addEventListener('click', () => {
    settings.indent = Number(b.dataset.indent); applySettings(); saveSettings();
  }));

  $('#fsRange').addEventListener('input', e => { settings.fs = Number(e.target.value); applySettings(); saveSettings(); });
  $('#lhRange').addEventListener('input', e => { settings.lh = Number(e.target.value); applySettings(); saveSettings(); });
  $('#measureRange').addEventListener('input', e => { settings.measure = Number(e.target.value); applySettings(); saveSettings(); });

  $('#floorsToggle').addEventListener('click', () => {
    settings.floors = !settings.floors; applySettings(); saveSettings();
  });

  // 专注
  const toggleFocus = () => {
    body.classList.toggle('is-focus');
    if (body.classList.contains('is-focus')) {
      settings.view = 'raw';
      applySettings();
      setTimeout(() => editor.focus(), 240);
    }
  };
  $('#focusBtn').addEventListener('click', toggleFocus);

  // 弹窗
  $('#docBtn').addEventListener('click', () => openModal('docModal'));
  $('#exportBtn').addEventListener('click', () => openModal('exportModal'));
  $$('[data-close]').forEach(b => b.addEventListener('click', () => closeModal($('#' + b.dataset.close))));
  $$('.modal').forEach(m => m.addEventListener('click', e => { if (e.target === m) closeModal(m); }));

  // 文稿操作
  $('#docList').addEventListener('click', e => {
    const del = e.target.closest('[data-del]');
    if (del) {
      e.stopPropagation();
      const id = del.dataset.del;
      if (docs.length === 1) {
        docs[0].body = ''; docs[0].title = '未命名文稿'; docs[0].updated = Date.now();
      } else {
        docs = docs.filter(d => d.id !== id);
        if (id === activeId) activeId = docs[0].id;
        saveJSON(K_ACTIVE, activeId);
      }
      saveJSON(K_DOCS, docs);
      renderAll();
      renderDocList();
      return;
    }
    const row = e.target.closest('.doclist__row');
    if (!row) return;
    activeId = row.dataset.id;
    saveJSON(K_ACTIVE, activeId);
    renderAll();
    renderDocList();
    closeModal($('#docModal'));
    editor.focus();
  });

  $('#newDocBtn').addEventListener('click', () => {
    const doc = { id: uid(), title: '未命名文稿', body: '', created: Date.now(), updated: Date.now() };
    docs.unshift(doc);
    activeId = doc.id;
    saveJSON(K_DOCS, docs);
    saveJSON(K_ACTIVE, activeId);
    renderAll();
    closeModal($('#docModal'));
    titleInput.select();
  });

  // 导入
  $('#importBtn').addEventListener('click', () => $('#fileInput').click());
  $('#fileInput').addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result).replace(/\r\n/g, '\n');
      const name = file.name.replace(/\.(txt|md|markdown)$/i, '');
      const doc = { id: uid(), title: name, body: text, created: Date.now(), updated: Date.now() };
      docs.unshift(doc);
      activeId = doc.id;
      saveJSON(K_DOCS, docs);
      saveJSON(K_ACTIVE, activeId);
      renderAll();
      setStatus('saved');
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  });

  // 导出
  $$('[data-export]').forEach(b => b.addEventListener('click', () => doExport(b.dataset.export)));

  // 键盘
  document.addEventListener('keydown', e => {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); persist(true); return; }
    if (mod && e.shiftKey && e.key.toLowerCase() === 'f') { e.preventDefault(); toggleFocus(); return; }
    if (e.key === 'Escape') {
      const open = $$('.modal.is-open')[0];
      if (open) { closeModal(open); return; }
      if (body.classList.contains('is-focus')) toggleFocus();
    }
    // 在排版模式下点回车，回到原稿继续写
    if (e.key === 'Enter' && settings.view === 'page') {
      settings.view = 'raw'; applySettings(); saveSettings(); editor.focus();
    }
  });

  // 排版模式点段落 → 定位到原稿
  pageBody.addEventListener('click', e => {
    if (settings.view !== 'page') return;
    const el = e.target.closest('[data-line]');
    if (!el) return;
    settings.view = 'raw'; applySettings(); saveSettings();
    setTimeout(() => jumpToLine(Number(el.dataset.line)), 60);
  });

  /* ---------- 启动 ---------- */

  applySettings();
  renderAll();
  renderDocList();
  setStatus('idle');
  if (window.innerWidth <= 1080) body.classList.add('drawer-closed');
  editor.focus();
  requestAnimationFrame(() => { rawScroll.scrollTop = 0; sheet.scrollTop = 0; });
})();
