/* ==========================================================================
   TASKFLOW — Daily Status Tracker Logic (Pure Vanilla JS)
   ========================================================================== */

(() => {
  'use strict';

  const STORAGE_KEY = 'taskflow_daily_status_v1';
  const HISTORY_KEY = 'taskflow_daily_history_v1';

  // Exact 12 call outcome categories matching the user's report template
  const CALL_STATUSES = [
    { key: 'notInterest',       label: 'Not Interest',             prefix: '➖Not Interest :' },
    { key: 'cannotContact',     label: 'Can not contact',          prefix: '➖Can not contact :' },
    { key: 'contactAgain',      label: 'Contact Again',            prefix: '➖Contact Again :' },
    { key: 'sendEmailAgain',    label: 'Send Email Again',         prefix: '➖Send Email Again :' },
    { key: 'sendLineAgain',     label: 'Send Line Again',          prefix: '➖Send Line Again :' },
    { key: 'nobodyReceived',    label: 'Nobody received',          prefix: '➖Nobody received :' },
    { key: 'sendEmail',         label: 'Send Email',               prefix: '➖Send Email :' },
    { key: 'sendEmailNotCall',  label: 'Send Email (Not Call)',    prefix: '➖Send Email (Not Call) :' },
    { key: 'sendLine',          label: 'Send Line',                prefix: '➖Send Line :' },
    { key: 'sendFacebook',      label: 'Send Facebook',            prefix: '➖Send Facebook :' },
    { key: 'willReplyEmail',    label: 'Will reply back to email', prefix: '➖Will reply back to email :' },
    { key: 'willReplyLine',     label: 'Will reply back to Line',  prefix: '➖Will reply back to Line :' },
    { key: 'willReplyPhone',    label: 'Will reply back to phone', prefix: '➖Will reply back to phone :' },
    { key: 'willContactBack',   label: 'Will Contact Back',        prefix: '➖Will Contact Back :' },
    { key: 'appointment',       label: 'Appointment',              prefix: '➖Appointment:' },
  ];

  function getTodayYYYYMMDD() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}${m}${d}`;
  }

  function createDefaultState() {
    const counts = { findContacts: 0 };
    for (const s of CALL_STATUSES) {
      counts[s.key] = 0;
    }
    return {
      date: getTodayYYYYMMDD(),
      project: 'Japan Selection',
      showZeros: false,
      autoCopyOnPlus: true,
      counts,
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultState();
      const parsed = JSON.parse(raw);
      const base = createDefaultState();
      return {
        date: typeof parsed.date === 'string' && parsed.date.trim() ? parsed.date : base.date,
        project: typeof parsed.project === 'string' ? parsed.project : base.project,
        showZeros: Boolean(parsed.showZeros),
        autoCopyOnPlus: parsed.autoCopyOnPlus === undefined ? true : Boolean(parsed.autoCopyOnPlus),
        counts: { ...base.counts, ...(parsed.counts || {}) },
      };
    } catch {
      return createDefaultState();
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }

  function loadHistory() {
    try {
      const raw = localStorage.getItem(HISTORY_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  function saveHistory(list) {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(list));
    } catch {
      // Ignore storage quota errors
    }
  }

  let state = loadState();
  let historyList = loadHistory();
  let undoStack = [];
  let currentFilter = 'all';

  // DOM References
  const taskDateInput = document.getElementById('taskDateInput');
  const taskProjectInput = document.getElementById('taskProjectInput');
  const liveTimestamp = document.getElementById('liveTimestamp');

  const findContactsInput = document.getElementById('findContactsInput');
  const callTotalDisplay = document.getElementById('callTotalDisplay');
  const grandTotalDisplay = document.getElementById('grandTotalDisplay');
  const activeCategoriesText = document.getElementById('activeCategoriesText');
  const ratioBreakdownText = document.getElementById('ratioBreakdownText');
  const ratioFindBar = document.getElementById('ratioFindBar');
  const ratioCallBar = document.getElementById('ratioCallBar');

  const outcomesGrid = document.getElementById('outcomesGrid');
  const loggedTabCount = document.getElementById('loggedTabCount');
  const filterTabs = document.querySelectorAll('.filter-tab');

  const showZerosToggle = document.getElementById('showZerosToggle');
  const autoCopyToggle = document.getElementById('autoCopyToggle');
  const livePreviewText = document.getElementById('livePreviewText');

  const seeScriptBtn = document.getElementById('seeScriptBtn');
  const undoBtn = document.getElementById('undoBtn');
  const resetBtn = document.getElementById('resetBtn');
  const endDayTopBtn = document.getElementById('endDayTopBtn');
  const endDayHeroBtn = document.getElementById('endDayHeroBtn');
  const endDayMainBtn = document.getElementById('endDayMainBtn');
  const quickCopyBtn = document.getElementById('quickCopyBtn');
  const historyBtn = document.getElementById('historyBtn');
  const historyHeroBtn = document.getElementById('historyHeroBtn');
  const historyCount = document.getElementById('historyCount');
  const historyHeroCount = document.getElementById('historyHeroCount');

  // End Day Modal
  const endModal = document.getElementById('endModal');
  const closeEndModalBtn = document.getElementById('closeEndModalBtn');
  const modalFindVal = document.getElementById('modalFindVal');
  const modalCallVal = document.getElementById('modalCallVal');
  const modalTotalVal = document.getElementById('modalTotalVal');
  const finalReportTextarea = document.getElementById('finalReportTextarea');
  const copyFinalBtn = document.getElementById('copyFinalBtn');
  const saveHistoryBtn = document.getElementById('saveHistoryBtn');
  const newDayBtn = document.getElementById('newDayBtn');

  // History Modal
  const historyModal = document.getElementById('historyModal');
  const closeHistoryModalBtn = document.getElementById('closeHistoryModalBtn');
  const closeHistoryFooterBtn = document.getElementById('closeHistoryFooterBtn');
  const clearHistoryBtn = document.getElementById('clearHistoryBtn');
  const historyListEl = document.getElementById('historyList');

  // Call Script Modal
  const scriptModal = document.getElementById('scriptModal');
  const closeScriptModalBtn = document.getElementById('closeScriptModalBtn');
  const closeScriptFooterBtn = document.getElementById('closeScriptFooterBtn');

  const toastEl = document.getElementById('toast');
  let toastTimer = null;

  // ==========================================================================
  // Calculations & Report Formatting
  // ==========================================================================

  function getCallTotal() {
    return CALL_STATUSES.reduce((sum, s) => sum + (Number(state.counts[s.key]) || 0), 0);
  }

  function getGrandTotal() {
    return (Number(state.counts.findContacts) || 0) + getCallTotal();
  }

  function formatValue(val) {
    const num = Number(val) || 0;
    if (num > 0) return ` ${num}`;
    return state.showZeros ? ' 0' : ' ';
  }

  function buildReportText() {
    const dateStr = (state.date || getTodayYYYYMMDD()).trim();
    const projectStr = (state.project || '').trim();
    const headerLine = projectStr ? `📝Task ${dateStr} ${projectStr}` : `📝Task ${dateStr}`;

    const findVal = Number(state.counts.findContacts) || 0;
    const callVal = getCallTotal();
    const totalVal = findVal + callVal;

    const lines = [
      headerLine,
      `🔎Find contacts :${formatValue(findVal)}`,
      `📲call  :${formatValue(callVal)}`,
      '',
      `✅ Total =${formatValue(totalVal)}`,
    ];

    const statusLines = [];
    for (const s of CALL_STATUSES) {
      const v = Number(state.counts[s.key]) || 0;
      if (v > 0 || state.showZeros) {
        statusLines.push(`${s.prefix}${formatValue(v)}`);
      }
    }

    if (statusLines.length > 0) {
      lines.push('');
      lines.push(...statusLines);
    }

    return lines.join('\n');
  }

  // ==========================================================================
  // Undo Support
  // ==========================================================================

  function pushUndoSnapshot() {
    undoStack.push(JSON.stringify(state.counts));
    if (undoStack.length > 50) undoStack.shift();
    undoBtn.disabled = undoStack.length === 0;
  }

  function undoLast() {
    if (undoStack.length === 0) return;
    const prev = undoStack.pop();
    state.counts = JSON.parse(prev);
    undoBtn.disabled = undoStack.length === 0;
    saveState();
    renderAll();
    showToast('UNDID LAST CHANGE');
  }

  // ==========================================================================
  // Rendering
  // ==========================================================================

  const prefersReducedMotion = () =>
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function triggerPop(el) {
    if (!el || prefersReducedMotion() || typeof el.animate !== 'function') return;
    el.animate(
      [
        { transform: 'scale(1)' },
        { transform: 'scale(1.09)' },
        { transform: 'scale(1)' },
      ],
      { duration: 180, easing: 'ease-out' }
    );
  }

  function renderOutcomesGrid() {
    const items = CALL_STATUSES.map((s, idx) => ({
      ...s,
      indexStr: String(idx + 1).padStart(2, '0'),
      value: Number(state.counts[s.key]) || 0,
    }));

    const filtered = currentFilter === 'active'
      ? items.filter((item) => item.value > 0)
      : items;

    if (filtered.length === 0) {
      outcomesGrid.innerHTML = `<div class="empty-filter-state">NO CALL OUTCOMES LOGGED YET — SWITCH TO "ALL (${CALL_STATUSES.length})" TO START COUNTING.</div>`;
      return;
    }

    outcomesGrid.innerHTML = filtered
      .map((item) => {
        const activeClass = item.value > 0 ? 'has-value' : '';
        return `
          <article class="outcome-card ${activeClass}" data-card="${item.key}">
            <div class="outcome-top">
              <div class="outcome-name">${item.label}</div>
              <span class="outcome-dot" aria-hidden="true"></span>
            </div>
            <div class="outcome-bottom">
              <input
                type="number"
                class="outcome-input mono"
                data-input-key="${item.key}"
                min="0"
                value="${item.value}"
                aria-label="${item.label} count"
              />
              <div class="outcome-controls">
                <button type="button" class="step-btn step-light" data-action="dec" data-key="${item.key}" aria-label="Decrease ${item.label}">&minus;</button>
                <button type="button" class="step-btn step-light step-plus" data-action="inc" data-key="${item.key}" aria-label="Increase ${item.label}">+</button>
              </div>
            </div>
          </article>
        `;
      })
      .join('');
  }

  function renderMetrics(changedKey = null) {
    const findVal = Number(state.counts.findContacts) || 0;
    const callVal = getCallTotal();
    const totalVal = findVal + callVal;

    if (document.activeElement !== findContactsInput) {
      findContactsInput.value = findVal;
    }
    callTotalDisplay.textContent = callVal;
    grandTotalDisplay.textContent = totalVal;

    const loggedCount = CALL_STATUSES.filter((s) => (Number(state.counts[s.key]) || 0) > 0).length;
    activeCategoriesText.textContent = `${loggedCount} / ${CALL_STATUSES.length} outcomes logged`;
    loggedTabCount.textContent = loggedCount;

    const findPct = totalVal > 0 ? Math.round((findVal / totalVal) * 100) : 0;
    const callPct = totalVal > 0 ? 100 - findPct : 0;
    ratioBreakdownText.textContent = `Find ${findPct}% · Call ${callPct}%`;
    ratioFindBar.style.width = `${findPct}%`;
    ratioCallBar.style.width = `${callPct}%`;

    livePreviewText.textContent = buildReportText();
    historyCount.textContent = historyList.length;
    if (historyHeroCount) historyHeroCount.textContent = historyList.length;

    if (changedKey === 'findContacts') {
      triggerPop(findContactsInput);
      triggerPop(grandTotalDisplay);
    } else if (changedKey) {
      triggerPop(callTotalDisplay);
      triggerPop(grandTotalDisplay);
    }
  }

  function renderAll(changedKey = null) {
    taskDateInput.value = state.date;
    taskProjectInput.value = state.project;
    showZerosToggle.checked = state.showZeros;
    if (autoCopyToggle) autoCopyToggle.checked = state.autoCopyOnPlus;
    renderMetrics(changedKey);
    renderOutcomesGrid();
  }

  // ==========================================================================
  // Mutations
  // ==========================================================================

  function updateCount(key, newValue, recordUndo = true) {
    const safeVal = Math.max(0, Math.floor(Number(newValue) || 0));
    const oldVal = Number(state.counts[key]) || 0;
    if (safeVal === oldVal) return;

    if (recordUndo) pushUndoSnapshot();
    state.counts[key] = safeVal;
    saveState();

    renderMetrics(key);

    // Update the specific card in place if visible (keeps focus/animation smooth)
    if (key !== 'findContacts') {
      const card = outcomesGrid.querySelector(`[data-card="${key}"]`);
      if (card) {
        card.classList.toggle('has-value', safeVal > 0);
        const inp = card.querySelector('.outcome-input');
        if (inp && document.activeElement !== inp) {
          inp.value = safeVal;
          triggerPop(inp);
        }
        if (currentFilter === 'active' && safeVal === 0) {
          renderOutcomesGrid();
        }
      } else {
        renderOutcomesGrid();
      }
    }
  }

  function adjustCount(key, delta) {
    const current = Number(state.counts[key]) || 0;
    updateCount(key, current + delta, true);
  }

  // ==========================================================================
  // Clipboard & Toast
  // ==========================================================================

  function fallbackCopySync(text) {
    const prevActive = document.activeElement;
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText =
      'position:fixed;top:0;left:0;width:2em;height:2em;padding:0;border:none;outline:none;box-shadow:none;background:transparent;opacity:0;pointer-events:none;';
    document.body.appendChild(ta);
    ta.focus({ preventScroll: true });
    ta.select();
    ta.setSelectionRange(0, text.length);
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    document.body.removeChild(ta);
    if (prevActive && typeof prevActive.focus === 'function' && document.contains(prevActive)) {
      prevActive.focus({ preventScroll: true });
    }
    return ok;
  }

  async function copyText(text) {
    if (!text) return false;

    // If Clipboard API is unavailable or tab isn't focused yet, run synchronous fallback immediately
    if (!navigator.clipboard || !window.isSecureContext || !document.hasFocus()) {
      return fallbackCopySync(text);
    }

    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return fallbackCopySync(text);
    }
  }

  function flashButtonCopied(btn, originalLabel) {
    if (!btn) return;
    const prev = originalLabel || btn.dataset.origLabel || btn.textContent;
    btn.dataset.origLabel = prev;
    btn.textContent = 'Copied ✓';
    clearTimeout(btn._copyTimer);
    btn._copyTimer = setTimeout(() => {
      btn.textContent = prev;
    }, 1500);
  }

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove('show');
    }, 2200);
  }

  // ==========================================================================
  // Modals (End Day & History) with Focus Trap & Focus Restoration
  // ==========================================================================

  let activeModal = null;
  let lastFocusedEl = null;

  function getFocusableElements(container) {
    return Array.from(
      container.querySelectorAll(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    ).filter((el) => el.offsetParent !== null);
  }

  function handleModalTabTrap(e) {
    if (e.key !== 'Tab' || !activeModal) return;
    const focusables = getFocusableElements(activeModal);
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  function openEndModal(autoCopy = false) {
    lastFocusedEl = document.activeElement;
    const report = buildReportText();
    modalFindVal.textContent = Number(state.counts.findContacts) || 0;
    modalCallVal.textContent = getCallTotal();
    modalTotalVal.textContent = getGrandTotal();
    finalReportTextarea.value = report;
    endModal.hidden = false;
    activeModal = endModal;
    finalReportTextarea.focus();
    finalReportTextarea.setSelectionRange(0, finalReportTextarea.value.length);
    finalReportTextarea.scrollTop = 0;

    if (autoCopy) {
      copyText(report).then((ok) => {
        showToast(ok ? 'Report copied to clipboard' : 'Copy blocked — press Ctrl+C');
      });
    }
  }

  function closeEndModal() {
    endModal.hidden = true;
    activeModal = null;
    if (lastFocusedEl && typeof lastFocusedEl.focus === 'function') {
      lastFocusedEl.focus();
    }
  }

  function parseCountsFromReport(reportText) {
    const counts = createDefaultState().counts;
    if (typeof reportText !== 'string') return counts;
    const lines = reportText.split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.trim();
      const findMatch = line.match(/Find contacts\s*:\s*(\d+)/i);
      if (findMatch) {
        counts.findContacts = Math.max(0, parseInt(findMatch[1], 10) || 0);
        continue;
      }
      for (const s of CALL_STATUSES) {
        if (line.startsWith(s.prefix) || line.toLowerCase().includes(s.label.toLowerCase() + ' :') || line.toLowerCase().includes(s.label.toLowerCase() + ':')) {
          const numMatch = line.match(/:\s*(\d+)\s*$/);
          if (numMatch) {
            counts[s.key] = Math.max(0, parseInt(numMatch[1], 10) || 0);
          }
          break;
        }
      }
    }
    return counts;
  }

  function saveCurrentToHistory() {
    const report = buildReportText();
    const entry = {
      id: Date.now(),
      savedAt: new Date().toLocaleString(),
      date: state.date,
      project: state.project,
      total: getGrandTotal(),
      counts: { ...state.counts },
      report,
    };
    historyList.unshift(entry);
    if (historyList.length > 60) historyList.pop();
    saveHistory(historyList);
    historyCount.textContent = historyList.length;
    if (historyHeroCount) historyHeroCount.textContent = historyList.length;
    showToast('Saved to daily log');
  }

  function loadHistoryEntryIntoEditor(entry) {
    if (!entry) return;
    if (getGrandTotal() > 0 && !confirm(`Load "${entry.date} ${entry.project || ''}" into the editor? Current counts will be replaced (you can Undo).`)) {
      return;
    }
    pushUndoSnapshot();
    const baseCounts = createDefaultState().counts;
    const restoredCounts = entry.counts
      ? { ...baseCounts, ...entry.counts }
      : parseCountsFromReport(entry.report);

    state.date = entry.date || getTodayYYYYMMDD();
    state.project = typeof entry.project === 'string' ? entry.project : state.project;
    state.counts = restoredCounts;
    saveState();
    closeHistoryModal();
    renderAll();
    showToast(`Loaded ${state.date} into editor`);
  }

  function renderHistoryModal() {
    if (historyList.length === 0) {
      historyListEl.innerHTML = `<div class="history-empty">NO SAVED REPORTS YET. CLICK "END DAY" → "SAVE TO LOG" TO ARCHIVE A DAY.</div>`;
      return;
    }

    historyListEl.innerHTML = historyList
      .map((entry) => `
        <div class="history-item" data-entry-id="${entry.id}">
          <div class="history-item-head mono">
            <span>${entry.date} ${entry.project || ''} &middot; TOTAL ${entry.total}</span>
            <div class="history-item-actions">
              <button type="button" class="btn-copy-inline btn-history-load" data-history-load="${entry.id}">Load / Edit</button>
              <button type="button" class="btn-copy-inline btn-history-copy" data-history-copy="${entry.id}">Copy</button>
              <button type="button" class="btn-copy-inline btn-history-del" data-history-del="${entry.id}">Delete</button>
            </div>
          </div>
          <pre>${escapeHtml(entry.report)}</pre>
        </div>
      `)
      .join('');
  }

  function escapeHtml(str) {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function openHistoryModal() {
    lastFocusedEl = document.activeElement;
    renderHistoryModal();
    historyModal.hidden = false;
    activeModal = historyModal;
    closeHistoryModalBtn.focus();
  }

  function closeHistoryModal() {
    historyModal.hidden = true;
    activeModal = null;
    if (lastFocusedEl && typeof lastFocusedEl.focus === 'function') {
      lastFocusedEl.focus();
    }
  }

  function openScriptModal() {
    lastFocusedEl = document.activeElement;
    scriptModal.hidden = false;
    activeModal = scriptModal;
    closeScriptModalBtn.focus();
  }

  function closeScriptModal() {
    scriptModal.hidden = true;
    activeModal = null;
    if (lastFocusedEl && typeof lastFocusedEl.focus === 'function') {
      lastFocusedEl.focus();
    }
  }

  // ==========================================================================
  // Event Listeners
  // ==========================================================================

  // Delegate + / - button clicks anywhere in the document
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action][data-key]');
    if (!btn) return;
    const action = btn.dataset.action;
    const key = btn.dataset.key;
    if (action === 'inc') {
      adjustCount(key, 1);
      if (state.autoCopyOnPlus && key !== 'findContacts') {
        const status = CALL_STATUSES.find((s) => s.key === key);
        if (status) {
          const dateStr = (state.date || getTodayYYYYMMDD()).trim();
          const snippet = `${dateStr} ${status.label}`;
          copyText(snippet).then((ok) => {
            showToast(ok ? `Copied: ${snippet}` : 'Copy blocked by browser — try again');
          });
        }
      }
    }
    else if (action === 'dec') adjustCount(key, -1);
    else if (action === 'add5') adjustCount(key, 5);
    else if (action === 'add10') adjustCount(key, 10);
  });

  // Direct numeric typing for Find Contacts
  findContactsInput.addEventListener('input', () => {
    updateCount('findContacts', findContactsInput.value, false);
  });
  findContactsInput.addEventListener('focus', () => {
    pushUndoSnapshot();
    findContactsInput.select();
  });

  // Direct numeric typing for Call Outcomes
  outcomesGrid.addEventListener('focusin', (e) => {
    if (e.target.matches('.outcome-input')) {
      pushUndoSnapshot();
      e.target.select();
    }
  });
  outcomesGrid.addEventListener('input', (e) => {
    if (!e.target.matches('.outcome-input')) return;
    const key = e.target.dataset.inputKey;
    updateCount(key, e.target.value, false);
  });

  // Task Date & Project Name
  taskDateInput.addEventListener('input', () => {
    state.date = taskDateInput.value;
    saveState();
    livePreviewText.textContent = buildReportText();
  });

  taskProjectInput.addEventListener('input', () => {
    state.project = taskProjectInput.value;
    saveState();
    livePreviewText.textContent = buildReportText();
  });

  // Show Zeros Toggle
  showZerosToggle.addEventListener('change', () => {
    state.showZeros = showZerosToggle.checked;
    saveState();
    livePreviewText.textContent = buildReportText();
  });

  // Auto-copy on + Toggle
  if (autoCopyToggle) {
    autoCopyToggle.addEventListener('change', () => {
      state.autoCopyOnPlus = autoCopyToggle.checked;
      saveState();
      showToast(state.autoCopyOnPlus ? 'Auto-copy on + enabled' : 'Auto-copy on + disabled');
    });
  }

  // Filter tabs
  filterTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      currentFilter = tab.dataset.filter;
      filterTabs.forEach((t) => {
        const isActive = t === tab;
        t.classList.toggle('active', isActive);
        t.setAttribute('aria-selected', String(isActive));
      });
      renderOutcomesGrid();
    });
  });

  // Undo & Reset
  undoBtn.addEventListener('click', undoLast);

  resetBtn.addEventListener('click', () => {
    if (getGrandTotal() === 0) {
      showToast('ALL COUNTS ARE ALREADY ZERO');
      return;
    }
    if (!confirm('Reset all counts to 0?')) return;
    pushUndoSnapshot();
    state.counts = createDefaultState().counts;
    saveState();
    renderAll();
    showToast('ALL COUNTS RESET');
  });

  // End Day triggers (all auto-copy report on open)
  endDayTopBtn.addEventListener('click', () => openEndModal(true));
  if (endDayHeroBtn) endDayHeroBtn.addEventListener('click', () => openEndModal(true));
  endDayMainBtn.addEventListener('click', () => openEndModal(true));

  quickCopyBtn.addEventListener('click', async () => {
    const ok = await copyText(buildReportText());
    if (ok) flashButtonCopied(quickCopyBtn, 'Copy');
    showToast(ok ? 'Copied to clipboard' : 'Copy failed — select manually');
  });

  copyFinalBtn.addEventListener('click', async () => {
    let ok = await copyText(finalReportTextarea.value);
    if (!ok) {
      finalReportTextarea.focus();
      finalReportTextarea.select();
      try { ok = document.execCommand('copy'); } catch { ok = false; }
    }
    if (ok) flashButtonCopied(copyFinalBtn, 'Copy to Clipboard');
    showToast(ok ? 'Copied to clipboard' : 'Copy failed — press Ctrl+C');
  });

  saveHistoryBtn.addEventListener('click', saveCurrentToHistory);

  newDayBtn.addEventListener('click', () => {
    if (!confirm('Save current report to log and reset all counts for a new day?')) return;
    if (getGrandTotal() > 0) saveCurrentToHistory();
    state = createDefaultState();
    state.project = taskProjectInput.value || 'Japan Selection';
    undoStack = [];
    undoBtn.disabled = true;
    saveState();
    closeEndModal();
    renderAll();
    showToast('NEW DAY STARTED');
  });

  closeEndModalBtn.addEventListener('click', closeEndModal);
  endModal.addEventListener('click', (e) => {
    if (e.target === endModal) closeEndModal();
  });

  // History modal events
  historyBtn.addEventListener('click', openHistoryModal);
  if (historyHeroBtn) historyHeroBtn.addEventListener('click', openHistoryModal);
  closeHistoryModalBtn.addEventListener('click', closeHistoryModal);
  closeHistoryFooterBtn.addEventListener('click', closeHistoryModal);
  historyModal.addEventListener('click', (e) => {
    if (e.target === historyModal) closeHistoryModal();
  });

  historyListEl.addEventListener('click', async (e) => {
    const loadBtn = e.target.closest('[data-history-load]');
    const copyBtn = e.target.closest('[data-history-copy]');
    const delBtn = e.target.closest('[data-history-del]');
    if (loadBtn) {
      const found = historyList.find((x) => String(x.id) === loadBtn.dataset.historyLoad);
      loadHistoryEntryIntoEditor(found);
    } else if (copyBtn) {
      const found = historyList.find((x) => String(x.id) === copyBtn.dataset.historyCopy);
      if (found) {
        const ok = await copyText(found.report);
        if (ok) flashButtonCopied(copyBtn, 'Copy');
        showToast(ok ? 'Archived report copied' : 'Copy failed');
      }
    } else if (delBtn) {
      historyList = historyList.filter((x) => String(x.id) !== delBtn.dataset.historyDel);
      saveHistory(historyList);
      historyCount.textContent = historyList.length;
      if (historyHeroCount) historyHeroCount.textContent = historyList.length;
      renderHistoryModal();
      showToast('Log entry removed');
    }
  });

  clearHistoryBtn.addEventListener('click', () => {
    if (historyList.length === 0) return;
    if (!confirm('Delete all saved daily logs?')) return;
    historyList = [];
    saveHistory(historyList);
    historyCount.textContent = 0;
    if (historyHeroCount) historyHeroCount.textContent = 0;
    renderHistoryModal();
    showToast('All logs cleared');
  });

  // Call Script modal events
  if (seeScriptBtn) seeScriptBtn.addEventListener('click', openScriptModal);
  if (closeScriptModalBtn) closeScriptModalBtn.addEventListener('click', closeScriptModal);
  if (closeScriptFooterBtn) closeScriptFooterBtn.addEventListener('click', closeScriptModal);
  if (scriptModal) {
    scriptModal.addEventListener('click', (e) => {
      if (e.target === scriptModal) closeScriptModal();
    });
  }

  // Keyboard shortcuts (Tab trap in modals, Ctrl+Z for Undo, Escape to close modals)
  document.addEventListener('keydown', (e) => {
    if (activeModal && e.key === 'Tab') {
      handleModalTabTrap(e);
      return;
    }
    if (e.key === 'Escape') {
      if (!endModal.hidden) closeEndModal();
      if (!historyModal.hidden) closeHistoryModal();
      if (scriptModal && !scriptModal.hidden) closeScriptModal();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) {
      e.preventDefault();
      undoLast();
    }
  });

  // Live clock
  function updateClock() {
    const now = new Date();
    liveTimestamp.textContent = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }
  updateClock();
  setInterval(updateClock, 1000);

  // Multi-tab sync & safety flush before tab close/hide
  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY) {
      state = loadState();
      renderAll();
    } else if (e.key === HISTORY_KEY) {
      historyList = loadHistory();
      historyCount.textContent = historyList.length;
      if (historyHeroCount) historyHeroCount.textContent = historyList.length;
      if (!historyModal.hidden) renderHistoryModal();
    }
  });

  window.addEventListener('pagehide', saveState);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') saveState();
  });

  // Initial Render
  renderAll();
})();
