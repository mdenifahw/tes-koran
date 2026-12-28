(function () {
  'use strict';

  const STORAGE_KEY = 'tes_koran_history_v2';
  const THEME_KEY = 'tes_koran_theme_v1';
  const STEP_PX = 62; // Vertical spacing between consecutive digits
  const INITIAL_DIGITS = 75;

  const config = {
    mode: 'kraepelin',       // 'kraepelin' (bottom->top) | 'pauli' (top->bottom)
    timingMode: 'minutes',   // 'minutes' (Option C: per tiap menit) | 'columns' (Options A + B)
    minutes: 3,              // Option C: total duration in minutes (recorded per 1 min)
    colDuration: 30,         // Option A: seconds per column
    colCount: 10,            // Option B: number of columns
    instantFeedback: true,
    showNumpad: true,
    soundEnabled: true,
  };

  let session = null;
  let timerHandle = null;
  let audioCtx = null;
  let lastResult = null;

  // Persistent DOM references for the active scrolling reel
  let trackNodes = {
    digits: [],
    slots: [],
  };

  const $ = (id) => document.getElementById(id);

  // Views
  const viewSetup = $('view-setup');
  const viewTest = $('view-test');
  const viewResults = $('view-results');

  // Topbar
  const svgSoundOn = $('svg-sound-on');
  const svgSoundOff = $('svg-sound-off');
  const labelSound = $('label-sound');
  const svgMoon = $('svg-moon');
  const svgSun = $('svg-sun');
  const labelTheme = $('label-theme');
  const historyCount = $('history-count');
  const historyModal = $('history-modal');
  const historyList = $('history-list');

  // Setup controls
  const tabMinutes = $('tab-minutes');
  const tabColumns = $('tab-columns');
  const panelMinutes = $('panel-minutes');
  const panelColumns = $('panel-columns');
  const inputCustomMinutes = $('input-custom-minutes');
  const inputCustomDuration = $('input-custom-duration');
  const inputCustomColumns = $('input-custom-columns');
  const timingSummaryDesc = $('timing-summary-desc');
  const timingSummaryTotal = $('timing-summary-total');
  const toggleFeedback = $('toggle-feedback');
  const toggleNumpad = $('toggle-numpad');

  // Test HUD & Sheet
  const hudMode = $('hud-mode');
  const hudSegment = $('hud-segment');
  const hudClock = $('hud-clock');
  const hudTotalLeft = $('hud-total-left');
  const hudProgress = $('hud-progress');
  const examStage = $('exam-stage');
  const sheetPanel = $('sheet-panel');
  const sheetViewport = $('sheet-viewport');
  const digitTrack = $('digit-track');
  const neighborLeft = $('neighbor-left');
  const neighborRight = $('neighbor-right');
  const sheetDirLabel = $('sheet-dir-label');
  const focusDirCue = $('focus-dir-cue');
  const hudSegAnswered = $('hud-seg-answered');
  const hudTotalAnswered = $('hud-total-answered');
  const hudAccWrap = $('hud-acc-wrap');
  const hudAcc = $('hud-acc');
  const stageToastHost = $('stage-toast-host');
  const pauseMask = $('pause-mask');
  const btnNextSeg = $('btn-next-seg');

  // ---------- Theme ----------
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch (_) {}
    const isDark = theme === 'dark';
    svgMoon.classList.toggle('hidden', isDark);
    svgSun.classList.toggle('hidden', !isDark);
    labelTheme.textContent = isDark ? 'Terang' : 'Gelap';
    if (lastResult && !viewResults.classList.contains('hidden')) {
      requestAnimationFrame(() => drawResultChart(lastResult));
    }
  }

  function initTheme() {
    let saved = null;
    try {
      saved = localStorage.getItem(THEME_KEY);
    } catch (_) {}
    if (!saved) {
      saved = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    applyTheme(saved);
  }

  // ---------- Subtle Web Audio Cues ----------
  function playCue(type) {
    if (!config.soundEnabled) return;
    try {
      if (!audioCtx) {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) return;
        audioCtx = new AudioContext();
      }
      if (audioCtx.state === 'suspended') audioCtx.resume();

      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain);
      gain.connect(audioCtx.destination);

      if (type === 'next') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(587.33, now);
        osc.frequency.exponentialRampToValueAtTime(783.99, now + 0.08);
        gain.gain.setValueAtTime(0.065, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.start(now);
        osc.stop(now + 0.17);
      } else if (type === 'finish') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(523.25, now);
        osc.frequency.setValueAtTime(659.25, now + 0.1);
        osc.frequency.setValueAtTime(783.99, now + 0.2);
        gain.gain.setValueAtTime(0.075, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
        osc.start(now);
        osc.stop(now + 0.42);
      } else if (type === 'tick') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(420, now);
        gain.gain.setValueAtTime(0.022, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
        osc.start(now);
        osc.stop(now + 0.06);
      }
    } catch (_) {}
  }

  // ---------- Helpers ----------
  function randDigit() {
    return Math.floor(Math.random() * 10);
  }

  function generateDigits(count, prevLast) {
    const arr = [];
    for (let i = 0; i < count; i++) {
      let d = randDigit();
      const prev = i === 0 ? prevLast : arr[i - 1];
      if (d === 0 && prev === 0) d = 1 + Math.floor(Math.random() * 9);
      arr.push(d);
    }
    return arr;
  }

  function clampInt(val, min, max, fallback) {
    const n = parseInt(val, 10);
    if (Number.isNaN(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }

  function formatMMSS(sec) {
    const s = Math.max(0, Math.ceil(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  function formatDurationID(totalSec) {
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    if (m === 0) return `${s} detik`;
    if (s === 0) return `${m} menit`;
    return `${m} menit ${s} detik`;
  }

  function getHistory() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (_) {
      return [];
    }
  }

  function saveHistory(entry) {
    try {
      const items = getHistory();
      items.unshift(entry);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(0, 25)));
      updateHistoryBadge();
    } catch (_) {}
  }

  function updateHistoryBadge() {
    const count = getHistory().length;
    if (count > 0) {
      historyCount.textContent = count;
      historyCount.classList.remove('hidden');
    } else {
      historyCount.classList.add('hidden');
    }
  }

  // ---------- Setup UI Sync ----------
  function renderSetup() {
    // Mode buttons
    document.querySelectorAll('.choice-item[data-mode]').forEach((btn) => {
      btn.classList.toggle('is-selected', btn.dataset.mode === config.mode);
    });

    // Timing tabs
    const isMinutes = config.timingMode === 'minutes';
    tabMinutes.classList.toggle('is-active', isMinutes);
    tabMinutes.setAttribute('aria-selected', String(isMinutes));
    tabColumns.classList.toggle('is-active', !isMinutes);
    tabColumns.setAttribute('aria-selected', String(!isMinutes));

    panelMinutes.classList.toggle('hidden', !isMinutes);
    panelColumns.classList.toggle('hidden', isMinutes);

    // Minutes presets
    document.querySelectorAll('#minutes-group .opt-btn').forEach((btn) => {
      btn.classList.toggle('is-active', Number(btn.dataset.minutes) === config.minutes);
    });
    if (document.activeElement !== inputCustomMinutes) {
      inputCustomMinutes.value = config.minutes;
    }

    // Duration presets
    document.querySelectorAll('#duration-group .opt-btn').forEach((btn) => {
      btn.classList.toggle('is-active', Number(btn.dataset.duration) === config.colDuration);
    });
    if (document.activeElement !== inputCustomDuration) {
      inputCustomDuration.value = config.colDuration;
    }

    // Columns presets
    document.querySelectorAll('#columns-group .opt-btn').forEach((btn) => {
      btn.classList.toggle('is-active', Number(btn.dataset.columns) === config.colCount);
    });
    if (document.activeElement !== inputCustomColumns) {
      inputCustomColumns.value = config.colCount;
    }

    // Summary line
    if (isMinutes) {
      const modeNote =
        config.mode === 'pauli'
          ? 'Garis batas ditandai setiap 1 menit tanpa memutus aliran soal.'
          : 'Setiap 1 menit berpindah ke kolom baru untuk mencatat kecepatan per menit.';
      timingSummaryDesc.textContent = modeNote;
      timingSummaryTotal.textContent = `Total: ${config.minutes} menit`;
    } else {
      const totalSec = config.colDuration * config.colCount;
      timingSummaryDesc.textContent = `${config.colCount} kolom × ${config.colDuration} detik per kolom.`;
      timingSummaryTotal.textContent = `Total: ${formatDurationID(totalSec)}`;
    }

    toggleFeedback.checked = config.instantFeedback;
    toggleNumpad.checked = config.showNumpad;

    svgSoundOn.classList.toggle('hidden', !config.soundEnabled);
    svgSoundOff.classList.toggle('hidden', config.soundEnabled);
    labelSound.textContent = config.soundEnabled ? 'Suara' : 'Hening';
  }

  function showView(name) {
    viewSetup.classList.toggle('hidden', name !== 'setup');
    viewTest.classList.toggle('hidden', name !== 'test');
    viewResults.classList.toggle('hidden', name !== 'results');
  }

  // ---------- Smooth Scrolling Digit Reel Engine ----------
  // Coordinate system:
  //   Pauli (top -> bottom):  digit i at top = +i * STEP_PX; slot p at +(p + 0.5) * STEP_PX
  //   Kraepelin (bottom -> top): digit i at top = -i * STEP_PX; slot p at -(p + 0.5) * STEP_PX
  // This guarantees index 0 is anchored at 0px so appending new digits never causes layout shifts!

  function isKraepelin() {
    return session && session.mode === 'kraepelin';
  }

  function isPauliContinuous() {
    return session && session.mode === 'pauli' && session.timingMode === 'minutes';
  }

  function getActiveColumn() {
    if (!session) return null;
    return isPauliContinuous() ? session.continuousCol : session.columns[session.segIndex];
  }

  function createDigitNode(index, value) {
    const el = document.createElement('div');
    el.className = 't-digit mono';
    el.textContent = String(value);
    const dir = isKraepelin() ? -1 : 1;
    el.style.top = `${dir * index * STEP_PX}px`;
    return el;
  }

  function createSlotNode(pairIndex) {
    const el = document.createElement('div');
    el.className = 't-slot';
    const dir = isKraepelin() ? -1 : 1;
    el.style.top = `${dir * (pairIndex + 0.5) * STEP_PX}px`;

    const plus = document.createElement('span');
    plus.className = 't-slot-plus mono';
    plus.textContent = '+';

    const box = document.createElement('div');
    box.className = 't-box mono';

    const corr = document.createElement('span');
    corr.className = 't-correction mono';

    el.appendChild(plus);
    el.appendChild(box);
    el.appendChild(corr);
    return el;
  }

  function buildTrackForActiveColumn(animateSlide) {
    const col = getActiveColumn();
    if (!col) return;

    digitTrack.innerHTML = '';
    trackNodes = { digits: [], slots: [] };

    const frag = document.createDocumentFragment();
    for (let i = 0; i < col.digits.length; i++) {
      const dNode = createDigitNode(i, col.digits[i]);
      trackNodes.digits.push(dNode);
      frag.appendChild(dNode);
      if (i < col.digits.length - 1) {
        const sNode = createSlotNode(i);
        trackNodes.slots.push(sNode);
        frag.appendChild(sNode);
      }
    }
    digitTrack.appendChild(frag);

    // Sync initial state without animation so the track starts cleanly centered
    digitTrack.classList.add('no-anim');
    syncTrackState(false);
    // Force reflow then re-enable smooth GPU scroll transitions
    void digitTrack.offsetHeight;
    digitTrack.classList.remove('no-anim');

    if (animateSlide) {
      sheetPanel.classList.remove('col-slide');
      void sheetPanel.offsetWidth;
      sheetPanel.classList.add('col-slide');
    }

    renderNeighborPreviews();
  }

  function ensureEnoughDigits() {
    const col = getActiveColumn();
    if (!col) return;
    const idx = col.answers.length;
    if (idx < col.digits.length - 15) return;

    const startLen = col.digits.length;
    const added = generateDigits(30, col.digits[startLen - 1]);
    col.digits.push(...added);

    const frag = document.createDocumentFragment();
    // Create the slot connecting old last digit to first newly appended digit
    const bridgeSlot = createSlotNode(startLen - 1);
    trackNodes.slots.push(bridgeSlot);
    frag.appendChild(bridgeSlot);

    for (let i = startLen; i < col.digits.length; i++) {
      const dNode = createDigitNode(i, col.digits[i]);
      trackNodes.digits.push(dNode);
      frag.appendChild(dNode);
      if (i < col.digits.length - 1) {
        const sNode = createSlotNode(i);
        trackNodes.slots.push(sNode);
        frag.appendChild(sNode);
      }
    }
    digitTrack.appendChild(frag);
  }

  function insertPauliMinuteMarker(completedMinuteNumber) {
    const col = getActiveColumn();
    if (!col) return;
    const idx = col.answers.length;
    const line = document.createElement('div');
    line.className = 't-minute-line';
    // Sit neatly right above the upcoming active pair
    line.style.top = `${idx * STEP_PX}px`;

    const label = document.createElement('span');
    label.className = 't-minute-label mono';
    label.textContent = `Menit ${completedMinuteNumber}`;
    line.appendChild(label);
    digitTrack.appendChild(line);
  }

  function updateSlotVisual(pairIndex, isCurrent, answerObj, shakeIfWrong) {
    const slotEl = trackNodes.slots[pairIndex];
    if (!slotEl) return;

    const box = slotEl.children[1];
    const corr = slotEl.children[2];

    slotEl.classList.remove('is-current', 'is-answered', 'is-correct', 'is-wrong');
    box.classList.remove('shake-once');
    corr.textContent = '';

    if (isCurrent) {
      slotEl.classList.add('is-current');
      box.innerHTML = '<span class="t-cursor"></span>';
    } else if (answerObj) {
      slotEl.classList.add('is-answered');
      box.textContent = String(answerObj.input);
      if (session.instantFeedback) {
        if (answerObj.correct) {
          slotEl.classList.add('is-correct');
        } else {
          slotEl.classList.add('is-wrong');
          corr.textContent = `(${answerObj.expected})`;
          if (shakeIfWrong) {
            void box.offsetWidth;
            box.classList.add('shake-once');
          }
        }
      }
    } else {
      box.textContent = '';
    }
  }

  function syncTrackState(shakePreviousWrong) {
    const col = getActiveColumn();
    if (!col) return;

    const idx = col.answers.length;
    const totalDigits = trackNodes.digits.length;

    // Update nearby window of digits & slots (fast O(1) per keystroke)
    const minI = Math.max(0, idx - 6);
    const maxI = Math.min(totalDigits - 1, idx + 6);

    for (let i = minI; i <= maxI; i++) {
      const dEl = trackNodes.digits[i];
      if (!dEl) continue;
      dEl.classList.toggle('is-active', i === idx || i === idx + 1);
      dEl.classList.toggle('is-past', i < idx);
    }

    const minS = Math.max(0, idx - 6);
    const maxS = Math.min(trackNodes.slots.length - 1, idx + 4);
    for (let p = minS; p <= maxS; p++) {
      const isCurrent = p === idx;
      const ans = p < idx ? col.answers[p] : null;
      const shouldShake = Boolean(shakePreviousWrong && p === idx - 1);
      updateSlotVisual(p, isCurrent, ans, shouldShake);
    }

    // Center the active pair (idx, idx+1) right inside the stationary reading ruler
    const viewportH = sheetViewport.clientHeight || 360;
    const centerY = viewportH / 2;
    const dir = isKraepelin() ? -1 : 1;
    const activePairCenter = dir * (idx + 0.5) * STEP_PX;
    const targetY = centerY - activePairCenter;

    digitTrack.style.transform = `translate3d(0, ${targetY}px, 0)`;
  }

  function renderNeighborPreviews() {
    if (isPauliContinuous()) {
      neighborLeft.innerHTML = '';
      neighborRight.innerHTML = '';
      return;
    }

    const renderCol = (el, colObj) => {
      if (!colObj) {
        el.innerHTML = '';
        return;
      }
      const slice = colObj.digits.slice(0, 7);
      const list = isKraepelin() ? [...slice].reverse() : slice;
      el.innerHTML = list.map((d) => `<span>${d}</span>`).join('');
    };

    renderCol(neighborLeft, session.columns[session.segIndex - 1] || null);
    renderCol(neighborRight, session.columns[session.segIndex + 1] || null);
  }

  // ---------- Test Session Engine ----------
  function startTest() {
    const isMinutes = config.timingMode === 'minutes';
    const segDuration = isMinutes ? 60 : config.colDuration;
    const totalSegs = isMinutes ? config.minutes : config.colCount;

    const columns = [];
    for (let i = 0; i < totalSegs; i++) {
      columns.push({
        digits: generateDigits(INITIAL_DIGITS),
        answers: [],
      });
    }

    session = {
      mode: config.mode,
      timingMode: config.timingMode,
      segDuration,
      totalSegs,
      instantFeedback: config.instantFeedback,
      columns,
      continuousCol: {
        digits: generateDigits(INITIAL_DIGITS * 2),
        answers: [],
      },
      // Segment stats for Pauli continuous mode (each minute maps to segment index)
      segIndex: 0,
      remainingMs: segDuration * 1000,
      lastTick: performance.now(),
      paused: false,
      finished: false,
      startedAt: Date.now(),
      lastTickWarn: -1,
    };

    // UI setup
    hudMode.textContent = session.mode === 'kraepelin' ? 'Kraepelin' : 'Pauli';
    sheetDirLabel.textContent =
      session.mode === 'kraepelin' ? 'Arah: bawah ke atas' : 'Arah: atas ke bawah';
    focusDirCue.textContent = session.mode === 'kraepelin' ? '↑ ke atas' : '↓ ke bawah';
    hudAccWrap.classList.toggle('hidden', !session.instantFeedback);
    examStage.classList.toggle('no-numpad', !config.showNumpad);
    btnNextSeg.textContent = isMinutes ? 'Menit +1' : 'Lanjut';
    pauseMask.classList.add('hidden');

    showView('test');
    buildTrackForActiveColumn(false);
    updateHUD();
    startTimerLoop();
  }

  function startTimerLoop() {
    stopTimerLoop();
    session.lastTick = performance.now();
    timerHandle = setInterval(() => {
      if (!session || session.paused || session.finished) return;
      const now = performance.now();
      const dt = now - session.lastTick;
      session.lastTick = now;
      session.remainingMs -= dt;

      const secLeft = Math.ceil(session.remainingMs / 1000);
      if (secLeft <= 3 && secLeft >= 1 && secLeft !== session.lastTickWarn) {
        session.lastTickWarn = secLeft;
        playCue('tick');
      }

      if (session.remainingMs <= 0) {
        advanceSegment(false);
      } else {
        updateClockUI();
      }
    }, 80);
  }

  function stopTimerLoop() {
    if (timerHandle) {
      clearInterval(timerHandle);
      timerHandle = null;
    }
  }

  function showStageToast(text) {
    stageToastHost.innerHTML = '';
    const el = document.createElement('div');
    el.className = 'stage-toast';
    el.textContent = text;
    stageToastHost.appendChild(el);
  }

  function advanceSegment(isManual) {
    if (!session || session.finished) return;

    if (session.segIndex + 1 >= session.totalSegs) {
      finishTest();
      return;
    }

    const completedSegNum = session.segIndex + 1;
    session.segIndex += 1;
    session.remainingMs = session.segDuration * 1000;
    session.lastTickWarn = -1;
    session.lastTick = performance.now();

    playCue('next');

    if (isPauliContinuous()) {
      insertPauliMinuteMarker(completedSegNum);
      showStageToast(`Masuk Menit ${session.segIndex + 1}`);
    } else {
      const label = session.timingMode === 'minutes' ? `Menit ${session.segIndex + 1}` : `Kolom ${session.segIndex + 1}`;
      showStageToast(isManual ? `Lanjut ke ${label}` : `Pindah ke ${label}`);
      buildTrackForActiveColumn(true);
    }

    updateHUD();
  }

  function submitDigit(digit) {
    if (!session || session.paused || session.finished) return;

    ensureEnoughDigits();
    const col = getActiveColumn();
    const pairIdx = col.answers.length;
    const expected = (col.digits[pairIdx] + col.digits[pairIdx + 1]) % 10;
    const correct = digit === expected;
    const answerRec = { input: digit, expected, correct, segIndex: session.segIndex };

    col.answers.push(answerRec);
    if (isPauliContinuous()) {
      session.columns[session.segIndex].answers.push(answerRec);
    }

    // Subtle key hit animation
    const keyBtn = document.querySelector(`#numpad [data-digit="${digit}"]`);
    if (keyBtn) {
      keyBtn.classList.add('is-hit');
      setTimeout(() => keyBtn.classList.remove('is-hit'), 100);
    }

    // Smoothly scroll 1 step upward (Pauli) or downward (Kraepelin)
    syncTrackState(!correct && session.instantFeedback);
    updateHUD();
  }

  function undoAnswer() {
    if (!session || session.paused || session.finished) return;
    const col = getActiveColumn();
    if (col.answers.length === 0) return;

    // Prevent undoing past the current minute boundary in Pauli continuous mode
    if (isPauliContinuous()) {
      const last = col.answers[col.answers.length - 1];
      if (last.segIndex !== session.segIndex) return;
      session.columns[session.segIndex].answers.pop();
    }

    col.answers.pop();
    syncTrackState(false);
    updateHUD();
  }

  function togglePause() {
    if (!session || session.finished) return;
    session.paused = !session.paused;
    pauseMask.classList.toggle('hidden', !session.paused);
    if (!session.paused) {
      session.lastTick = performance.now();
    }
  }

  function updateClockUI() {
    if (!session) return;
    const sec = Math.max(0, session.remainingMs / 1000);
    hudClock.textContent = formatMMSS(sec);

    const pct = Math.max(0, Math.min(100, (session.remainingMs / (session.segDuration * 1000)) * 100));
    hudProgress.style.width = `${pct}%`;

    const urgent = sec <= 5;
    hudClock.classList.toggle('is-urgent', urgent);
    hudProgress.classList.toggle('is-urgent', urgent);

    // Show overall remaining time quietly when there are multiple segments
    if (session.totalSegs > 1) {
      const remainingSegsAfter = session.totalSegs - 1 - session.segIndex;
      const totalSecLeft = remainingSegsAfter * session.segDuration + sec;
      hudTotalLeft.textContent = `sisa ${formatMMSS(totalSecLeft)}`;
    } else {
      hudTotalLeft.textContent = '';
    }
  }

  function updateHUD() {
    if (!session) return;
    const unit = session.timingMode === 'minutes' ? 'Menit' : 'Kolom';
    hudSegment.innerHTML = `${unit} ${session.segIndex + 1} <span>/ ${session.totalSegs}</span>`;

    const segAnswers = session.columns[session.segIndex].answers;
    hudSegAnswered.textContent = segAnswers.length;

    let totalAns = 0;
    let totalCorrect = 0;
    for (let i = 0; i <= session.segIndex; i++) {
      const list = session.columns[i].answers;
      totalAns += list.length;
      for (let j = 0; j < list.length; j++) {
        if (list[j].correct) totalCorrect++;
      }
    }

    hudTotalAnswered.textContent = totalAns;
    hudAcc.textContent = totalAns > 0 ? `${Math.round((totalCorrect / totalAns) * 100)}%` : '—';
    updateClockUI();
  }

  // ---------- Results & Analytics ----------
  function computeResults() {
    const reached = Math.min(session.segIndex + 1, session.totalSegs);
    const segStats = [];
    let totalAnswered = 0;
    let totalCorrect = 0;
    let totalWrong = 0;

    for (let i = 0; i < reached; i++) {
      const list = session.columns[i].answers;
      const correct = list.filter((a) => a.correct).length;
      const wrong = list.length - correct;
      segStats.push({ index: i + 1, answered: list.length, correct, wrong });
      totalAnswered += list.length;
      totalCorrect += correct;
      totalWrong += wrong;
    }

    const avgPerSeg = reached > 0 ? totalCorrect / reached : 0;
    const accuracy = totalAnswered > 0 ? (totalCorrect / totalAnswered) * 100 : 0;

    let stabilityScore = 0;
    let stabilityText = 'Belum cukup data';
    if (segStats.length >= 2 && avgPerSeg > 0) {
      const mean = segStats.reduce((s, x) => s + x.correct, 0) / segStats.length;
      const variance = segStats.reduce((s, x) => s + Math.pow(x.correct - mean, 2), 0) / segStats.length;
      const cv = mean > 0 ? Math.sqrt(variance) / mean : 1;
      stabilityScore = Math.max(0, Math.min(100, Math.round((1 - Math.min(cv, 1)) * 100)));
      if (stabilityScore >= 85) stabilityText = 'Sangat stabil';
      else if (stabilityScore >= 70) stabilityText = 'Stabil';
      else if (stabilityScore >= 50) stabilityText = 'Cukup stabil';
      else stabilityText = 'Fluktuatif';
    } else if (segStats.length === 1 && totalCorrect > 0) {
      stabilityScore = 100;
      stabilityText = '1 bagian selesai';
    }

    let enduranceLabel = '—';
    let enduranceSub = 'Perlu min. 3 bagian';
    if (segStats.length >= 3) {
      const n = segStats.length;
      let sumX = 0, sumY = 0, sumXY = 0, sumXX = 0;
      segStats.forEach((c, i) => {
        const x = i + 1;
        const y = c.correct;
        sumX += x;
        sumY += y;
        sumXY += x * y;
        sumXX += x * x;
      });
      const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX || 1);
      if (slope > 0.35) {
        enduranceLabel = 'Meningkat';
        enduranceSub = 'Makin cepat menjelang akhir';
      } else if (slope < -0.35) {
        enduranceLabel = 'Menurun';
        enduranceSub = 'Tempo melambat di akhir';
      } else {
        enduranceLabel = 'Stabil';
        enduranceSub = 'Ritme terjaga konsisten';
      }
    }

    const elapsedSec = Math.max(1, Math.round((Date.now() - session.startedAt) / 1000));
    const perMinute = Math.round((totalCorrect / elapsedSec) * 60);

    return {
      mode: session.mode,
      timingMode: session.timingMode,
      segDuration: session.segDuration,
      reached,
      segStats,
      totalAnswered,
      totalCorrect,
      totalWrong,
      avgPerSeg,
      perMinute,
      accuracy,
      stabilityScore,
      stabilityText,
      enduranceLabel,
      enduranceSub,
    };
  }

  function buildEvaluation(res) {
    if (res.totalAnswered === 0) {
      return 'Belum ada jawaban yang tercatat pada sesi ini. Mulai ulang dan ketik angka satuan dari penjumlahan dua angka pada pita fokus.';
    }
    const unit = res.timingMode === 'minutes' ? 'menit' : 'kolom';
    const lines = [
      `Total ${res.totalCorrect} jawaban benar dari ${res.totalAnswered} soal terjawab (rata-rata ${res.avgPerSeg.toFixed(1)} benar per ${unit}, setara ${res.perMinute} soal/menit).`,
    ];
    if (res.accuracy >= 96) {
      lines.push('Ketelitian sangat terjaga dengan kesalahan minimal.');
    } else if (res.accuracy >= 88) {
      lines.push('Ketelitian sudah cukup baik; ritme yang lebih tenang dapat mengurangi salah ketik kecil.');
    } else {
      lines.push('Utamakan ketepatan terlebih dulu agar kesalahan berkurang, lalu tingkatkan kecepatan perlahan.');
    }
    if (res.reached >= 3) {
      if (res.enduranceLabel === 'Meningkat') {
        lines.push('Ketahanan kerja menunjukkan tren naik hingga akhir sesi.');
      } else if (res.enduranceLabel === 'Stabil') {
        lines.push('Daya tahan kerja tetap konstan dari awal sampai selesai.');
      } else {
        lines.push('Terlihat sedikit penurunan kecepatan di bagian akhir—jaga ritme tetap santai sejak awal.');
      }
    }
    return lines.join(' ');
  }

  function finishTest() {
    if (!session || session.finished) return;
    session.finished = true;
    stopTimerLoop();
    playCue('finish');

    lastResult = computeResults();

    if (lastResult.totalAnswered > 0) {
      saveHistory({
        mode: lastResult.mode,
        timingMode: lastResult.timingMode,
        segDuration: lastResult.segDuration,
        reached: lastResult.reached,
        correct: lastResult.totalCorrect,
        total: lastResult.totalAnswered,
        accuracy: Math.round(lastResult.accuracy),
        avg: Number(lastResult.avgPerSeg.toFixed(1)),
        date: new Date().toLocaleDateString('id-ID', {
          day: '2-digit',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        }),
      });
    }

    renderResults(lastResult);
    showView('results');
  }

  function renderResults(res) {
    const modeLabel = res.mode === 'kraepelin' ? 'Kraepelin' : 'Pauli';
    const isMinutes = res.timingMode === 'minutes';
    const unitShort = isMinutes ? 'mnt' : 'kol';
    const prefix = isMinutes ? 'M' : 'K';

    $('res-kicker').textContent = isMinutes
      ? `${modeLabel} · ${res.reached} Menit (hitung per menit)`
      : `${modeLabel} · ${res.reached} Kolom × ${res.segDuration} detik`;

    $('stat-speed').textContent = `${res.avgPerSeg.toFixed(1)}/${unitShort}`;
    $('stat-speed-sub').textContent = `${res.totalCorrect} benar (${res.perMinute}/mnt)`;

    $('stat-acc').textContent = `${res.totalAnswered > 0 ? res.accuracy.toFixed(1) : '0.0'}%`;
    $('stat-acc-sub').textContent = `${res.totalWrong} salah dari ${res.totalAnswered}`;

    $('stat-stab').textContent = res.segStats.length >= 2 ? `${res.stabilityScore}%` : '—';
    $('stat-stab-sub').textContent = res.stabilityText;

    $('stat-endur').textContent = res.enduranceLabel;
    $('stat-endur-sub').textContent = res.enduranceSub;

    $('chart-heading').textContent = isMinutes ? 'Kurva Kerja per Menit' : 'Kurva Kerja per Kolom';
    $('res-eval').textContent = buildEvaluation(res);

    $('seg-breakdown').innerHTML = res.segStats
      .map(
        (s) => `
        <div class="seg-chip">
          <span class="lbl">${prefix}${s.index}</span>
          <strong>${s.correct}</strong>
          ${s.wrong > 0 ? `<span class="err">-${s.wrong}</span>` : ''}
        </div>
      `
      )
      .join('');

    requestAnimationFrame(() => drawResultChart(res));
  }

  function drawResultChart(res) {
    const canvas = $('result-chart');
    if (!canvas || !res) return;

    const styles = getComputedStyle(document.documentElement);
    const colMuted = styles.getPropertyValue('--ink-muted').trim() || '#8a867c';
    const colInk = styles.getPropertyValue('--ink').trim() || '#1e1d1a';
    const colGrid = styles.getPropertyValue('--border').trim() || '#e3dfd4';
    const colAccent = styles.getPropertyValue('--accent').trim() || '#27584a';
    const colErr = styles.getPropertyValue('--err').trim() || '#b83b32';
    const colSurface = styles.getPropertyValue('--surface').trim() || '#fcfbf8';

    const parentW = canvas.parentElement.clientWidth || 560;
    const minW = Math.max(parentW, res.segStats.length * 46);
    const height = 220;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = minW * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${minW}px`;
    canvas.style.height = `${height}px`;

    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, minW, height);

    const padL = 34, padR = 20, padT = 22, padB = 30;
    const plotW = minW - padL - padR;
    const plotH = height - padT - padB;
    const stats = res.segStats;
    const yMax = Math.ceil(Math.max(5, ...stats.map((s) => s.answered)) / 5) * 5;
    const prefix = res.timingMode === 'minutes' ? 'M' : 'K';

    ctx.font = '11.5px "IBM Plex Mono", ui-monospace, monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';

    // Subtle horizontal graph-paper lines
    for (let i = 0; i <= 4; i++) {
      const val = Math.round((yMax / 4) * i);
      const y = padT + plotH - (val / yMax) * plotH;
      ctx.strokeStyle = colGrid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(minW - padR, y);
      ctx.stroke();

      ctx.fillStyle = colMuted;
      ctx.fillText(String(val), padL - 8, y);
    }

    if (stats.length === 0) return;

    const xFor = (i) => (stats.length === 1 ? padL + plotW / 2 : padL + (i / (stats.length - 1)) * plotW);
    const yFor = (v) => padT + plotH - (v / yMax) * plotH;

    // Average line
    const avgY = yFor(res.avgPerSeg);
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = colMuted;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, avgY);
    ctx.lineTo(minW - padR, avgY);
    ctx.stroke();
    ctx.restore();

    // Total answered subtle dashed curve
    if (stats.length > 1) {
      ctx.save();
      ctx.setLineDash([2, 3]);
      ctx.strokeStyle = colMuted;
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      stats.forEach((s, i) => {
        if (i === 0) ctx.moveTo(xFor(i), yFor(s.answered));
        else ctx.lineTo(xFor(i), yFor(s.answered));
      });
      ctx.stroke();
      ctx.restore();
    }

    // Correct line
    ctx.strokeStyle = colAccent;
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    stats.forEach((s, i) => {
      if (i === 0) ctx.moveTo(xFor(i), yFor(s.correct));
      else ctx.lineTo(xFor(i), yFor(s.correct));
    });
    ctx.stroke();

    ctx.textAlign = 'center';
    stats.forEach((s, i) => {
      const x = xFor(i);
      const y = yFor(s.correct);

      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fillStyle = colSurface;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = colAccent;
      ctx.stroke();

      if (s.wrong > 0) {
        ctx.beginPath();
        ctx.arc(x, yFor(s.answered), 3, 0, Math.PI * 2);
        ctx.fillStyle = colErr;
        ctx.fill();
      }

      ctx.fillStyle = colInk;
      ctx.textBaseline = 'bottom';
      ctx.fillText(String(s.correct), x, y - 7);

      ctx.fillStyle = colMuted;
      ctx.textBaseline = 'top';
      ctx.fillText(`${prefix}${s.index}`, x, padT + plotH + 9);
    });
  }

  // ---------- History Modal ----------
  function renderHistory() {
    const items = getHistory();
    if (items.length === 0) {
      historyList.innerHTML = '<div class="history-empty">Belum ada riwayat latihan tersimpan.</div>';
      return;
    }

    historyList.innerHTML = items
      .map((item) => {
        const modeTxt = item.mode === 'kraepelin' ? 'Kraepelin' : 'Pauli';
        const isMin = item.timingMode === 'minutes';
        const detail = isMin ? `${item.reached} menit` : `${item.reached} kol × ${item.segDuration}d`;
        const unit = isMin ? 'mnt' : 'kol';
        return `
          <div class="history-row">
            <div>
              <div style="font-size: 13.5px; font-weight: 600;">
                ${modeTxt} <span style="font-weight: 400; color: var(--ink-muted);">&middot; ${detail}</span>
              </div>
              <div style="font-size: 12px; color: var(--ink-muted); margin-top: 2px;">${item.date}</div>
            </div>
            <div class="mono" style="text-align: right;">
              <div style="font-size: 14px; font-weight: 600;">${item.avg}/${unit}</div>
              <div style="font-size: 12px; color: var(--ink-muted);">${item.accuracy}% (${item.correct}/${item.total})</div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  // ---------- Event Wiring ----------
  document.querySelectorAll('.choice-item[data-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      config.mode = btn.dataset.mode;
      renderSetup();
    });
  });

  [tabMinutes, tabColumns].forEach((tab) => {
    tab.addEventListener('click', () => {
      config.timingMode = tab.dataset.timing;
      renderSetup();
    });
  });

  document.querySelectorAll('#minutes-group .opt-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      config.minutes = Number(btn.dataset.minutes);
      renderSetup();
    });
  });

  inputCustomMinutes.addEventListener('change', () => {
    config.minutes = clampInt(inputCustomMinutes.value, 1, 60, config.minutes);
    renderSetup();
  });

  document.querySelectorAll('#duration-group .opt-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      config.colDuration = Number(btn.dataset.duration);
      renderSetup();
    });
  });

  inputCustomDuration.addEventListener('change', () => {
    config.colDuration = clampInt(inputCustomDuration.value, 5, 300, config.colDuration);
    renderSetup();
  });

  document.querySelectorAll('#columns-group .opt-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      config.colCount = Number(btn.dataset.columns);
      renderSetup();
    });
  });

  inputCustomColumns.addEventListener('change', () => {
    config.colCount = clampInt(inputCustomColumns.value, 1, 60, config.colCount);
    renderSetup();
  });

  $('btn-preset-real').addEventListener('click', () => {
    config.timingMode = 'columns';
    config.colDuration = 15;
    config.colCount = 40;
    renderSetup();
  });

  toggleFeedback.addEventListener('change', () => {
    config.instantFeedback = toggleFeedback.checked;
  });

  toggleNumpad.addEventListener('change', () => {
    config.showNumpad = toggleNumpad.checked;
  });

  $('btn-sound').addEventListener('click', () => {
    config.soundEnabled = !config.soundEnabled;
    renderSetup();
  });

  $('btn-theme').addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme');
    applyTheme(current === 'dark' ? 'light' : 'dark');
  });

  $('btn-start').addEventListener('click', startTest);
  $('btn-pause').addEventListener('click', togglePause);
  $('btn-resume').addEventListener('click', togglePause);
  $('btn-abort').addEventListener('click', () => {
    stopTimerLoop();
    session = null;
    showView('setup');
  });
  $('btn-finish').addEventListener('click', finishTest);
  $('btn-retry').addEventListener('click', startTest);
  $('btn-back-setup').addEventListener('click', () => showView('setup'));

  document.querySelectorAll('#numpad [data-digit]').forEach((btn) => {
    btn.addEventListener('click', () => submitDigit(Number(btn.dataset.digit)));
  });
  $('btn-backspace').addEventListener('click', undoAnswer);
  btnNextSeg.addEventListener('click', () => advanceSegment(true));

  window.addEventListener('keydown', (e) => {
    if (!historyModal.classList.contains('hidden')) {
      if (e.key === 'Escape') historyModal.classList.add('hidden');
      return;
    }

    if (!viewTest.classList.contains('hidden') && session && !session.finished) {
      if (e.key === 'Escape') {
        e.preventDefault();
        togglePause();
        return;
      }
      if (session.paused) return;

      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        submitDigit(Number(e.key));
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        undoAnswer();
      }
    } else if (!viewSetup.classList.contains('hidden') && e.key === 'Enter') {
      if (document.activeElement === document.body) {
        e.preventDefault();
        startTest();
      }
    }
  });

  $('btn-history').addEventListener('click', () => {
    renderHistory();
    historyModal.classList.remove('hidden');
  });
  $('btn-close-history').addEventListener('click', () => historyModal.classList.add('hidden'));
  historyModal.addEventListener('click', (e) => {
    if (e.target === historyModal) historyModal.classList.add('hidden');
  });
  $('btn-clear-history').addEventListener('click', () => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (_) {}
    updateHistoryBadge();
    renderHistory();
  });

  window.addEventListener('resize', () => {
    if (session && !viewTest.classList.contains('hidden')) {
      digitTrack.classList.add('no-anim');
      syncTrackState(false);
      void digitTrack.offsetHeight;
      digitTrack.classList.remove('no-anim');
    }
    if (lastResult && !viewResults.classList.contains('hidden')) {
      drawResultChart(lastResult);
    }
  });

  // ---------- Init ----------
  initTheme();
  renderSetup();
  updateHistoryBadge();
})();
