/* Storyloom — Complete 14-Section Offline Novel Writing Planner & Story Bible */
(function() {
  'use strict';
  var IS_DEMO = !!window.STORYLOOM_DEMO;
  var ETSY_URL = window.STORYLOOM_ETSY_URL || 'https://www.etsy.com/shop/JoyfulLaneCo';
  var STORAGE_KEY = IS_DEMO ? 'storyloom_demo_state_v1' : 'storyloom_full_state_v1';
  var DEMO_MAX = 25;

  var state = loadState();
  var ui = {
    tab: 'desk',
    activeChapterId: null,
    focusMode: false,
    showStyleCheck: false,
    plotFilter: 'all',
    charTab: 'profiles',
    charInterviewId: null,
    worldFilter: 'All',
    worldSearch: '',
    timelineFilter: 'All',
    researchSearch: '',
    ideaFilter: 'All',
    promptIdx: 0,
    mobileSidebarOpen: false,
    modal: null,
    toast: null,
    sprintMinutes: 25,
    sprintSecondsLeft: 25 * 60,
    sprintRunning: false,
    sprintTimerId: null
  };

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.books) && parsed.books.length > 0) return parsed;
      }
    } catch (e) {}
    return window.STORYLOOM_DEFAULT_STATE();
  }

  function saveState() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
  }

  function getBook() {
    var b = state.books.find(function(x) { return x.id === state.activeBookId; });
    return b || state.books[0];
  }

  function uid(prefix) {
    return (prefix || 'id') + '_' + Math.random().toString(36).slice(2, 9);
  }

  function countWords(text) {
    if (!text) return 0;
    var m = String(text).trim().match(/\S+/g);
    return m ? m.length : 0;
  }

  function totalBookWords(book) {
    return (book.chapters || []).reduce(function(sum, ch) { return sum + countWords(ch.content); }, 0);
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(msg) {
    ui.toast = msg;
    render();
    setTimeout(function() {
      if (ui.toast === msg) { ui.toast = null; render(); }
    }, 2600);
  }

  function checkDemoLimit() {
    if (!IS_DEMO) return true;
    if ((state.demoAddedCount || 0) >= DEMO_MAX) {
      ui.modal = { type: 'demo_upgrade', reason: 'You have reached the 25-item limit in the Free Demo. Get the full offline Storyloom app on Etsy for unlimited books, chapters, exports, backups, and device sync!' };
      render();
      return false;
    }
    state.demoAddedCount = (state.demoAddedCount || 0) + 1;
    saveState();
    return true;
  }

  function requireFullApp(featureName) {
    if (!IS_DEMO) return true;
    ui.modal = { type: 'demo_upgrade', reason: featureName + ' is unlocked in the full offline Storyloom app. Pay once on Etsy — no subscriptions, unlimited novels, 100% private & offline.' };
    render();
    return false;
  }

  function applyTheme() {
    document.documentElement.setAttribute('data-theme', state.theme || 'terracotta');
    document.documentElement.style.setProperty('--font-writing', state.writingFont || "'Lora', 'Georgia', serif");
    document.documentElement.style.setProperty('--writing-size', (state.writingSize || 17) + 'px');
    document.body.classList.toggle('focus-mode', !!ui.focusMode);
  }

  /* ---- STYLE CHECK ENGINE (100% Client-Side, Zero AI) ---- */
  function analyzeStyle(text) {
    var words = (text || '').trim().match(/[A-Za-z'’-]+/g) || [];
    var wordCount = words.length;
    var sentences = (text || '').split(/[.!?]+/).map(function(s) { return s.trim(); }).filter(Boolean);
    var avgSentence = sentences.length ? Math.round(wordCount / sentences.length) : 0;
    var adverbs = words.filter(function(w) { return w.length > 4 && /ly$/i.test(w) && !/^(only|family|early|daily|reply|apply|supply|friendly|lovely|likely)$/i.test(w); });
    var filterSet = { just:1, really:1, very:1, felt:1, seemed:1, saw:1, heard:1, suddenly:1, slightly:1, almost:1, rather:1, quite:1 };
    var filters = words.filter(function(w) { return filterSet[w.toLowerCase()]; });
    var passiveMatches = (text || '').match(/\b(was|were|is|are|been|be)\s+[a-z]+(ed|en)\b/gi) || [];
    var echoes = [];
    var stopSet = { the:1, and:1, that:1, with:1, from:1, this:1, have:1, were:1, they:1, their:1, into:1, over:1, back:1, down:1, your:1, said:1, what:1, when:1, there:1, been:1, could:1, would:1, should:1, about:1, before:1, after:1 };
    var lower = words.map(function(w) { return w.toLowerCase(); });
    var seenEcho = {};
    for (var i = 0; i < lower.length; i++) {
      var w = lower[i];
      if (w.length < 4 || stopSet[w] || seenEcho[w]) continue;
      for (var j = i + 1; j < Math.min(lower.length, i + 25); j++) {
        if (lower[j] === w) { echoes.push(w); seenEcho[w] = true; break; }
      }
    }
    var freq = {};
    lower.forEach(function(w) { if (w.length >= 4 && !stopSet[w]) freq[w] = (freq[w] || 0) + 1; });
    var topWords = Object.keys(freq).sort(function(a,b){ return freq[b]-freq[a]; }).slice(0, 6).map(function(k){ return k + ' (' + freq[k] + ')'; });
    return {
      wordCount: wordCount,
      sentenceCount: sentences.length,
      avgSentence: avgSentence,
      adverbs: adverbs.slice(0, 12),
      adverbCount: adverbs.length,
      filters: filters.slice(0, 12),
      filterCount: filters.length,
      passiveCount: passiveMatches.length,
      passives: passiveMatches.slice(0, 8),
      echoes: echoes.slice(0, 10),
      topWords: topWords
    };
  }

  /* ---- DEVICE TRANSFER SYNC CODE (100% Offline Base64 Snapshot) ---- */
  function encodeSyncCode() {
    var json = JSON.stringify(state);
    var bytes = new TextEncoder().encode(json);
    var bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return 'SL1:' + btoa(bin);
  }

  function decodeSyncCode(code) {
    var trimmed = (code || '').trim();
    if (trimmed.indexOf('SL1:') !== 0) throw new Error('Invalid Sync Code prefix');
    var bin = atob(trimmed.slice(4));
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    var json = new TextDecoder().decode(bytes);
    var parsed = JSON.parse(json);
    if (!parsed || !Array.isArray(parsed.books)) throw new Error('Invalid backup data');
    return parsed;
  }

  /* ---- EXPORTS ---- */
  function downloadBlob(filename, content, mime) {
    var blob = new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function(){ URL.revokeObjectURL(url); }, 1000);
  }

  function exportManuscript(format) {
    if (!requireFullApp('Manuscript Export')) return;
    var book = getBook();
    var slug = (book.title || 'novel').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    if (format === 'md') {
      var md = '# ' + book.title + '\n*' + (book.subtitle || '') + '*\nBy ' + state.authorName + '\n\n---\n\n';
      book.chapters.forEach(function(ch, idx) {
        md += '## Chapter ' + (idx + 1) + ': ' + ch.title + '\n\n' + (ch.content || '') + '\n\n';
      });
      downloadBlob(slug + '.md', md, 'text/markdown;charset=utf-8');
      showToast('Exported Markdown (.md)');
    } else if (format === 'txt') {
      var txt = book.title.toUpperCase() + '\nBy ' + state.authorName + '\n\n';
      book.chapters.forEach(function(ch, idx) {
        txt += 'CHAPTER ' + (idx + 1) + ': ' + ch.title + '\n\n' + (ch.content || '') + '\n\n\n';
      });
      downloadBlob(slug + '.txt', txt, 'text/plain;charset=utf-8');
      showToast('Exported Plain Text (.txt)');
    } else if (format === 'doc') {
      var html = '<html><head><meta charset="utf-8"><style>body{font-family:Times New Roman,serif;font-size:12pt;line-height:2;margin:1in;}h1{text-align:center;page-break-after:always;}h2{page-break-before:always;text-align:center;}</style></head><body><h1>' + esc(book.title) + '<br><small>by ' + esc(state.authorName) + '</small></h1>';
      book.chapters.forEach(function(ch, idx) {
        html += '<h2>Chapter ' + (idx + 1) + ': ' + esc(ch.title) + '</h2>' + (ch.content || '').split(/\n\n+/).map(function(p){ return '<p>' + esc(p) + '</p>'; }).join('');
      });
      html += '</body></html>';
      downloadBlob(slug + '-manuscript.doc', html, 'application/msword');
      showToast('Exported Word Manuscript (.doc)');
    } else if (format === 'json') {
      downloadBlob('storyloom-backup-' + new Date().toISOString().slice(0,10) + '.json', JSON.stringify(state, null, 2), 'application/json');
      showToast('Full JSON Backup downloaded');
    } else if (format === 'print') {
      window.print();
    }
  }

  /* ---- NAV DEFINITIONS ---- */
  var NAV_GROUPS = [
    { label: 'WRITE', items: [
      { id: 'desk', icon: '✦', label: 'Desk' },
      { id: 'manuscript', icon: '✒', label: 'Manuscript' },
      { id: 'plot', icon: '▦', label: 'Plot Board' },
      { id: 'structure', icon: '◈', label: 'Story Structure' }
    ]},
    { label: 'STORY BIBLE', items: [
      { id: 'characters', icon: '◉', label: 'Characters' },
      { id: 'world', icon: '❖', label: 'World' },
      { id: 'timeline', icon: '◷', label: 'Timeline' },
      { id: 'research', icon: '▤', label: 'Research' },
      { id: 'ideas', icon: '✧', label: 'Ideas' }
    ]},
    { label: 'PROGRESS & PUBLISH', items: [
      { id: 'goals', icon: '◎', label: 'Goals' },
      { id: 'revision', icon: '✓', label: 'Revision' },
      { id: 'publishing', icon: '✉', label: 'Publishing' },
      { id: 'projects', icon: '◫', label: 'Projects' },
      { id: 'export', icon: '⇪', label: 'Export & Sync' },
      { id: 'settings', icon: '⚙', label: 'Settings' }
    ]}
  ];

  function getBadgeCount(id, book) {
    if (id === 'characters') return book.characters.length;
    if (id === 'world') return book.world.length;
    if (id === 'ideas') return book.ideas.length;
    if (id === 'revision') return book.revisionPasses.filter(function(r){ return !r.done; }).length;
    if (id === 'publishing') return book.queries.length;
    if (id === 'projects') return state.books.length;
    return '';
  }

  /* ---- SECTION RENDERERS ---- */
  function renderDesk(book) {
    var words = totalBookWords(book);
    var pct = Math.min(100, Math.round((words / (book.targetWords || 80000)) * 100));
    var dailyPct = Math.min(100, Math.round(((book.todayWords || 0) / (book.dailyGoal || 1000)) * 100));
    var activeCh = book.chapters[0] || { title: 'Chapter 1', content: '', status: 'Draft' };
    var prompt = window.STORYLOOM_PROMPTS[ui.promptIdx % window.STORYLOOM_PROMPTS.length];
    var r = 46, circ = 2 * Math.PI * r, dash = circ * (1 - dailyPct / 100);
    return '' +
      '<div class="page-header"><div><h1 class="page-title">Welcome back, <span>' + esc(state.authorName) + '</span>.</h1><p class="page-sub">' + esc(book.title) + ' · ' + words.toLocaleString() + ' of ' + book.targetWords.toLocaleString() + ' words (' + pct + '%)</p></div><div style="display:flex;gap:8px;flex-wrap:wrap;"><button class="btn btn-primary" data-action="goto" data-tab="manuscript">✒ Keep Writing</button><button class="btn" data-action="open-modal" data-modal="add_chapter">+ New Chapter</button></div></div>' +
      '<div class="desk-top-grid">' +
        '<div class="card"><div class="card-label">PICK UP WHERE YOU LEFT OFF</div><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;"><h2 style="font-family:var(--font-display);font-size:21px;">' + esc(activeCh.title) + '</h2><span class="tag tag-primary">' + esc(activeCh.status) + '</span></div><p style="font-family:var(--font-writing);color:var(--ink-muted);font-size:15px;line-height:1.7;margin-bottom:14px;border-left:3px solid var(--primary);padding-left:12px;">' + esc((activeCh.content || '').slice(0, 210)) + '...</p><div style="display:flex;gap:8px;flex-wrap:wrap;"><button class="btn btn-primary btn-sm" data-action="open-chapter" data-id="' + esc(activeCh.id) + '">Open in Manuscript</button><button class="btn btn-sm" data-action="goto" data-tab="plot">View Plot Board</button></div></div>' +
        '<div class="card" style="display:flex;align-items:center;gap:20px;"><svg width="112" height="112" viewBox="0 0 112 112" style="flex-shrink:0;"><circle cx="56" cy="56" r="46" fill="none" stroke="var(--surface-2)" stroke-width="10"/><circle cx="56" cy="56" r="46" fill="none" stroke="var(--primary)" stroke-width="10" stroke-linecap="round" stroke-dasharray="' + circ.toFixed(1) + '" stroke-dashoffset="' + dash.toFixed(1) + '" transform="rotate(-90 56 56)"/><text x="56" y="53" text-anchor="middle" font-size="20" font-weight="700" fill="var(--ink)">' + (book.todayWords || 0) + '</text><text x="56" y="69" text-anchor="middle" font-size="10.5" fill="var(--ink-muted)">of ' + book.dailyGoal + '</text></svg><div><div class="card-label">DAILY WORD GOAL</div><div style="font-size:20px;font-weight:700;margin-bottom:4px;">🔥 ' + book.streakDays + '-day writing streak</div><p style="font-size:12.5px;color:var(--ink-muted);margin-bottom:10px;">Best streak: ' + book.bestStreak + ' days · Rest days keep your momentum.</p><button class="btn btn-sm" data-action="goto" data-tab="goals">Log Words / Sprint</button></div></div>' +
      '</div>' +
      '<div class="grid-3" style="margin-bottom:16px;">' +
        '<div class="card"><div class="card-label">MANUSCRIPT PROGRESS</div><div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:8px;"><strong style="font-size:24px;">' + pct + '%</strong><span class="tag tag-sage">' + esc(book.status) + '</span></div><div class="progress-track" style="margin-bottom:10px;"><div class="progress-fill" style="width:' + pct + '%"></div></div><div style="font-size:12.5px;color:var(--ink-muted);">' + book.chapters.length + ' chapters · Target: ' + book.targetWords.toLocaleString() + ' words · Due ' + esc(book.deadline) + '</div></div>' +
        '<div class="card"><div class="card-label">QUICK JUMP</div><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">' +
          '<button class="btn btn-sm" data-action="goto" data-tab="structure">◈ Beat Ruler</button>' +
          '<button class="btn btn-sm" data-action="goto" data-tab="characters">◉ Cast (' + book.characters.length + ')</button>' +
          '<button class="btn btn-sm" data-action="goto" data-tab="world">❖ World (' + book.world.length + ')</button>' +
          '<button class="btn btn-sm" data-action="goto" data-tab="publishing">✉ Queries (' + book.queries.length + ')</button>' +
        '</div></div>' +
        '<div class="card"><div class="card-label">TODAY\'S STORY SPARK</div><p style="font-family:var(--font-display);font-style:italic;font-size:15px;margin-bottom:12px;">"' + esc(prompt) + '"</p><div style="display:flex;gap:8px;"><button class="btn btn-sm btn-primary" data-action="save-spark">Save to Ideas</button><button class="btn btn-sm" data-action="next-spark">Another</button></div></div>' +
      '</div>' +
      '<div class="grid-2">' +
        '<div class="card"><div class="card-label">RECENT CHAPTERS</div>' +
          book.chapters.slice(0, 4).map(function(ch, idx) {
            return '<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border);cursor:pointer;" data-action="open-chapter" data-id="' + esc(ch.id) + '"><div><strong>Ch. ' + (idx+1) + ': ' + esc(ch.title) + '</strong><div style="font-size:12px;color:var(--ink-muted);">' + esc(ch.act) + ' · POV: ' + esc(ch.pov) + '</div></div><span class="tag">' + countWords(ch.content) + ' w</span></div>';
          }).join('') +
        '</div>' +
        '<div class="card"><div class="card-label">DESK SCRATCHPAD (AUTO-SAVED)</div><textarea class="textarea" rows="6" data-action="quick-note" placeholder="Jot a quick reminder, continuity note, or line of dialogue...">' + esc(book.quickNote || '') + '</textarea></div>' +
      '</div>';
  }

  function renderManuscript(book) {
    var ch = book.chapters.find(function(c){ return c.id === ui.activeChapterId; }) || book.chapters[0];
    if (ch) ui.activeChapterId = ch.id;
    var wc = ch ? countWords(ch.content) : 0;
    var readMin = Math.max(1, Math.round(wc / 230));
    var styleHtml = '';
    if (ui.showStyleCheck && ch) {
      var st = analyzeStyle(ch.content);
      styleHtml = '<div class="card" style="margin-top:16px;border-left:4px solid var(--accent);"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;"><div><div class="card-label" style="margin-bottom:2px;">OFFLINE STYLE CHECK · ZERO AI</div><strong style="font-size:15px;">Editor\'s Eye on "' + esc(ch.title) + '"</strong></div><button class="btn btn-sm" data-action="toggle-style">Close</button></div>' +
        '<div class="grid-4" style="margin-bottom:12px;">' +
          '<div class="card" style="padding:10px;background:var(--bg);"><div class="card-label">AVG SENTENCE</div><strong>' + st.avgSentence + ' words</strong></div>' +
          '<div class="card" style="padding:10px;background:var(--bg);"><div class="card-label">-LY ADVERBS</div><strong>' + st.adverbCount + ' found</strong></div>' +
          '<div class="card" style="padding:10px;background:var(--bg);"><div class="card-label">FILTER WORDS</div><strong>' + st.filterCount + ' found</strong></div>' +
          '<div class="card" style="padding:10px;background:var(--bg);"><div class="card-label">PASSIVE HINTS</div><strong>' + st.passiveCount + ' found</strong></div>' +
        '</div>' +
        '<div style="font-size:12.5px;color:var(--ink-muted);display:flex;flex-direction:column;gap:6px;">' +
          '<div><strong>Word Echoes (within 25 words):</strong> ' + (st.echoes.length ? st.echoes.map(function(w){ return '<span class="tag tag-primary" style="margin-right:4px;">' + esc(w) + '</span>'; }).join('') : 'None detected — clean prose!') + '</div>' +
          '<div><strong>Filter / Weak Words:</strong> ' + (st.filters.length ? st.filters.join(', ') : 'None found') + '</div>' +
          '<div><strong>Adverbs (-ly):</strong> ' + (st.adverbs.length ? st.adverbs.join(', ') : 'None found') + '</div>' +
          '<div><strong>Most Used Words:</strong> ' + (st.topWords.length ? st.topWords.join(' · ') : '—') + '</div>' +
        '</div></div>';
    }
    return '' +
      '<div class="page-header"><div><h1 class="page-title">Manuscript</h1><p class="page-sub">' + book.chapters.length + ' chapters · ' + totalBookWords(book).toLocaleString() + ' total words · Auto-saved locally</p></div><div style="display:flex;gap:8px;flex-wrap:wrap;"><button class="btn" data-action="toggle-style">🔍 Style Check</button><button class="btn" data-action="toggle-focus">' + (ui.focusMode ? 'Exit Focus Mode' : '⛶ Focus Mode') + '</button><button class="btn btn-primary" data-action="open-modal" data-modal="add_chapter">+ Chapter</button></div></div>' +
      '<div class="manuscript-layout">' +
        '<div class="card chapter-list-card"><div class="card-label">CHAPTERS</div>' +
          book.chapters.map(function(c, idx) {
            var isActive = ch && c.id === ch.id;
            return '<div class="chapter-item ' + (isActive ? 'active' : '') + '" data-action="select-chapter" data-id="' + esc(c.id) + '"><div style="display:flex;justify-content:space-between;align-items:center;gap:6px;"><strong style="font-size:13px;">' + (idx+1) + '. ' + esc(c.title) + '</strong><span class="tag">' + countWords(c.content) + 'w</span></div><div style="display:flex;justify-content:space-between;align-items:center;margin-top:4px;font-size:11.5px;color:var(--ink-muted);"><span>' + esc(c.status) + ' · ' + esc(c.act) + '</span><span><button class="btn btn-sm" style="padding:1px 6px;font-size:10px;" data-action="move-chapter" data-dir="up" data-id="' + esc(c.id) + '">↑</button> <button class="btn btn-sm" style="padding:1px 6px;font-size:10px;" data-action="move-chapter" data-dir="down" data-id="' + esc(c.id) + '">↓</button></span></div></div>';
          }).join('') +
        '</div>' +
        '<div>' +
          (ch ? '<div class="editor-surface">' +
            (ui.focusMode ? '<div style="display:flex;justify-content:flex-end;margin-bottom:10px;"><button class="btn btn-sm" data-action="toggle-focus">Exit Focus Mode</button></div>' : '') +
            '<input class="editor-title-input" value="' + esc(ch.title) + '" data-action="edit-ch-title" data-id="' + esc(ch.id) + '" placeholder="Chapter Title" />' +
            '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:14px;padding-bottom:12px;border-bottom:1px solid var(--border);">' +
              '<select class="select" style="width:auto;padding:4px 10px;font-size:12px;" data-action="edit-ch-status" data-id="' + esc(ch.id) + '">' + ['Outlined','Draft','Revised','Final'].map(function(s){ return '<option ' + (ch.status===s?'selected':'') + '>' + s + '</option>'; }).join('') + '</select>' +
              '<select class="select" style="width:auto;padding:4px 10px;font-size:12px;" data-action="edit-ch-act" data-id="' + esc(ch.id) + '">' + ['Act I','Act II-A','Act II-B','Act III'].map(function(a){ return '<option ' + (ch.act===a?'selected':'') + '>' + a + '</option>'; }).join('') + '</select>' +
              '<span class="tag tag-sage" id="live-wc">' + wc.toLocaleString() + ' words · ~' + readMin + ' min read</span>' +
              '<button class="btn btn-sm btn-danger" style="margin-left:auto;" data-action="delete-chapter" data-id="' + esc(ch.id) + '">Delete</button>' +
            '</div>' +
            '<textarea class="editor-textarea" data-action="edit-ch-content" data-id="' + esc(ch.id) + '" placeholder="Start writing your scene here...">' + esc(ch.content || '') + '</textarea>' +
          '</div>' + styleHtml : '<div class="card">No chapters yet. Click + Chapter to begin.</div>') +
        '</div>' +
      '</div>';
  }

  function renderPlotBoard(book) {
    var acts = ['Act I', 'Act II-A', 'Act II-B', 'Act III'];
    var subplots = ['all', 'main', 'mystery', 'romance', 'world'];
    var filtered = book.chapters.filter(function(c) { return ui.plotFilter === 'all' || c.subplot === ui.plotFilter; });
    return '' +
      '<div class="page-header"><div><h1 class="page-title">Plot Board</h1><p class="page-sub">Visual index cards organized by Act. Move scenes across acts or click to edit.</p></div><button class="btn btn-primary" data-action="open-modal" data-modal="add_chapter">+ Add Scene Card</button></div>' +
      '<div class="filter-row">' +
        subplots.map(function(sp) {
          return '<button class="filter-pill ' + (ui.plotFilter===sp?'active':'') + '" data-action="set-plot-filter" data-val="' + sp + '">' + (sp==='all'?'All Subplots':sp.charAt(0).toUpperCase()+sp.slice(1)) + '</button>';
        }).join('') +
      '</div>' +
      '<div class="kanban-board">' +
        acts.map(function(act, actIdx) {
          var cards = filtered.filter(function(c){ return (c.act || 'Act I') === act; });
          return '<div class="kanban-col" data-drop-act="' + act + '"><div class="kanban-col-head"><span>' + act + '</span><span class="tag">' + cards.length + '</span></div>' +
            cards.map(function(c) {
              return '<div class="scene-card" draggable="true" data-drag-id="' + esc(c.id) + '" data-subplot="' + esc(c.subplot || 'main') + '">' +
                '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:6px;"><strong style="font-size:13.5px;">' + esc(c.title) + '</strong><span class="tag">' + countWords(c.content) + 'w</span></div>' +
                '<p style="font-size:12px;color:var(--ink-muted);margin-bottom:10px;">' + esc(c.summary || (c.content || '').slice(0, 90)) + '</p>' +
                '<div style="display:flex;justify-content:space-between;align-items:center;gap:4px;flex-wrap:wrap;">' +
                  '<span class="tag tag-primary">' + esc(c.subplot || 'main') + '</span>' +
                  '<div style="display:flex;gap:4px;">' +
                    (actIdx > 0 ? '<button class="btn btn-sm" style="padding:2px 6px;" data-action="move-card-act" data-id="' + esc(c.id) + '" data-act="' + acts[actIdx-1] + '">←</button>' : '') +
                    (actIdx < acts.length-1 ? '<button class="btn btn-sm" style="padding:2px 6px;" data-action="move-card-act" data-id="' + esc(c.id) + '" data-act="' + acts[actIdx+1] + '">→</button>' : '') +
                    '<button class="btn btn-sm" style="padding:2px 8px;" data-action="open-chapter" data-id="' + esc(c.id) + '">Edit</button>' +
                  '</div>' +
                '</div>' +
              '</div>';
            }).join('') +
            (cards.length === 0 ? '<div style="font-size:12px;color:var(--ink-soft);text-align:center;padding:18px 8px;">No scenes in ' + act + '</div>' : '') +
          '</div>';
        }).join('') +
      '</div>';
  }

  function renderStructure(book) {
    var st = window.STORYLOOM_STRUCTURES[book.structureId] || window.STORYLOOM_STRUCTURES.three_act;
    var words = totalBookWords(book);
    var pct = Math.min(100, Math.round((words / (book.targetWords || 80000)) * 100));
    var links = book.beatLinks || {};
    var doneCount = st.beats.filter(function(b){ return links[b.id] && links[b.id].done; }).length;
    var beatPct = Math.round((doneCount / st.beats.length) * 100);
    return '' +
      '<div class="page-header"><div><h1 class="page-title">Story Structure <span>· Beat Ruler</span></h1><p class="page-sub">8 proven story structures mapped directly over your real manuscript word count.</p></div><span class="tag tag-sage" style="font-size:13px;padding:6px 12px;">' + doneCount + ' / ' + st.beats.length + ' beats complete (' + beatPct + '%)</span></div>' +
      '<div class="beat-ruler-wrap">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;"><div><div class="card-label">ACTIVE BEAT RULER</div><h2 style="font-family:var(--font-display);font-size:22px;">' + esc(st.name) + '</h2><p style="font-size:13px;color:var(--ink-muted);">' + esc(st.desc) + '</p></div><div class="tag tag-primary">You are at ' + pct + '% (' + words.toLocaleString() + ' words)</div></div>' +
        '<div class="beat-bar"><div class="beat-progress" style="width:' + Math.max(4, pct) + '%"></div><div class="beat-you-here" style="left:' + Math.max(6, Math.min(94, pct)) + '%">YOU ARE HERE · ' + pct + '%</div>' +
          st.beats.map(function(b) {
            var isDone = links[b.id] && links[b.id].done;
            return '<div class="beat-marker" style="left:' + b.pct + '%" title="' + esc(b.name) + ' (' + b.pct + '%)" data-action="toggle-beat" data-id="' + b.id + '"><div class="beat-dot ' + (isDone?'done':'') + '"></div></div>';
          }).join('') +
        '</div>' +
        '<div class="grid-2" style="margin-top:16px;">' +
          st.beats.map(function(b) {
            var link = links[b.id] || {};
            var targetWord = Math.round((b.pct / 100) * (book.targetWords || 80000));
            return '<div class="card" style="padding:12px 14px;display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">' +
              '<div style="display:flex;gap:10px;align-items:flex-start;"><input type="checkbox" ' + (link.done?'checked':'') + ' data-action="toggle-beat" data-id="' + b.id + '" style="margin-top:4px;accent-color:var(--secondary);width:16px;height:16px;" /><div><strong>' + esc(b.name) + '</strong> <span class="tag">' + b.pct + '% · ~' + targetWord.toLocaleString() + 'w</span><div style="font-size:12px;color:var(--ink-muted);margin-top:3px;">' + esc(b.hint) + '</div></div></div>' +
              '<select class="select" style="width:130px;padding:4px 6px;font-size:11.5px;flex-shrink:0;" data-action="link-beat-ch" data-id="' + b.id + '"><option value="">Link chapter…</option>' +
                book.chapters.map(function(c, idx){ return '<option value="' + esc(c.id) + '" ' + (link.chapterId===c.id?'selected':'') + '>Ch. ' + (idx+1) + ': ' + esc(c.title.slice(0,16)) + '</option>'; }).join('') +
              '</select>' +
            '</div>';
          }).join('') +
        '</div>' +
      '</div>' +
      '<div class="card-label" style="margin-bottom:10px;">CHOOSE FROM 8 STORY STRUCTURES</div>' +
      '<div class="grid-4">' +
        Object.keys(window.STORYLOOM_STRUCTURES).map(function(k) {
          var item = window.STORYLOOM_STRUCTURES[k];
          var isAct = item.id === st.id;
          return '<div class="card" style="cursor:pointer;border-color:' + (isAct?'var(--primary)':'var(--border)') + ';background:' + (isAct?'var(--primary-soft)':'var(--surface)') + ';" data-action="select-structure" data-id="' + item.id + '"><strong style="font-size:14px;">' + esc(item.name) + '</strong><div style="font-size:12px;color:var(--ink-muted);margin:4px 0 8px;">' + esc(item.desc) + '</div><span class="tag">' + item.beats.length + ' beats</span></div>';
        }).join('') +
      '</div>';
  }

  function renderRelationshipWeb(book) {
    var chars = book.characters || [];
    if (chars.length === 0) return '<div class="card">Add at least 2 characters to build your Relationship Web.</div>';
    var w = 820, h = 420, cx = w / 2, cy = h / 2, rx = 280, ry = 148;
    var pos = {};
    chars.forEach(function(c, idx) {
      var angle = (2 * Math.PI * idx / chars.length) - Math.PI / 2;
      pos[c.id] = { x: Math.round(cx + rx * Math.cos(angle)), y: Math.round(cy + ry * Math.sin(angle)) };
    });
    var typeColors = { romance: '#A84A5C', rival: '#B83333', mentor: '#C68B2C', family: '#7A2E4D', ally: '#3E6B52' };
    var lines = (book.relationships || []).map(function(rel) {
      var p1 = pos[rel.from], p2 = pos[rel.to];
      if (!p1 || !p2) return '';
      var mx = Math.round((p1.x + p2.x) / 2), my = Math.round((p1.y + p2.y) / 2);
      var col = typeColors[rel.type] || '#C85A32';
      return '<line x1="' + p1.x + '" y1="' + p1.y + '" x2="' + p2.x + '" y2="' + p2.y + '" stroke="' + col + '" stroke-width="2.5" stroke-dasharray="' + (rel.type==='rival'?'6,4':'none') + '" opacity="0.85"/>' +
        '<rect x="' + (mx - 54) + '" y="' + (my - 12) + '" width="108" height="22" rx="11" fill="var(--surface)" stroke="' + col + '" stroke-width="1.2"/>' +
        '<text x="' + mx + '" y="' + (my + 3) + '" text-anchor="middle" font-size="10.5" font-weight="600" fill="var(--ink)">' + esc(rel.label.slice(0,16)) + '</text>';
    }).join('');
    var nodes = chars.map(function(c) {
      var p = pos[c.id];
      var initials = c.name.split(' ').map(function(s){ return s[0] || ''; }).join('').slice(0,2).toUpperCase();
      return '<g><circle cx="' + p.x + '" cy="' + p.y + '" r="30" fill="' + (c.avatarColor || '#C85A32') + '" stroke="var(--surface)" stroke-width="4"/><text x="' + p.x + '" y="' + (p.y + 5) + '" text-anchor="middle" font-size="14" font-weight="700" fill="#FFFFFF">' + esc(initials) + '</text><text x="' + p.x + '" y="' + (p.y + 46) + '" text-anchor="middle" font-size="12.5" font-weight="700" fill="var(--ink)">' + esc(c.name) + '</text><text x="' + p.x + '" y="' + (p.y + 60) + '" text-anchor="middle" font-size="10.5" fill="var(--ink-muted)">' + esc(c.role) + '</text></g>';
    }).join('');
    return '<div class="rel-web-box"><div style="padding:14px 18px;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;"><div><strong>Interactive Relationship Web</strong> <span style="font-size:12px;color:var(--ink-muted);">(' + book.relationships.length + ' ties mapped)</span></div><button class="btn btn-sm btn-primary" data-action="open-modal" data-modal="add_rel">+ Add Relationship</button></div><svg viewBox="0 0 820 440" style="width:100%;height:auto;display:block;background:var(--bg);">' + lines + nodes + '</svg></div>';
  }

  function renderCharacters(book) {
    return '' +
      '<div class="page-header"><div><h1 class="page-title">Characters</h1><p class="page-sub">' + book.characters.length + ' in cast · ' + book.relationships.length + ' mapped relationships · 20 character interview questions</p></div><div style="display:flex;gap:8px;"><button class="btn ' + (ui.charTab==='profiles'?'btn-primary':'') + '" data-action="set-char-tab" data-val="profiles">Profiles</button><button class="btn ' + (ui.charTab==='web'?'btn-primary':'') + '" data-action="set-char-tab" data-val="web">Relationship Web</button><button class="btn ' + (ui.charTab==='interview'?'btn-primary':'') + '" data-action="set-char-tab" data-val="interview">Interview Qs</button><button class="btn btn-secondary" data-action="open-modal" data-modal="add_char">+ Character</button></div></div>' +
      (ui.charTab === 'web' ? renderRelationshipWeb(book) :
       ui.charTab === 'interview' ? '<div class="card"><div class="card-label">DEEP CHARACTER INTERVIEW QUESTIONS</div><div class="grid-2">' + window.STORYLOOM_INTERVIEW_QUESTIONS.map(function(q, i){ return '<div style="padding:10px 12px;border:1px solid var(--border);border-radius:8px;background:var(--bg);"><strong style="color:var(--primary);">Q' + (i+1) + '.</strong> ' + esc(q) + '</div>'; }).join('') + '</div></div>' :
       '<div class="grid-2">' + book.characters.map(function(c) {
          var initials = c.name.split(' ').map(function(s){ return s[0] || ''; }).join('').slice(0,2).toUpperCase();
          return '<div class="card" style="border-top:4px solid ' + (c.avatarColor || 'var(--primary)') + ';"><div style="display:flex;align-items:center;gap:12px;margin-bottom:12px;"><div style="width:44px;height:44px;border-radius:50%;background:' + (c.avatarColor || 'var(--primary)') + ';color:#FFF;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:15px;flex-shrink:0;">' + esc(initials) + '</div><div><h3 style="font-family:var(--font-display);font-size:19px;">' + esc(c.name) + '</h3><div style="display:flex;gap:6px;margin-top:2px;"><span class="tag tag-primary">' + esc(c.role) + '</span>' + (c.age ? '<span class="tag">Age ' + esc(c.age) + '</span>' : '') + '</div></div><button class="btn btn-sm btn-danger" style="margin-left:auto;" data-action="delete-char" data-id="' + esc(c.id) + '">×</button></div>' +
            '<div style="font-size:13px;display:flex;flex-direction:column;gap:6px;">' +
              '<div><strong>Want:</strong> ' + esc(c.want) + '</div>' +
              '<div><strong>Need:</strong> ' + esc(c.need) + '</div>' +
              '<div><strong>Conflict:</strong> ' + esc(c.conflict) + '</div>' +
              '<div><strong>Arc:</strong> <span style="color:var(--secondary);font-weight:600;">' + esc(c.arc) + '</span></div>' +
              '<div><strong>Traits & Voice:</strong> ' + esc(c.traits) + ' · ' + esc(c.voice) + '</div>' +
            '</div></div>';
        }).join('') + '</div>');
  }

  function renderWorld(book) {
    var cats = ['All', 'Location', 'Lore & Rules', 'Faction', 'Item / Magic', 'Culture'];
    var items = book.world.filter(function(w) {
      var okCat = ui.worldFilter === 'All' || w.category === ui.worldFilter;
      var okQ = !ui.worldSearch || (w.name + ' ' + w.summary + ' ' + w.details).toLowerCase().indexOf(ui.worldSearch.toLowerCase()) >= 0;
      return okCat && okQ;
    });
    return '' +
      '<div class="page-header"><div><h1 class="page-title">World <span>· Story Bible</span></h1><p class="page-sub">Locations, lore, rules, factions, and artifacts in one searchable encyclopedia.</p></div><button class="btn btn-primary" data-action="open-modal" data-modal="add_world">+ Add Entry</button></div>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px;align-items:center;"><input class="input" style="max-width:280px;" placeholder="Search story bible..." value="' + esc(ui.worldSearch) + '" data-action="search-world" /><div class="filter-row" style="margin-bottom:0;">' +
        cats.map(function(c){ return '<button class="filter-pill ' + (ui.worldFilter===c?'active':'') + '" data-action="set-world-filter" data-val="' + c + '">' + c + '</button>'; }).join('') +
      '</div></div>' +
      '<div class="grid-3">' + items.map(function(w) {
        return '<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;"><span class="tag tag-sage">' + esc(w.category) + '</span><button class="btn btn-sm btn-danger" data-action="delete-world" data-id="' + esc(w.id) + '">×</button></div><h3 style="font-family:var(--font-display);font-size:18px;margin-bottom:6px;">' + esc(w.name) + '</h3><p style="font-size:13px;margin-bottom:8px;">' + esc(w.summary) + '</p><p style="font-size:12px;color:var(--ink-muted);border-top:1px solid var(--border);padding-top:8px;">' + esc(w.details) + '</p></div>';
      }).join('') + '</div>';
  }

  function renderTimeline(book) {
    var lines = ['All'];
    book.timeline.forEach(function(t){ if (lines.indexOf(t.storyline) < 0) lines.push(t.storyline); });
    var items = book.timeline.filter(function(t){ return ui.timelineFilter === 'All' || t.storyline === ui.timelineFilter; });
    return '' +
      '<div class="page-header"><div><h1 class="page-title">Timeline</h1><p class="page-sub">Track story chronology, flashbacks, and subplot convergence.</p></div><button class="btn btn-primary" data-action="open-modal" data-modal="add_timeline">+ Add Event</button></div>' +
      '<div class="filter-row">' + lines.map(function(l){ return '<button class="filter-pill ' + (ui.timelineFilter===l?'active':'') + '" data-action="set-tl-filter" data-val="' + esc(l) + '">' + esc(l) + '</button>'; }).join('') + '</div>' +
      '<div style="border-left:3px solid var(--primary);padding-left:20px;display:flex;flex-direction:column;gap:14px;">' +
        items.map(function(t) {
          return '<div class="card" style="position:relative;"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;"><div style="display:flex;gap:8px;align-items:center;"><span class="tag tag-primary">' + esc(t.era) + '</span><span class="tag tag-gold">' + esc(t.storyline) + '</span><span class="tag">' + esc(t.chapter) + '</span></div><button class="btn btn-sm btn-danger" data-action="delete-timeline" data-id="' + esc(t.id) + '">×</button></div><h3 style="font-family:var(--font-display);font-size:18px;">' + esc(t.title) + '</h3><p style="font-size:13px;color:var(--ink-muted);margin-top:4px;">' + esc(t.notes) + '</p></div>';
        }).join('') +
      '</div>';
  }

  function renderResearch(book) {
    var items = book.research.filter(function(r){ return !ui.researchSearch || (r.title + ' ' + r.notes + ' ' + r.tags).toLowerCase().indexOf(ui.researchSearch.toLowerCase()) >= 0; });
    return '' +
      '<div class="page-header"><div><h1 class="page-title">Research Vault</h1><p class="page-sub">Keep historical facts, sensory details, quotes, and source citations organized.</p></div><button class="btn btn-primary" data-action="open-modal" data-modal="add_research">+ Add Note</button></div>' +
      '<div style="margin-bottom:14px;"><input class="input" style="max-width:320px;" placeholder="Search research notes & tags..." value="' + esc(ui.researchSearch) + '" data-action="search-research" /></div>' +
      '<div class="grid-3">' + items.map(function(r) {
        return '<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;"><span class="tag tag-accent">' + esc(r.category) + '</span><button class="btn btn-sm btn-danger" data-action="delete-research" data-id="' + esc(r.id) + '">×</button></div><h3 style="font-family:var(--font-display);font-size:17px;margin-bottom:6px;">' + esc(r.title) + '</h3><p style="font-size:13px;margin-bottom:8px;">' + esc(r.notes) + '</p><div style="font-size:11.5px;color:var(--ink-muted);">Source: ' + esc(r.source) + ' · Tags: ' + esc(r.tags) + '</div></div>';
      }).join('') + '</div>';
  }

  function renderIdeas(book) {
    var tags = ['All', 'Dialogue', 'Twist', 'Scene', 'Character', 'Title'];
    var items = book.ideas.filter(function(i){ return ui.ideaFilter === 'All' || i.tag === ui.ideaFilter; });
    return '' +
      '<div class="page-header"><div><h1 class="page-title">Idea Jar</h1><p class="page-sub">Capture stray sparks and promote any idea straight onto your Plot Board in one click.</p></div><button class="btn btn-primary" data-action="open-modal" data-modal="add_idea">+ Capture Idea</button></div>' +
      '<div class="filter-row">' + tags.map(function(t){ return '<button class="filter-pill ' + (ui.ideaFilter===t?'active':'') + '" data-action="set-idea-filter" data-val="' + t + '">' + t + '</button>'; }).join('') + '</div>' +
      '<div class="grid-2">' + items.map(function(i) {
        return '<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;"><span class="tag tag-gold">' + esc(i.tag) + '</span><div style="display:flex;gap:6px;"><button class="btn btn-sm btn-secondary" data-action="promote-idea" data-id="' + esc(i.id) + '">→ Promote to Plot Board</button><button class="btn btn-sm btn-danger" data-action="delete-idea" data-id="' + esc(i.id) + '">×</button></div></div><h3 style="font-family:var(--font-display);font-size:17px;margin-bottom:6px;">' + esc(i.title) + '</h3><p style="font-size:13px;color:var(--ink-muted);">' + esc(i.notes) + '</p></div>';
      }).join('') + '</div>';
  }

  function renderGoals(book) {
    var words = totalBookWords(book);
    var remaining = Math.max(0, (book.targetWords || 80000) - words);
    var daysLeft = Math.max(1, Math.ceil((new Date(book.deadline || '2027-03-31') - new Date()) / 86400000));
    var neededPerDay = Math.ceil(remaining / daysLeft);
    var mm = String(Math.floor(ui.sprintSecondsLeft / 60)).padStart(2, '0');
    var ss = String(ui.sprintSecondsLeft % 60).padStart(2, '0');
    return '' +
      '<div class="page-header"><div><h1 class="page-title">Goals &amp; Sprints</h1><p class="page-sub">Daily writing targets, 30-day streak heatmap, and built-in Pomodoro Sprint Timer.</p></div><button class="btn btn-primary" data-action="open-modal" data-modal="log_words">+ Log Writing Session</button></div>' +
      '<div class="grid-3" style="margin-bottom:16px;">' +
        '<div class="card"><div class="card-label">MANUSCRIPT TARGET</div><div style="font-size:26px;font-weight:700;">' + words.toLocaleString() + ' <span style="font-size:14px;color:var(--ink-muted);font-weight:500;">/ ' + book.targetWords.toLocaleString() + '</span></div><div style="font-size:12.5px;color:var(--ink-muted);margin-top:6px;">' + remaining.toLocaleString() + ' words remaining · ' + daysLeft + ' days until deadline</div></div>' +
        '<div class="card"><div class="card-label">AUTO-CALCULATED DAILY PACE</div><div style="font-size:26px;font-weight:700;color:var(--primary);">' + neededPerDay.toLocaleString() + ' words/day</div><div style="font-size:12.5px;color:var(--ink-muted);margin-top:6px;">Your daily goal: ' + book.dailyGoal.toLocaleString() + ' words · Today: ' + (book.todayWords || 0) + ' words</div></div>' +
        '<div class="card" style="border-top:4px solid var(--secondary);"><div class="card-label">POMODORO SPRINT TIMER</div><div id="sprint-display" style="font-family:var(--font-display);font-size:34px;font-weight:700;letter-spacing:0.04em;margin:2px 0 10px;">' + mm + ':' + ss + '</div><div style="display:flex;gap:6px;flex-wrap:wrap;">' +
          '<button class="btn btn-sm btn-primary" data-action="sprint-toggle">' + (ui.sprintRunning ? 'Pause' : 'Start Sprint') + '</button>' +
          '<button class="btn btn-sm" data-action="sprint-set" data-min="15">15m</button>' +
          '<button class="btn btn-sm" data-action="sprint-set" data-min="25">25m</button>' +
          '<button class="btn btn-sm" data-action="sprint-set" data-min="45">45m</button>' +
        '</div></div>' +
      '</div>' +
      '<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;"><div class="card-label" style="margin:0;">30-DAY WRITING STREAK HEATMAP</div><span class="tag tag-gold">🔥 Current Streak: ' + book.streakDays + ' days</span></div><div class="heatmap-grid">' +
        (book.heatmap || []).map(function(h) {
          var lvl = h.words >= 1100 ? 'heat-3' : h.words >= 600 ? 'heat-2' : h.words > 0 ? 'heat-1' : '';
          return '<div class="heat-cell ' + lvl + '" title="' + esc(h.date) + ': ' + h.words + ' words"><span>' + h.dayLabel + '</span><span style="font-size:9px;opacity:0.8;">' + (h.words ? h.words : '—') + '</span></div>';
        }).join('') +
      '</div></div>';
  }

  function renderRevision(book) {
    var done = book.revisionPasses.filter(function(r){ return r.done; }).length;
    var pct = book.revisionPasses.length ? Math.round((done / book.revisionPasses.length) * 100) : 0;
    return '' +
      '<div class="page-header"><div><h1 class="page-title">Revision &amp; Beta Feedback</h1><p class="page-sub">Multi-pass editing checklist and beta reader notes tracker.</p></div><div style="display:flex;gap:8px;"><button class="btn btn-primary" data-action="open-modal" data-modal="add_rev">+ Editing Task</button><button class="btn" data-action="open-modal" data-modal="add_beta">+ Beta Note</button></div></div>' +
      '<div class="grid-2">' +
        '<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;"><div class="card-label" style="margin:0;">MULTI-PASS EDITING CHECKLIST</div><span class="tag tag-sage">' + pct + '% Complete</span></div><div class="progress-track" style="margin-bottom:14px;"><div class="progress-fill sage" style="width:' + pct + '%"></div></div>' +
          book.revisionPasses.map(function(r) {
            return '<div style="display:flex;align-items:flex-start;gap:10px;padding:9px 0;border-bottom:1px solid var(--border);"><input type="checkbox" ' + (r.done?'checked':'') + ' data-action="toggle-rev" data-id="' + esc(r.id) + '" style="margin-top:3px;accent-color:var(--secondary);width:16px;height:16px;" /><div style="flex:1;"><span class="tag" style="margin-bottom:3px;">' + esc(r.pass) + '</span><div style="text-decoration:' + (r.done?'line-through':'none') + ';color:' + (r.done?'var(--ink-soft)':'var(--ink)') + ';">' + esc(r.task) + '</div></div></div>';
          }).join('') +
        '</div>' +
        '<div class="card"><div class="card-label">BETA READER FEEDBACK LOG</div>' +
          book.betaNotes.map(function(b) {
            return '<div style="padding:10px 0;border-bottom:1px solid var(--border);"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;"><strong>' + esc(b.reader) + ' <span class="tag">' + esc(b.chapter) + '</span></strong><button class="btn btn-sm ' + (b.resolved?'btn-secondary':'') + '" data-action="toggle-beta" data-id="' + esc(b.id) + '">' + (b.resolved ? '✓ Resolved' : 'Mark Resolved') + '</button></div><p style="font-size:13px;color:var(--ink-muted);">' + esc(b.note) + '</p></div>';
          }).join('') +
        '</div>' +
      '</div>';
  }

  function renderPublishing(book) {
    var p = book.pitch || { elevator:'', blurb:'', synopsis:'' };
    return '' +
      '<div class="page-header"><div><h1 class="page-title">Publishing &amp; Query Tracker</h1><p class="page-sub">Track literary agent submissions and craft your pitch kit.</p></div><button class="btn btn-primary" data-action="open-modal" data-modal="add_query">+ Add Query</button></div>' +
      '<div class="card" style="margin-bottom:16px;overflow-x:auto;"><div class="card-label">AGENT &amp; PUBLISHER SUBMISSIONS</div>' +
        '<table style="width:100%;border-collapse:collapse;font-size:13px;"><thead><tr style="border-bottom:2px solid var(--border);text-align:left;color:var(--ink-muted);"><th style="padding:8px;">Agent</th><th style="padding:8px;">Agency</th><th style="padding:8px;">Date</th><th style="padding:8px;">Status</th><th style="padding:8px;">Notes</th></tr></thead><tbody>' +
          book.queries.map(function(q) {
            var badge = q.status==='Full Request'?'tag-sage':q.status==='Offer'?'tag-primary':q.status==='Pass'?'tag-accent':'tag-gold';
            return '<tr style="border-bottom:1px solid var(--border);"><td style="padding:9px 8px;font-weight:700;">' + esc(q.agent) + '</td><td style="padding:9px 8px;">' + esc(q.agency) + '</td><td style="padding:9px 8px;">' + esc(q.date) + '</td><td style="padding:9px 8px;"><span class="tag ' + badge + '">' + esc(q.status) + '</span></td><td style="padding:9px 8px;color:var(--ink-muted);">' + esc(q.notes) + '</td></tr>';
          }).join('') +
        '</tbody></table>' +
      '</div>' +
      '<div class="grid-3">' +
        '<div class="card"><div class="card-label">ELEVATOR PITCH / LOGLINE</div><textarea class="textarea" rows="5" data-action="edit-pitch" data-field="elevator">' + esc(p.elevator) + '</textarea></div>' +
        '<div class="card"><div class="card-label">BACK-COVER BLURB</div><textarea class="textarea" rows="5" data-action="edit-pitch" data-field="blurb">' + esc(p.blurb) + '</textarea></div>' +
        '<div class="card"><div class="card-label">1-PAGE SYNOPSIS</div><textarea class="textarea" rows="5" data-action="edit-pitch" data-field="synopsis">' + esc(p.synopsis) + '</textarea></div>' +
      '</div>';
  }

  function renderProjects() {
    return '' +
      '<div class="page-header"><div><h1 class="page-title">Projects <span>· Bookshelf</span></h1><p class="page-sub">Manage multiple novels, series, and drafts — each with its own Story Bible.</p></div><button class="btn btn-primary" data-action="open-modal" data-modal="add_book">+ New Novel</button></div>' +
      '<div class="grid-3">' + state.books.map(function(b) {
        var isAct = b.id === state.activeBookId;
        var w = totalBookWords(b);
        return '<div class="card" style="border-top:6px solid ' + (b.coverColor || 'var(--primary)') + ';">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;"><span class="tag ' + (isAct?'tag-primary':'') + '">' + (isAct ? 'Active Novel' : esc(b.status)) + '</span><span class="tag">' + w.toLocaleString() + ' words</span></div>' +
          '<h3 style="font-family:var(--font-display);font-size:21px;margin-bottom:4px;">' + esc(b.title) + '</h3>' +
          '<p style="font-size:12.5px;color:var(--ink-muted);margin-bottom:14px;">' + esc(b.genre) + ' · ' + b.chapters.length + ' chapters · ' + b.characters.length + ' characters</p>' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
            (!isAct ? '<button class="btn btn-sm btn-primary" data-action="switch-book" data-id="' + esc(b.id) + '">Open Novel</button>' : '<button class="btn btn-sm btn-secondary" data-action="goto" data-tab="manuscript">Write Now</button>') +
            '<button class="btn btn-sm" data-action="dup-book" data-id="' + esc(b.id) + '">Duplicate</button>' +
            (state.books.length > 1 ? '<button class="btn btn-sm btn-danger" data-action="del-book" data-id="' + esc(b.id) + '">Delete</button>' : '') +
          '</div></div>';
      }).join('') + '</div>';
  }

  function renderExport(book) {
    return '' +
      '<div class="page-header"><div><h1 class="page-title">Export, Backup &amp; Device Transfer</h1><p class="page-sub">Your words belong to you. Export anytime or transfer offline between phone &amp; laptop.</p></div></div>' +
      '<div class="grid-2" style="margin-bottom:16px;">' +
        '<div class="card"><div class="card-label">MANUSCRIPT EXPORTS</div><p style="font-size:13px;color:var(--ink-muted);margin-bottom:14px;">Export "' + esc(book.title) + '" in standard manuscript formats for Word, Scrivener, Google Docs, or print.</p><div style="display:flex;gap:8px;flex-wrap:wrap;">' +
          '<button class="btn btn-primary" data-action="export" data-fmt="doc">📄 Word (.doc)</button>' +
          '<button class="btn" data-action="export" data-fmt="md">Markdown (.md)</button>' +
          '<button class="btn" data-action="export" data-fmt="txt">Plain Text (.txt)</button>' +
          '<button class="btn" data-action="export" data-fmt="print">🖨 Print / PDF</button>' +
        '</div></div>' +
        '<div class="card"><div class="card-label">FULL JSON BACKUP &amp; DRAFT IMPORT</div><p style="font-size:13px;color:var(--ink-muted);margin-bottom:14px;">Download a complete backup of all books &amp; story bibles, restore a backup, or import an existing .txt/.md draft.</p><div style="display:flex;gap:8px;flex-wrap:wrap;">' +
          '<button class="btn btn-secondary" data-action="export" data-fmt="json">💾 Download Backup (.json)</button>' +
          '<button class="btn" data-action="trigger-restore">Restore Backup</button>' +
          '<button class="btn" data-action="open-modal" data-modal="import_draft">Import Draft Text</button>' +
          '<input type="file" id="restore-file-input" accept=".json" style="display:none;" />' +
        '</div></div>' +
      '</div>' +
      '<div class="card" style="border-left:4px solid var(--primary);"><div class="card-label">PHONE ↔ LAPTOP TRANSFER SYNC CODE (100% OFFLINE · NO SERVER)</div><p style="font-size:13px;color:var(--ink-muted);margin-bottom:12px;">Move your entire Storyloom library between your phone, iPad, and laptop without any cloud account. Copy your Sync Code on one device and paste it on the other.</p><div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;"><button class="btn btn-primary" data-action="gen-sync-code">Copy Sync Code</button><button class="btn" data-action="open-modal" data-modal="paste_sync">Paste Sync Code to Restore</button></div><textarea id="sync-code-preview" class="textarea" rows="2" readonly placeholder="Click Copy Sync Code to generate your compressed offline snapshot..."></textarea></div>';
  }

  function renderSettings() {
    var themes = [
      { id: 'terracotta', name: 'Terracotta Studio', swatch: ['#FAF7F5','#C85A32','#3E6B52'] },
      { id: 'sage', name: 'Botanical Sage', swatch: ['#F5F8F6','#3E6B52','#8A5A32'] },
      { id: 'burgundy', name: 'Burgundy Editorial', swatch: ['#FAF5F7','#7A2E4D','#C85A32'] },
      { id: 'amber', name: 'Amber Dusk (Dark)', swatch: ['#1B1715','#E09132','#68A37E'] },
      { id: 'rosewood', name: 'Rosewood Ink', swatch: ['#FAF6F6','#A84A5C','#3E6B52'] }
    ];
    return '' +
      '<div class="page-header"><div><h1 class="page-title">Settings</h1><p class="page-sub">Customize your writing studio theme, typography, and offline privacy controls.</p></div></div>' +
      '<div class="card" style="margin-bottom:16px;"><div class="card-label">5 EDITORIAL COLOR THEMES</div><div class="grid-3">' +
        themes.map(function(t) {
          var act = state.theme === t.id;
          return '<div class="card" style="cursor:pointer;border-color:' + (act?'var(--primary)':'var(--border)') + ';border-width:' + (act?'2px':'1px') + ';" data-action="set-theme" data-val="' + t.id + '"><div style="display:flex;gap:6px;margin-bottom:8px;">' + t.swatch.map(function(c){ return '<span style="width:22px;height:22px;border-radius:50%;background:' + c + ';border:1px solid var(--border-strong);"></span>'; }).join('') + '</div><strong>' + esc(t.name) + '</strong></div>';
        }).join('') +
      '</div></div>' +
      '<div class="grid-2">' +
        '<div class="card"><div class="card-label">AUTHOR &amp; TYPOGRAPHY</div>' +
          '<div class="form-row"><label class="form-label">Author Name</label><input class="input" value="' + esc(state.authorName) + '" data-action="set-author" /></div>' +
          '<div class="form-row"><label class="form-label">Manuscript Font</label><select class="select" data-action="set-font">' +
            '<option value="\'Lora\', \'Georgia\', serif" ' + (state.writingFont.indexOf('Lora')>=0?'selected':'') + '>Lora (Editorial Serif)</option>' +
            '<option value="\'Georgia\', serif" ' + (state.writingFont.indexOf('Georgia')===1?'selected':'') + '>Georgia (Classic Book)</option>' +
            '<option value="\'Plus Jakarta Sans\', sans-serif" ' + (state.writingFont.indexOf('Jakarta')>=0?'selected':'') + '>Plus Jakarta Sans (Clean Modern)</option>' +
          '</select></div>' +
          '<div class="form-row"><label class="form-label">Manuscript Font Size (' + state.writingSize + 'px)</label><input type="range" min="14" max="22" value="' + state.writingSize + '" data-action="set-size" style="width:100%;accent-color:var(--primary);" /></div>' +
        '</div>' +
        '<div class="card"><div class="card-label">PRIVACY &amp; SAMPLE DATA</div><p style="font-size:13px;color:var(--ink-muted);margin-bottom:12px;"><strong>100% Offline &amp; Private.</strong> No AI, no accounts, no tracking. Everything auto-saves directly to this device.</p><div style="display:flex;gap:8px;flex-wrap:wrap;"><button class="btn" data-action="reset-sample">Reload Sample Novel</button><button class="btn btn-danger" data-action="start-blank">Start Fresh Blank Novel</button></div></div>' +
      '</div>';
  }

  /* ---- MODALS ---- */
  function renderModal(book) {
    if (!ui.modal) return '';
    var m = ui.modal;
    var body = '';
    if (m.type === 'demo_upgrade') {
      body = '<div class="modal-header"><h3 class="modal-title">Unlock Full Storyloom App</h3><button class="btn btn-sm" data-action="close-modal">×</button></div><p style="margin-bottom:16px;color:var(--ink-muted);">' + esc(m.reason) + '</p><div style="display:flex;gap:10px;justify-content:flex-end;"><button class="btn" data-action="close-modal">Keep Exploring</button><a class="btn btn-primary" href="' + ETSY_URL + '" target="_blank" rel="noopener">Get Full App on Etsy →</a></div>';
    } else if (m.type === 'add_chapter') {
      body = '<div class="modal-header"><h3 class="modal-title">New Chapter / Scene</h3><button class="btn btn-sm" data-action="close-modal">×</button></div><form data-form="add_chapter">' +
        '<div class="form-row"><label class="form-label">Title</label><input class="input" name="title" required placeholder="e.g., The Midnight Letter" /></div>' +
        '<div class="grid-2"><div class="form-row"><label class="form-label">Act</label><select class="select" name="act"><option>Act I</option><option>Act II-A</option><option>Act II-B</option><option>Act III</option></select></div><div class="form-row"><label class="form-label">Subplot</label><select class="select" name="subplot"><option value="main">Main Plot</option><option value="mystery">Mystery</option><option value="romance">Romance</option><option value="world">World</option></select></div></div>' +
        '<div class="form-row"><label class="form-label">POV Character</label><input class="input" name="pov" placeholder="Mara Linwood" /></div>' +
        '<div class="form-row"><label class="form-label">Scene Summary</label><textarea class="textarea" name="summary" rows="3"></textarea></div>' +
        '<button class="btn btn-primary" type="submit">Create Chapter</button></form>';
    } else if (m.type === 'add_char') {
      body = '<div class="modal-header"><h3 class="modal-title">Add Character</h3><button class="btn btn-sm" data-action="close-modal">×</button></div><form data-form="add_char">' +
        '<div class="grid-2"><div class="form-row"><label class="form-label">Name</label><input class="input" name="name" required /></div><div class="form-row"><label class="form-label">Role</label><select class="select" name="role"><option>Protagonist</option><option>Antagonist</option><option>Love Interest</option><option>Mentor</option><option>Foil</option><option>Supporting</option></select></div></div>' +
        '<div class="form-row"><label class="form-label">Want (External Goal)</label><input class="input" name="want" /></div>' +
        '<div class="form-row"><label class="form-label">Need (Internal Growth)</label><input class="input" name="need" /></div>' +
        '<div class="form-row"><label class="form-label">Conflict &amp; Arc</label><input class="input" name="arc" /></div>' +
        '<button class="btn btn-primary" type="submit">Save Character</button></form>';
    } else if (m.type === 'add_rel') {
      var opts = book.characters.map(function(c){ return '<option value="' + esc(c.id) + '">' + esc(c.name) + '</option>'; }).join('');
      body = '<div class="modal-header"><h3 class="modal-title">Add Relationship Tie</h3><button class="btn btn-sm" data-action="close-modal">×</button></div><form data-form="add_rel">' +
        '<div class="grid-2"><div class="form-row"><label class="form-label">From</label><select class="select" name="from">' + opts + '</select></div><div class="form-row"><label class="form-label">To</label><select class="select" name="to">' + opts + '</select></div></div>' +
        '<div class="grid-2"><div class="form-row"><label class="form-label">Label</label><input class="input" name="label" required placeholder="e.g., Childhood Rival" /></div><div class="form-row"><label class="form-label">Type</label><select class="select" name="type"><option value="ally">Ally</option><option value="rival">Rival</option><option value="romance">Romance</option><option value="mentor">Mentor</option><option value="family">Family</option></select></div></div>' +
        '<button class="btn btn-primary" type="submit">Add Tie</button></form>';
    } else if (m.type === 'add_world') {
      body = '<div class="modal-header"><h3 class="modal-title">Add Story Bible Entry</h3><button class="btn btn-sm" data-action="close-modal">×</button></div><form data-form="add_world">' +
        '<div class="grid-2"><div class="form-row"><label class="form-label">Name</label><input class="input" name="name" required /></div><div class="form-row"><label class="form-label">Category</label><select class="select" name="category"><option>Location</option><option>Lore & Rules</option><option>Faction</option><option>Item / Magic</option><option>Culture</option></select></div></div>' +
        '<div class="form-row"><label class="form-label">Summary</label><input class="input" name="summary" required /></div>' +
        '<div class="form-row"><label class="form-label">Details</label><textarea class="textarea" name="details" rows="3"></textarea></div>' +
        '<button class="btn btn-primary" type="submit">Save Entry</button></form>';
    } else if (m.type === 'add_timeline') {
      body = '<div class="modal-header"><h3 class="modal-title">Add Timeline Event</h3><button class="btn btn-sm" data-action="close-modal">×</button></div><form data-form="add_timeline">' +
        '<div class="grid-2"><div class="form-row"><label class="form-label">Date / Era</label><input class="input" name="era" required placeholder="Day 4 · Dec 15" /></div><div class="form-row"><label class="form-label">Storyline</label><input class="input" name="storyline" value="Main Mystery" /></div></div>' +
        '<div class="form-row"><label class="form-label">Event Title</label><input class="input" name="title" required /></div>' +
        '<div class="form-row"><label class="form-label">Notes</label><textarea class="textarea" name="notes" rows="2"></textarea></div>' +
        '<button class="btn btn-primary" type="submit">Add Event</button></form>';
    } else if (m.type === 'add_research') {
      body = '<div class="modal-header"><h3 class="modal-title">Add Research Note</h3><button class="btn btn-sm" data-action="close-modal">×</button></div><form data-form="add_research">' +
        '<div class="grid-2"><div class="form-row"><label class="form-label">Title</label><input class="input" name="title" required /></div><div class="form-row"><label class="form-label">Category</label><input class="input" name="category" value="History" /></div></div>' +
        '<div class="form-row"><label class="form-label">Source / URL</label><input class="input" name="source" /></div>' +
        '<div class="form-row"><label class="form-label">Notes</label><textarea class="textarea" name="notes" rows="3" required></textarea></div>' +
        '<button class="btn btn-primary" type="submit">Save Note</button></form>';
    } else if (m.type === 'add_idea') {
      body = '<div class="modal-header"><h3 class="modal-title">Capture Story Idea</h3><button class="btn btn-sm" data-action="close-modal">×</button></div><form data-form="add_idea">' +
        '<div class="form-row"><label class="form-label">Tag</label><select class="select" name="tag"><option>Twist</option><option>Scene</option><option>Dialogue</option><option>Character</option><option>Title</option></select></div>' +
        '<div class="form-row"><label class="form-label">Idea</label><input class="input" name="title" required /></div>' +
        '<div class="form-row"><label class="form-label">Notes</label><textarea class="textarea" name="notes" rows="2"></textarea></div>' +
        '<button class="btn btn-primary" type="submit">Save to Idea Jar</button></form>';
    } else if (m.type === 'log_words') {
      body = '<div class="modal-header"><h3 class="modal-title">Log Writing Session</h3><button class="btn btn-sm" data-action="close-modal">×</button></div><form data-form="log_words">' +
        '<div class="form-row"><label class="form-label">Words Written Today</label><input class="input" type="number" name="words" value="500" min="1" required /></div>' +
        '<button class="btn btn-primary" type="submit">Add to Today\'s Total</button></form>';
    } else if (m.type === 'add_rev') {
      body = '<div class="modal-header"><h3 class="modal-title">Add Revision Task</h3><button class="btn btn-sm" data-action="close-modal">×</button></div><form data-form="add_rev">' +
        '<div class="form-row"><label class="form-label">Pass</label><select class="select" name="pass"><option>Developmental Pass</option><option>Line Edit</option><option>Continuity Check</option><option>Proofread</option></select></div>' +
        '<div class="form-row"><label class="form-label">Task</label><input class="input" name="task" required /></div>' +
        '<button class="btn btn-primary" type="submit">Add Task</button></form>';
    } else if (m.type === 'add_beta') {
      body = '<div class="modal-header"><h3 class="modal-title">Add Beta Reader Note</h3><button class="btn btn-sm" data-action="close-modal">×</button></div><form data-form="add_beta">' +
        '<div class="grid-2"><div class="form-row"><label class="form-label">Reader</label><input class="input" name="reader" required /></div><div class="form-row"><label class="form-label">Chapter</label><input class="input" name="chapter" value="Ch. 1" /></div></div>' +
        '<div class="form-row"><label class="form-label">Feedback</label><textarea class="textarea" name="note" rows="3" required></textarea></div>' +
        '<button class="btn btn-primary" type="submit">Save Feedback</button></form>';
    } else if (m.type === 'add_query') {
      body = '<div class="modal-header"><h3 class="modal-title">Log Literary Query</h3><button class="btn btn-sm" data-action="close-modal">×</button></div><form data-form="add_query">' +
        '<div class="grid-2"><div class="form-row"><label class="form-label">Agent Name</label><input class="input" name="agent" required /></div><div class="form-row"><label class="form-label">Agency</label><input class="input" name="agency" required /></div></div>' +
        '<div class="grid-2"><div class="form-row"><label class="form-label">Status</label><select class="select" name="status"><option>Pending</option><option>Full Request</option><option>Offer</option><option>Pass</option></select></div><div class="form-row"><label class="form-label">Date</label><input class="input" type="date" name="date" value="' + new Date().toISOString().slice(0,10) + '" /></div></div>' +
        '<div class="form-row"><label class="form-label">Notes</label><input class="input" name="notes" /></div>' +
        '<button class="btn btn-primary" type="submit">Save Query</button></form>';
    } else if (m.type === 'add_book') {
      body = '<div class="modal-header"><h3 class="modal-title">Create New Novel</h3><button class="btn btn-sm" data-action="close-modal">×</button></div><form data-form="add_book">' +
        '<div class="form-row"><label class="form-label">Book Title</label><input class="input" name="title" required /></div>' +
        '<div class="grid-2"><div class="form-row"><label class="form-label">Genre</label><input class="input" name="genre" value="Fiction" /></div><div class="form-row"><label class="form-label">Word Target</label><input class="input" type="number" name="target" value="80000" /></div></div>' +
        '<button class="btn btn-primary" type="submit">Create Novel</button></form>';
    } else if (m.type === 'import_draft') {
      body = '<div class="modal-header"><h3 class="modal-title">Import Draft into Chapters</h3><button class="btn btn-sm" data-action="close-modal">×</button></div><form data-form="import_draft">' +
        '<p style="font-size:12.5px;color:var(--ink-muted);margin-bottom:10px;">Paste your existing draft below. Separate chapters with <code>### Chapter Title</code>.</p>' +
        '<div class="form-row"><textarea class="textarea" name="text" rows="7" required placeholder="### Chapter 1: Awakening\nYour text here..."></textarea></div>' +
        '<button class="btn btn-primary" type="submit">Import Chapters</button></form>';
    } else if (m.type === 'paste_sync') {
      body = '<div class="modal-header"><h3 class="modal-title">Restore from Sync Code</h3><button class="btn btn-sm" data-action="close-modal">×</button></div><form data-form="paste_sync">' +
        '<p style="font-size:12.5px;color:var(--ink-muted);margin-bottom:10px;">Paste the <code>SL1:...</code> Sync Code copied from your other device.</p>' +
        '<div class="form-row"><textarea class="textarea" name="code" rows="4" required placeholder="SL1:..."></textarea></div>' +
        '<button class="btn btn-primary" type="submit">Restore Library</button></form>';
    }
    return '<div class="modal-backdrop" data-action="backdrop-close"><div class="modal-box">' + body + '</div></div>';
  }

  /* ---- MAIN RENDER ---- */
  function render() {
    applyTheme();
    var book = getBook();
    var mainHtml = '';
    if (ui.tab === 'desk') mainHtml = renderDesk(book);
    else if (ui.tab === 'manuscript') mainHtml = renderManuscript(book);
    else if (ui.tab === 'plot') mainHtml = renderPlotBoard(book);
    else if (ui.tab === 'structure') mainHtml = renderStructure(book);
    else if (ui.tab === 'characters') mainHtml = renderCharacters(book);
    else if (ui.tab === 'world') mainHtml = renderWorld(book);
    else if (ui.tab === 'timeline') mainHtml = renderTimeline(book);
    else if (ui.tab === 'research') mainHtml = renderResearch(book);
    else if (ui.tab === 'ideas') mainHtml = renderIdeas(book);
    else if (ui.tab === 'goals') mainHtml = renderGoals(book);
    else if (ui.tab === 'revision') mainHtml = renderRevision(book);
    else if (ui.tab === 'publishing') mainHtml = renderPublishing(book);
    else if (ui.tab === 'projects') mainHtml = renderProjects();
    else if (ui.tab === 'export') mainHtml = renderExport(book);
    else if (ui.tab === 'settings') mainHtml = renderSettings();

    var demoBar = IS_DEMO ? '<div class="demo-banner"><span>FREE DEMO · Explore all 14 sections &amp; add up to ' + Math.max(0, DEMO_MAX - (state.demoAddedCount || 0)) + ' of ' + DEMO_MAX + ' items</span><a class="demo-banner-cta" href="' + ETSY_URL + '" target="_blank" rel="noopener">Get the full offline app on Etsy →</a></div>' : '';

    var sidebarHtml = '<aside class="sidebar ' + (ui.mobileSidebarOpen ? 'open' : '') + '">' +
      '<div class="brand"><div class="brand-mark">S</div><div><div class="brand-title">Storyloom</div><div class="brand-sub">Novel Planner</div></div></div>' +
      NAV_GROUPS.map(function(g) {
        return '<div class="nav-group-label">' + g.label + '</div>' + g.items.map(function(it) {
          var b = getBadgeCount(it.id, book);
          return '<button class="nav-btn ' + (ui.tab===it.id?'active':'') + '" data-action="goto" data-tab="' + it.id + '"><span class="nav-icon">' + it.icon + '</span><span>' + it.label + '</span>' + (b !== '' ? '<span class="nav-badge">' + b + '</span>' : '') + '</button>';
        }).join('');
      }).join('') +
      '<div style="margin-top:auto;padding:12px 8px 0;font-size:11px;color:var(--ink-soft);">100% Offline · No AI · Private</div>' +
    '</aside>';

    var topbarHtml = '<header class="topbar">' +
      '<div class="topbar-left">' +
        '<button class="mobile-menu-btn" data-action="toggle-menu">☰</button>' +
        '<div class="book-switcher"><div class="book-spine" style="background:' + (book.coverColor || 'var(--primary)') + ';"></div><div><select data-action="select-book">' +
          state.books.map(function(b){ return '<option value="' + esc(b.id) + '" ' + (b.id===book.id?'selected':'') + '>' + esc(b.title) + '</option>'; }).join('') +
        '</select><div class="book-meta-mini">' + totalBookWords(book).toLocaleString() + ' / ' + book.targetWords.toLocaleString() + ' words</div></div></div>' +
      '</div>' +
      '<div class="topbar-right">' +
        '<span class="pill-stat streak hide-sm">🔥 ' + book.streakDays + '-day streak</span>' +
        '<span class="pill-stat words hide-sm">' + (book.todayWords || 0) + ' / ' + book.dailyGoal + ' today</span>' +
        '<button class="btn btn-sm" data-action="goto" data-tab="goals">⏱ Sprint</button>' +
        '<button class="btn btn-sm btn-primary" data-action="open-modal" data-modal="add_chapter">+ Add</button>' +
      '</div>' +
    '</header>';

    var mobileNav = '<nav class="mobile-nav">' +
      [{id:'desk',icon:'✦',l:'Desk'},{id:'manuscript',icon:'✒',l:'Write'},{id:'plot',icon:'▦',l:'Plot'},{id:'characters',icon:'◉',l:'Cast'},{id:'settings',icon:'⚙',l:'More'}].map(function(it){
        return '<button class="mobile-nav-btn ' + (ui.tab===it.id?'active':'') + '" data-action="goto" data-tab="' + it.id + '"><span style="font-size:17px;">' + it.icon + '</span><span>' + it.l + '</span></button>';
      }).join('') +
    '</nav>';

    document.getElementById('root').innerHTML = demoBar +
      '<div class="app-shell ' + (IS_DEMO ? 'has-demo' : '') + '">' + sidebarHtml + '<div class="main-wrap">' + topbarHtml + '<main class="page-body">' + mainHtml + '</main></div></div>' +
      mobileNav + renderModal(book) + (ui.toast ? '<div class="toast">' + esc(ui.toast) + '</div>' : '');
  }

  /* ---- EVENT DELEGATION ---- */
  document.addEventListener('click', function(e) {
    var el = e.target.closest('[data-action]');
    if (!el) return;
    var act = el.getAttribute('data-action');
    var book = getBook();
    if (act === 'goto') {
      ui.tab = el.getAttribute('data-tab');
      ui.mobileSidebarOpen = false;
      render();
    } else if (act === 'toggle-menu') {
      ui.mobileSidebarOpen = !ui.mobileSidebarOpen;
      render();
    } else if (act === 'open-modal') {
      var mod = el.getAttribute('data-modal');
      if ((mod === 'import_draft' || mod === 'paste_sync') && !requireFullApp('Import & Sync')) return;
      ui.modal = { type: mod };
      render();
    } else if (act === 'close-modal') {
      ui.modal = null; render();
    } else if (act === 'backdrop-close' && e.target === el) {
      ui.modal = null; render();
    } else if (act === 'open-chapter') {
      ui.activeChapterId = el.getAttribute('data-id');
      ui.tab = 'manuscript';
      render();
    } else if (act === 'select-chapter') {
      if (e.target.closest('button')) return;
      ui.activeChapterId = el.getAttribute('data-id');
      render();
    } else if (act === 'move-chapter') {
      e.stopPropagation();
      var cid = el.getAttribute('data-id'), dir = el.getAttribute('data-dir');
      var idx = book.chapters.findIndex(function(c){ return c.id === cid; });
      var swap = dir === 'up' ? idx - 1 : idx + 1;
      if (swap >= 0 && swap < book.chapters.length) {
        var tmp = book.chapters[idx]; book.chapters[idx] = book.chapters[swap]; book.chapters[swap] = tmp;
        saveState(); render();
      }
    } else if (act === 'delete-chapter') {
      var dcid = el.getAttribute('data-id');
      book.chapters = book.chapters.filter(function(c){ return c.id !== dcid; });
      ui.activeChapterId = book.chapters[0] ? book.chapters[0].id : null;
      saveState(); showToast('Chapter deleted');
    } else if (act === 'toggle-style') {
      ui.showStyleCheck = !ui.showStyleCheck; render();
    } else if (act === 'toggle-focus') {
      ui.focusMode = !ui.focusMode; render();
    } else if (act === 'set-plot-filter') {
      ui.plotFilter = el.getAttribute('data-val'); render();
    } else if (act === 'move-card-act') {
      var mcid = el.getAttribute('data-id'), newAct = el.getAttribute('data-act');
      var ch = book.chapters.find(function(c){ return c.id === mcid; });
      if (ch) { ch.act = newAct; saveState(); render(); }
    } else if (act === 'select-structure') {
      book.structureId = el.getAttribute('data-id'); saveState(); render();
    } else if (act === 'toggle-beat') {
      var bid = el.getAttribute('data-id');
      book.beatLinks = book.beatLinks || {};
      book.beatLinks[bid] = book.beatLinks[bid] || {};
      book.beatLinks[bid].done = !book.beatLinks[bid].done;
      saveState(); render();
    } else if (act === 'set-char-tab') {
      ui.charTab = el.getAttribute('data-val'); render();
    } else if (act === 'delete-char') {
      var chid = el.getAttribute('data-id');
      book.characters = book.characters.filter(function(c){ return c.id !== chid; });
      book.relationships = book.relationships.filter(function(r){ return r.from !== chid && r.to !== chid; });
      saveState(); showToast('Character removed');
    } else if (act === 'set-world-filter') {
      ui.worldFilter = el.getAttribute('data-val'); render();
    } else if (act === 'delete-world') {
      book.world = book.world.filter(function(w){ return w.id !== el.getAttribute('data-id'); });
      saveState(); render();
    } else if (act === 'set-tl-filter') {
      ui.timelineFilter = el.getAttribute('data-val'); render();
    } else if (act === 'delete-timeline') {
      book.timeline = book.timeline.filter(function(t){ return t.id !== el.getAttribute('data-id'); });
      saveState(); render();
    } else if (act === 'delete-research') {
      book.research = book.research.filter(function(r){ return r.id !== el.getAttribute('data-id'); });
      saveState(); render();
    } else if (act === 'set-idea-filter') {
      ui.ideaFilter = el.getAttribute('data-val'); render();
    } else if (act === 'delete-idea') {
      book.ideas = book.ideas.filter(function(i){ return i.id !== el.getAttribute('data-id'); });
      saveState(); render();
    } else if (act === 'promote-idea') {
      if (!checkDemoLimit()) return;
      var idea = book.ideas.find(function(i){ return i.id === el.getAttribute('data-id'); });
      if (idea) {
        book.chapters.push({ id: uid('ch'), number: book.chapters.length + 1, title: idea.title.slice(0, 50), status: 'Outlined', pov: book.characters[0] ? book.characters[0].name : 'Protagonist', subplot: 'main', act: 'Act II-A', summary: idea.notes || idea.title, content: '' });
        saveState(); showToast('Promoted to Plot Board!');
      }
    } else if (act === 'save-spark') {
      if (!checkDemoLimit()) return;
      var sp = window.STORYLOOM_PROMPTS[ui.promptIdx % window.STORYLOOM_PROMPTS.length];
      book.ideas.unshift({ id: uid('id'), tag: 'Scene', title: sp, notes: 'Saved from Today\'s Story Spark' });
      saveState(); showToast('Saved to Idea Jar!');
    } else if (act === 'next-spark') {
      ui.promptIdx = (ui.promptIdx + 1) % window.STORYLOOM_PROMPTS.length; render();
    } else if (act === 'sprint-set') {
      clearInterval(ui.sprintTimerId); ui.sprintRunning = false;
      ui.sprintMinutes = parseInt(el.getAttribute('data-min'), 10) || 25;
      ui.sprintSecondsLeft = ui.sprintMinutes * 60; render();
    } else if (act === 'sprint-toggle') {
      if (ui.sprintRunning) {
        clearInterval(ui.sprintTimerId); ui.sprintRunning = false; render();
      } else {
        ui.sprintRunning = true;
        ui.sprintTimerId = setInterval(function() {
          if (ui.sprintSecondsLeft > 0) {
            ui.sprintSecondsLeft--;
            var disp = document.getElementById('sprint-display');
            if (disp) disp.textContent = String(Math.floor(ui.sprintSecondsLeft/60)).padStart(2,'0') + ':' + String(ui.sprintSecondsLeft%60).padStart(2,'0');
          } else {
            clearInterval(ui.sprintTimerId); ui.sprintRunning = false; showToast('Sprint complete! Great writing session.');
          }
        }, 1000);
        render();
      }
    } else if (act === 'toggle-rev') {
      var rv = book.revisionPasses.find(function(r){ return r.id === el.getAttribute('data-id'); });
      if (rv) { rv.done = !rv.done; saveState(); render(); }
    } else if (act === 'toggle-beta') {
      var bn = book.betaNotes.find(function(b){ return b.id === el.getAttribute('data-id'); });
      if (bn) { bn.resolved = !bn.resolved; saveState(); render(); }
    } else if (act === 'switch-book') {
      state.activeBookId = el.getAttribute('data-id'); ui.activeChapterId = null; saveState(); render();
    } else if (act === 'dup-book') {
      if (!checkDemoLimit()) return;
      var orig = state.books.find(function(b){ return b.id === el.getAttribute('data-id'); });
      if (orig) {
        var copy = JSON.parse(JSON.stringify(orig));
        copy.id = uid('book'); copy.title = orig.title + ' (Copy)';
        state.books.push(copy); saveState(); showToast('Novel duplicated');
      }
    } else if (act === 'del-book') {
      if (state.books.length <= 1) return;
      var dbid = el.getAttribute('data-id');
      state.books = state.books.filter(function(b){ return b.id !== dbid; });
      if (state.activeBookId === dbid) state.activeBookId = state.books[0].id;
      saveState(); showToast('Novel removed');
    } else if (act === 'export') {
      exportManuscript(el.getAttribute('data-fmt'));
    } else if (act === 'trigger-restore') {
      if (!requireFullApp('Backup Restore')) return;
      var inp = document.getElementById('restore-file-input'); if (inp) inp.click();
    } else if (act === 'gen-sync-code') {
      if (!requireFullApp('Device Transfer Sync Code')) return;
      var code = encodeSyncCode();
      var box = document.getElementById('sync-code-preview');
      if (box) box.value = code;
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).catch(function(){});
      showToast('Sync Code generated & copied!');
    } else if (act === 'set-theme') {
      state.theme = el.getAttribute('data-val'); saveState(); render();
    } else if (act === 'reset-sample') {
      state = window.STORYLOOM_DEFAULT_STATE(); saveState(); showToast('Sample novel reloaded');
    } else if (act === 'start-blank') {
      state = window.STORYLOOM_DEFAULT_STATE();
      state.books = [{ id: uid('book'), title: 'Untitled Novel', subtitle: '', genre: 'Fiction', coverColor: '#C85A32', status: 'Drafting', targetWords: 80000, dailyGoal: 1000, todayWords: 0, streakDays: 0, bestStreak: 0, deadline: '2027-12-31', structureId: 'three_act', beatLinks: {}, quickNote: '', chapters: [{ id: uid('ch'), number: 1, title: 'Chapter 1', status: 'Draft', pov: 'Protagonist', subplot: 'main', act: 'Act I', summary: '', content: '' }], characters: [], relationships: [], world: [], timeline: [], research: [], ideas: [], heatmap: state.books[0].heatmap.map(function(h){ return { date:h.date, dayLabel:h.dayLabel, words:0 }; }), revisionPasses: [], betaNotes: [], queries: [], pitch: { elevator:'', blurb:'', synopsis:'' } }];
      state.activeBookId = state.books[0].id; ui.activeChapterId = state.books[0].chapters[0].id;
      saveState(); showToast('Started fresh blank novel');
    }
  });

  document.addEventListener('input', function(e) {
    var el = e.target;
    var act = el.getAttribute('data-action');
    if (!act) return;
    var book = getBook();
    if (act === 'quick-note') {
      book.quickNote = el.value; saveState();
    } else if (act === 'edit-ch-title') {
      var ch = book.chapters.find(function(c){ return c.id === el.getAttribute('data-id'); });
      if (ch) { ch.title = el.value; saveState(); }
    } else if (act === 'edit-ch-content') {
      var ch2 = book.chapters.find(function(c){ return c.id === el.getAttribute('data-id'); });
      if (ch2) {
        var oldW = countWords(ch2.content);
        ch2.content = el.value;
        var newW = countWords(ch2.content);
        if (newW > oldW) book.todayWords = (book.todayWords || 0) + (newW - oldW);
        saveState();
        var badge = document.getElementById('live-wc');
        if (badge) badge.textContent = newW.toLocaleString() + ' words · ~' + Math.max(1, Math.round(newW/230)) + ' min read';
      }
    } else if (act === 'search-world') {
      ui.worldSearch = el.value; render();
    } else if (act === 'search-research') {
      ui.researchSearch = el.value; render();
    } else if (act === 'edit-pitch') {
      book.pitch = book.pitch || {}; book.pitch[el.getAttribute('data-field')] = el.value; saveState();
    } else if (act === 'set-author') {
      state.authorName = el.value; saveState();
    } else if (act === 'set-size') {
      state.writingSize = parseInt(el.value, 10) || 17; saveState(); applyTheme();
    }
  });

  document.addEventListener('change', function(e) {
    var el = e.target;
    if (el.id === 'restore-file-input' && el.files && el.files[0]) {
      var reader = new FileReader();
      reader.onload = function() {
        try {
          var parsed = JSON.parse(reader.result);
          if (parsed && Array.isArray(parsed.books)) { state = parsed; saveState(); showToast('Backup restored!'); }
        } catch (err) { showToast('Invalid JSON backup file'); }
      };
      reader.readAsText(el.files[0]);
      return;
    }
    var act = el.getAttribute('data-action');
    if (!act) return;
    var book = getBook();
    if (act === 'select-book') {
      state.activeBookId = el.value; ui.activeChapterId = null; saveState(); render();
    } else if (act === 'edit-ch-status') {
      var ch = book.chapters.find(function(c){ return c.id === el.getAttribute('data-id'); });
      if (ch) { ch.status = el.value; saveState(); render(); }
    } else if (act === 'edit-ch-act') {
      var ch2 = book.chapters.find(function(c){ return c.id === el.getAttribute('data-id'); });
      if (ch2) { ch2.act = el.value; saveState(); render(); }
    } else if (act === 'link-beat-ch') {
      var bid = el.getAttribute('data-id');
      book.beatLinks = book.beatLinks || {};
      book.beatLinks[bid] = book.beatLinks[bid] || {};
      book.beatLinks[bid].chapterId = el.value;
      saveState();
    } else if (act === 'set-font') {
      state.writingFont = el.value; saveState(); applyTheme();
    }
  });

  document.addEventListener('submit', function(e) {
    var form = e.target.closest('form[data-form]');
    if (!form) return;
    e.preventDefault();
    var kind = form.getAttribute('data-form');
    var fd = new FormData(form);
    var book = getBook();
    if (kind !== 'paste_sync' && kind !== 'log_words' && !checkDemoLimit()) return;
    if (kind === 'add_chapter') {
      var nch = { id: uid('ch'), number: book.chapters.length + 1, title: fd.get('title'), act: fd.get('act'), subplot: fd.get('subplot'), pov: fd.get('pov') || 'Protagonist', status: 'Outlined', summary: fd.get('summary') || '', content: '' };
      book.chapters.push(nch); ui.activeChapterId = nch.id;
      showToast('Chapter added');
    } else if (kind === 'add_char') {
      var palette = ['#C85A32','#3E6B52','#7A2E4D','#C68B2C','#A84A5C'];
      book.characters.push({ id: uid('c'), name: fd.get('name'), role: fd.get('role'), age: '', avatarColor: palette[book.characters.length % palette.length], want: fd.get('want') || '', need: fd.get('need') || '', conflict: '', arc: fd.get('arc') || '', traits: '', voice: '', backstory: '' });
      showToast('Character added');
    } else if (kind === 'add_rel') {
      if (fd.get('from') !== fd.get('to')) book.relationships.push({ id: uid('r'), from: fd.get('from'), to: fd.get('to'), label: fd.get('label'), type: fd.get('type') });
      showToast('Relationship mapped');
    } else if (kind === 'add_world') {
      book.world.push({ id: uid('w'), name: fd.get('name'), category: fd.get('category'), summary: fd.get('summary'), details: fd.get('details') || '' });
      showToast('Story Bible entry saved');
    } else if (kind === 'add_timeline') {
      book.timeline.push({ id: uid('t'), era: fd.get('era'), storyline: fd.get('storyline'), title: fd.get('title'), chapter: 'Unlinked', notes: fd.get('notes') || '' });
      showToast('Timeline event added');
    } else if (kind === 'add_research') {
      book.research.push({ id: uid('rs'), title: fd.get('title'), category: fd.get('category'), source: fd.get('source') || 'Personal Notes', tags: '', notes: fd.get('notes') });
      showToast('Research note saved');
    } else if (kind === 'add_idea') {
      book.ideas.unshift({ id: uid('id'), tag: fd.get('tag'), title: fd.get('title'), notes: fd.get('notes') || '' });
      showToast('Idea captured');
    } else if (kind === 'log_words') {
      var addW = parseInt(fd.get('words'), 10) || 0;
      book.todayWords = (book.todayWords || 0) + addW;
      if (book.heatmap && book.heatmap.length) book.heatmap[book.heatmap.length - 1].words += addW;
      showToast('Logged +' + addW + ' words!');
    } else if (kind === 'add_rev') {
      book.revisionPasses.push({ id: uid('rp'), pass: fd.get('pass'), task: fd.get('task'), done: false });
      showToast('Revision task added');
    } else if (kind === 'add_beta') {
      book.betaNotes.unshift({ id: uid('bn'), reader: fd.get('reader'), chapter: fd.get('chapter'), note: fd.get('note'), resolved: false });
      showToast('Beta note added');
    } else if (kind === 'add_query') {
      book.queries.unshift({ id: uid('q'), agent: fd.get('agent'), agency: fd.get('agency'), status: fd.get('status'), date: fd.get('date'), notes: fd.get('notes') || '' });
      showToast('Query logged');
    } else if (kind === 'add_book') {
      var nb = { id: uid('book'), title: fd.get('title'), subtitle: '', genre: fd.get('genre') || 'Fiction', coverColor: '#3E6B52', status: 'Drafting', targetWords: parseInt(fd.get('target'),10) || 80000, dailyGoal: 1000, todayWords: 0, streakDays: 0, bestStreak: 0, deadline: '2027-12-31', structureId: 'three_act', beatLinks: {}, quickNote: '', chapters: [{ id: uid('ch'), number: 1, title: 'Chapter 1', status: 'Draft', pov: 'Protagonist', subplot: 'main', act: 'Act I', summary: '', content: '' }], characters: [], relationships: [], world: [], timeline: [], research: [], ideas: [], heatmap: book.heatmap.map(function(h){ return { date:h.date, dayLabel:h.dayLabel, words:0 }; }), revisionPasses: [], betaNotes: [], queries: [], pitch: { elevator:'', blurb:'', synopsis:'' } };
      state.books.push(nb); state.activeBookId = nb.id; ui.activeChapterId = nb.chapters[0].id;
      showToast('New novel created!');
    } else if (kind === 'import_draft') {
      var raw = String(fd.get('text') || '');
      var parts = raw.split(/^###\s+/m).filter(function(p){ return p.trim(); });
      parts.forEach(function(part) {
        var lines = part.split('\n');
        var t = (lines.shift() || 'Imported Chapter').trim();
        book.chapters.push({ id: uid('ch'), number: book.chapters.length + 1, title: t, status: 'Draft', pov: 'Protagonist', subplot: 'main', act: 'Act I', summary: 'Imported draft', content: lines.join('\n').trim() });
      });
      showToast('Imported ' + parts.length + ' chapter(s)');
    } else if (kind === 'paste_sync') {
      try {
        state = decodeSyncCode(fd.get('code'));
        saveState(); ui.modal = null; showToast('Library synced from code!'); return;
      } catch (err) { showToast('Invalid Sync Code'); return; }
    }
    ui.modal = null; saveState(); render();
  });

  /* Drag & Drop on Plot Board */
  var draggedCardId = null;
  document.addEventListener('dragstart', function(e) {
    var card = e.target.closest('[data-drag-id]');
    if (card) draggedCardId = card.getAttribute('data-drag-id');
  });
  document.addEventListener('dragover', function(e) {
    if (e.target.closest('[data-drop-act]')) e.preventDefault();
  });
  document.addEventListener('drop', function(e) {
    var col = e.target.closest('[data-drop-act]');
    if (col && draggedCardId) {
      e.preventDefault();
      var book = getBook();
      var ch = book.chapters.find(function(c){ return c.id === draggedCardId; });
      if (ch) { ch.act = col.getAttribute('data-drop-act'); saveState(); render(); }
      draggedCardId = null;
    }
  });

  /* Register Service Worker for 100% Offline PWA */
  if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) {
    navigator.serviceWorker.register('./sw.js').catch(function(){});
  }

  render();
})();