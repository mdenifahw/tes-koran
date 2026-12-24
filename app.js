(function () {
  'use strict';

  const STORAGE_KEY = 'tes_koran_history_v1';
  const THEME_KEY = 'tes_koran_theme_v1';
  const DIGITS_PER_COL = 60;

  const config = {
    mode: 'kraepelin',
    duration: 30,
    columns: 10,
    instantFeedback: true,
    soundEnabled: true,
  };

  let session = null;
  let timerHandle = null;
  let audioCtx = null;
  let lastResult = null;

  const $ = (id) => document.getElementById(id);

  const viewSetup = $('view-setup');
  const viewTest = $('view-test');
  const viewResults = $('view-results');

  const btnSoundToggle = $('btn-sound-toggle');
  const iconSound = $('icon-sound');
  const labelSound = $('label-sound');
  const btnThemeToggle = $('btn-theme-toggle');
  const iconTheme = $('icon-theme');
  const labelTheme = $('label-theme');
  const btnHistoryToggle = $('btn-history-toggle');
  const historyBadge = $('history-badge');
  const historyModal = $('history-modal');
  const historyList = $('history-list');

  const toggleFeedback = $('toggle-feedback');
  const totalTimePreview = $('total-time-preview');

  const hudMode = $('hud-mode');
  const hudCol = $('hud-col');
  const hudTotalCols = $('hud-total-cols');
  const hudTimer = $('hud-timer');
  const hudProgressBar = $('hud-progress-bar');
  const hudColAnswered = $('hud-col-answered');
  const hudTotalAnswered = $('hud-total-answered');
  const hudLiveAccuracy = $('hud-live-accuracy');
  const hudLiveAccuracyWrap = $('hud-live-accuracy-wrap');
  const sheetDirectionHint = $('sheet-direction-hint');

  const activeSheet = $('active-sheet');
  const prevColPreview = $('prev-col-preview');
  const nextColPreview = $('next-col-preview');
  const colToastHost = $('col-toast-host');
  const pauseOverlay = $('pause-overlay');

  // ---------- Theme ----------
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch (_) {}
    const isDark = theme === 'dark';
    iconTheme.textContent = isDark ? '☀' : '☾';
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

  // ---------- Web Audio Cues ----------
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
        osc.frequency.setValueAtTime(660, now);
        osc.frequency.exponentialRampToValueAtTime(880, now + 0.09);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.start(now);
        osc.stop(now + 0.17);
      } else if (type === 'finish') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(523.25, now);
        osc.frequency.setValueAtTime(659.25, now + 0.1);
        osc.frequency.setValueAtTime(783.99, now + 0.2);
        gain.gain.setValueAtTime(0.09, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
        osc.start(now);
        osc.stop(now + 0.44);
      } else if (type === 'warn') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(440, now);
        gain.gain.setValueAtTime(0.03, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
        osc.start(now);
        osc.stop(now + 0.07);
      }
    } catch (_) {}
  }

  // ---------- Helpers ----------
  function randDigit() {
    return Math.floor(Math.random() * 10);
  }

  function generateColumnDigits(count) {
    const arr = [];
    for (let i = 0; i < count; i++) {
      let d = randDigit();
      if (i > 0 && d === 0 && arr[i - 1] === 0) d = 1 + Math.floor(Math.random() * 9);
      arr.push(d);
    }
    return arr;
  }

  function formatMMSS(sec) {
    const s = Math.max(0, Math.ceil(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  function formatHumanDuration(totalSec) {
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
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(0, 20)));
      updateHistoryBadge();
    } catch (_) {}
  }

  function updateHistoryBadge() {
    const count = getHistory().length;
    if (count > 0) {
      historyBadge.textContent = count;
      historyBadge.classList.remove('hidden');
    } else {
      historyBadge.classList.add('hidden');
    }
  }

  // ---------- Setup UI ----------
  function renderSetupState() {
    document.querySelectorAll('.mode-btn').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.mode === config.mode);
    });
    document.querySelectorAll('#duration-group .seg-btn').forEach((btn) => {
      btn.classList.toggle('is-active', Number(btn.dataset.duration) === config.duration);
    });
    document.querySelectorAll('#columns-group .seg-btn').forEach((btn) => {
      btn.classList.toggle('is-active', Number(btn.dataset.columns) === config.columns);
    });

    toggleFeedback.checked = config.instantFeedback;
    totalTimePreview.textContent = formatHumanDuration(config.duration * config.columns);

    iconSound.textContent = config.soundEnabled ? '🔊' : '🔇';
    labelSound.textContent = config.soundEnabled ? 'Suara' : 'Mati';
  }

  function showView(name) {
    viewSetup.classList.toggle('hidden', name !== 'setup');
    viewTest.classList.toggle('hidden', name !== 'test');
    viewResults.classList.toggle('hidden', name !== 'results');
  }

  // ---------- Test Engine ----------
  function startTest() {
    const columnsData = [];
    for (let c = 0; c < config.columns; c++) {
      columnsData.push({
        digits: generateColumnDigits(DIGITS_PER_COL),
        answers: [],
      });
    }

    session = {
      mode: config.mode,
      duration: config.duration,
      totalCols: config.columns,
      instantFeedback: config.instantFeedback,
      columns: columnsData,
      colIndex: 0,
      remainingMs: config.duration * 1000,
      lastTick: performance.now(),
      paused: false,
      finished: false,
      startedAt: Date.now(),
      lastWarnSec: -1,
    };

    hudMode.textContent = session.mode === 'kraepelin' ? 'Kraepelin ↑' : 'Pauli ↓';
    hudTotalCols.textContent = session.totalCols;
    sheetDirectionHint.textContent =
      session.mode === 'kraepelin' ? 'Arah hitung: Bawah → Atas' : 'Arah hitung: Atas → Bawah';
    hudLiveAccuracyWrap.classList.toggle('hidden', !session.instantFeedback);
    pauseOverlay.classList.add('hidden');

    showView('test');
    renderActiveSheet(false);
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
      if (secLeft <= 3 && secLeft >= 1 && secLeft !== session.lastWarnSec) {
        session.lastWarnSec = secLeft;
        playCue('warn');
      }

      if (session.remainingMs <= 0) {
        advanceColumn(false);
      } else {
        updateTimerUI();
      }
    }, 80);
  }

  function stopTimerLoop() {
    if (timerHandle) {
      clearInterval(timerHandle);
      timerHandle = null;
    }
  }

  function showColumnToast(text) {
    colToastHost.innerHTML = '';
    const el = document.createElement('div');
    el.className = 'col-toast';
    el.textContent = text;
    colToastHost.appendChild(el);
  }

  function advanceColumn(isManual) {
    if (!session || session.finished) return;

    if (session.colIndex + 1 >= session.totalCols) {
      finishTest();
      return;
    }

    session.colIndex += 1;
    session.remainingMs = session.duration * 1000;
    session.lastWarnSec = -1;
    session.lastTick = performance.now();

    playCue('next');
    showColumnToast(isManual ? `Lanjut ke Kolom ${session.colIndex + 1}` : `Pindah! Kolom ${session.colIndex + 1}`);
    renderActiveSheet(false);
    updateHUD();
  }

  function ensureMoreDigits(col) {
    if (col.answers.length >= col.digits.length - 6) {
      for (let i = 0; i < 20; i++) {
        col.digits.push(randDigit());
      }
    }
  }

  function submitDigit(digit) {
    if (!session || session.paused || session.finished) return;

    const col = session.columns[session.colIndex];
    ensureMoreDigits(col);

    const pairIdx = col.answers.length;
    const expected = (col.digits[pairIdx] + col.digits[pairIdx + 1]) % 10;
    const correct = digit === expected;

    col.answers.push({ input: digit, expected, correct });

    const padBtn = document.querySelector(`#numpad [data-digit="${digit}"]`);
    if (padBtn) {
      padBtn.classList.add('is-pressed');
      setTimeout(() => padBtn.classList.remove('is-pressed'), 110);
    }

    renderActiveSheet(!correct && session.instantFeedback);
    updateHUD();
  }

  function undoLastAnswer() {
    if (!session || session.paused || session.finished) return;
    const col = session.columns[session.colIndex];
    if (col.answers.length === 0) return;
    col.answers.pop();
    renderActiveSheet(false);
    updateHUD();
  }

  function togglePause() {
    if (!session || session.finished) return;
    session.paused = !session.paused;
    pauseOverlay.classList.toggle('hidden', !session.paused);
    if (!session.paused) {
      session.lastTick = performance.now();
    }
  }

  function updateTimerUI() {
    if (!session) return;
    const sec = Math.max(0, session.remainingMs / 1000);
    hudTimer.textContent = formatMMSS(sec);

    const pct = Math.max(0, Math.min(100, (session.remainingMs / (session.duration * 1000)) * 100));
    hudProgressBar.style.width = `${pct}%`;

    const urgent = sec <= 5;
    hudTimer.classList.toggle('is-urgent', urgent);
    hudProgressBar.classList.toggle('is-urgent', urgent);
  }

  function updateHUD() {
    if (!session) return;
    hudCol.textContent = session.colIndex + 1;
    hudColAnswered.textContent = session.columns[session.colIndex].answers.length;

    let totalAns = 0;
    let totalCorrect = 0;
    session.columns.forEach((c) => {
      totalAns += c.answers.length;
      c.answers.forEach((a) => {
        if (a.correct) totalCorrect++;
      });
    });

    hudTotalAnswered.textContent = totalAns;
    hudLiveAccuracy.textContent = totalAns > 0 ? `${Math.round((totalCorrect / totalAns) * 100)}%` : '—';
    updateTimerUI();
  }

  // ---------- Render Active Sheet ----------
  function renderSidePreview(container, colObj) {
    if (!colObj) {
      container.innerHTML = '';
      return;
    }
    const digits = colObj.digits.slice(0, 7);
    const ordered = session.mode === 'kraepelin' ? [...digits].reverse() : digits;
    container.innerHTML = ordered.map((d) => `<span>${d}</span>`).join('');
  }

  function renderActiveSheet(flashError) {
    if (!session) return;
    const col = session.columns[session.colIndex];
    const idx = col.answers.length;
    const isUp = session.mode === 'kraepelin';

    renderSidePreview(prevColPreview, session.columns[session.colIndex - 1] || null);
    renderSidePreview(nextColPreview, session.columns[session.colIndex + 1] || null);

    const windowOffsets = [-2, -1, 0, 1, 2, 3];
    const displayIndices = isUp ? [...windowOffsets].reverse() : windowOffsets;

    let html = '';
    for (let pos = 0; pos < displayIndices.length; pos++) {
      const dIndex = idx + displayIndices[pos];
      const hasDigit = dIndex >= 0 && dIndex < col.digits.length;
      const digitVal = hasDigit ? col.digits[dIndex] : '';

      const isActive = dIndex === idx || dIndex === idx + 1;
      const isPast = dIndex < idx;
      const cls = isActive ? 'digit-active' : isPast ? 'digit-past' : 'digit-upcoming';

      html += `
        <div class="digit-row">
          <div class="digit-cell mono ${cls}">${digitVal}</div>
          <div class="dot-cell">${isActive ? '<span class="active-dot"></span>' : ''}</div>
          <div></div>
        </div>
      `;

      if (pos < displayIndices.length - 1) {
        const nextDIndex = idx + displayIndices[pos + 1];
        const pairLow = Math.min(dIndex, nextDIndex);
        const isValidPair = pairLow >= 0 && pairLow + 1 < col.digits.length;

        if (isValidPair) {
          const isCurrentPair = pairLow === idx;
          const existing = col.answers[pairLow];

          let slotHtml = '<span style="opacity: 0.3; padding-left: 14px;">·</span>';
          if (isCurrentPair) {
            slotHtml = `
              <span style="color: var(--primary); font-weight: 700; font-size: 13px;">→</span>
              <div class="ans-box-active ${flashError ? 'shake' : ''}">
                <span class="cursor-bar"></span>
              </div>
            `;
          } else if (existing) {
            let stateCls = '';
            if (session.instantFeedback) {
              stateCls = existing.correct ? 'is-correct' : 'is-wrong';
            }
            const hint =
              session.instantFeedback && !existing.correct
                ? `<span class="ans-hint mono">(${existing.expected})</span>`
                : '';
            slotHtml = `
              <span style="color: var(--text-muted); font-size: 12px;">=</span>
              <span class="ans-badge mono ${stateCls}">${existing.input}</span>
              ${hint}
            `;
          }

          html += `
            <div class="gap-row">
              <div class="plus-cell">${isCurrentPair ? '+' : ''}</div>
              <div class="ans-cell">${slotHtml}</div>
            </div>
          `;
        }
      }
    }

    activeSheet.innerHTML = html;
  }

  // ---------- Results & Chart ----------
  function computeResults() {
    const reachedCount = Math.min(session.colIndex + 1, session.totalCols);
    const colStats = [];
    let totalAnswered = 0;
    let totalCorrect = 0;
    let totalWrong = 0;

    for (let i = 0; i < reachedCount; i++) {
      const ans = session.columns[i].answers;
      const correct = ans.filter((a) => a.correct).length;
      const wrong = ans.length - correct;
      colStats.push({ col: i + 1, answered: ans.length, correct, wrong });
      totalAnswered += ans.length;
      totalCorrect += correct;
      totalWrong += wrong;
    }

    const avgPerCol = reachedCount > 0 ? totalCorrect / reachedCount : 0;
    const accuracy = totalAnswered > 0 ? (totalCorrect / totalAnswered) * 100 : 0;

    let stabilityScore = 0;
    let stabilityLabel = 'Belum cukup data';
    if (colStats.length >= 2 && avgPerCol > 0) {
      const mean = colStats.reduce((s, c) => s + c.correct, 0) / colStats.length;
      const variance = colStats.reduce((s, c) => s + Math.pow(c.correct - mean, 2), 0) / colStats.length;
      const cv = mean > 0 ? Math.sqrt(variance) / mean : 1;
      stabilityScore = Math.max(0, Math.min(100, Math.round((1 - Math.min(cv, 1)) * 100)));
      if (stabilityScore >= 85) stabilityLabel = 'Sangat Stabil';
      else if (stabilityScore >= 70) stabilityLabel = 'Stabil';
      else if (stabilityScore >= 50) stabilityLabel = 'Cukup Stabil';
      else stabilityLabel = 'Fluktuatif';
    } else if (colStats.length === 1 && totalCorrect > 0) {
      stabilityScore = 100;
      stabilityLabel = '1 kolom selesai';
    }

    let enduranceLabel = '—';
    let enduranceSub = 'Butuh min. 3 kolom';
    if (colStats.length >= 3) {
      const n = colStats.length;
      let sumX = 0, sumY = 0, sumXY = 0, sumXX = 0;
      colStats.forEach((c, i) => {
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
        enduranceSub = 'Makin cepat menuju akhir';
      } else if (slope < -0.35) {
        enduranceLabel = 'Menurun';
        enduranceSub = 'Perlu jaga stamina akhir';
      } else {
        enduranceLabel = 'Stabil';
        enduranceSub = 'Ritme terjaga dengan baik';
      }
    }

    const elapsedSec = Math.max(1, Math.round((Date.now() - session.startedAt) / 1000));
    const itemsPerMin = Math.round((totalCorrect / elapsedSec) * 60);

    return {
      mode: session.mode,
      duration: session.duration,
      reachedCols: reachedCount,
      colStats,
      totalAnswered,
      totalCorrect,
      totalWrong,
      avgPerCol,
      itemsPerMin,
      accuracy,
      stabilityScore,
      stabilityLabel,
      enduranceLabel,
      enduranceSub,
    };
  }

  function buildInterpretation(res) {
    if (res.totalAnswered === 0) {
      return 'Belum ada soal yang terjawab pada sesi ini. Coba mulai ulang dan ketik digit satuan dari penjumlahan dua angka yang disorot.';
    }
    const parts = [
      `Anda menyelesaikan ${res.totalCorrect} jawaban benar dari ${res.totalAnswered} soal terjawab (rata-rata ${res.avgPerCol.toFixed(1)} benar/kolom atau sekitar ${res.itemsPerMin} soal/menit).`,
    ];
    if (res.accuracy >= 96) {
      parts.push('Ketelitian Anda sangat baik dengan hampir tanpa kesalahan.');
    } else if (res.accuracy >= 88) {
      parts.push('Ketelitian sudah baik; sedikit ketenangan saat mengetik dapat menekan kesalahan kecil.');
    } else {
      parts.push('Fokuskan dulu pada akurasi agar tidak banyak salah ketik, lalu naikkan ritme secara bertahap.');
    }
    if (res.reachedCols >= 3) {
      if (res.enduranceLabel === 'Meningkat') {
        parts.push('Daya tahan kerja terlihat positif karena kecepatan meningkat menuju akhir sesi.');
      } else if (res.enduranceLabel === 'Stabil') {
        parts.push('Ritme kerja terjaga konstan dari awal hingga akhir.');
      } else {
        parts.push('Ada sedikit penurunan tempo di kolom akhir—atur napas dan hindari terburu-buru di kolom pertama.');
      }
    }
    return parts.join(' ');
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
        duration: lastResult.duration,
        cols: lastResult.reachedCols,
        correct: lastResult.totalCorrect,
        total: lastResult.totalAnswered,
        accuracy: Math.round(lastResult.accuracy),
        avg: Number(lastResult.avgPerCol.toFixed(1)),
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
    const modeTitle = res.mode === 'kraepelin' ? 'Kraepelin' : 'Pauli';
    $('res-meta').textContent = `${modeTitle} • ${res.reachedCols} Kolom × ${res.duration} dtk`;
    $('stat-speed').textContent = `${res.avgPerCol.toFixed(1)}/kol`;
    $('stat-speed-sub').textContent = `${res.totalCorrect} benar (${res.itemsPerMin}/mnt)`;
    $('stat-accuracy').textContent = `${res.totalAnswered > 0 ? res.accuracy.toFixed(1) : '0.0'}%`;
    $('stat-accuracy-sub').textContent = `${res.totalWrong} salah dari ${res.totalAnswered}`;
    $('stat-stability').textContent = res.colStats.length >= 2 ? `${res.stabilityScore}%` : '—';
    $('stat-stability-sub').textContent = res.stabilityLabel;
    $('stat-endurance').textContent = res.enduranceLabel;
    $('stat-endurance-sub').textContent = res.enduranceSub;
    $('res-interpretation').textContent = buildInterpretation(res);

    $('col-breakdown').innerHTML = res.colStats
      .map(
        (c) => `
        <div class="col-chip">
          <span style="color: var(--text-muted)">K${c.col}</span>
          <strong>${c.correct}</strong>
          ${c.wrong > 0 ? `<span class="err-count">-${c.wrong}</span>` : ''}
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
    const colText = styles.getPropertyValue('--text-muted').trim() || '#686259';
    const colFg = styles.getPropertyValue('--text').trim() || '#1c1917';
    const colGrid = styles.getPropertyValue('--border').trim() || '#e4ddd0';
    const colLine = styles.getPropertyValue('--primary').trim() || '#0f6b5e';
    const colErr = styles.getPropertyValue('--error').trim() || '#dc2626';
    const colCard = styles.getPropertyValue('--surface').trim() || '#ffffff';

    const parentWidth = canvas.parentElement.clientWidth || 560;
    const minWidth = Math.max(parentWidth, res.colStats.length * 48);
    const height = 220;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = minWidth * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${minWidth}px`;
    canvas.style.height = `${height}px`;

    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, minWidth, height);

    const padL = 36, padR = 20, padT = 22, padB = 32;
    const plotW = minWidth - padL - padR;
    const plotH = height - padT - padB;
    const stats = res.colStats;
    const yMax = Math.ceil(Math.max(5, ...stats.map((s) => s.answered)) / 5) * 5;

    ctx.font = '12px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';

    for (let i = 0; i <= 4; i++) {
      const val = Math.round((yMax / 4) * i);
      const y = padT + plotH - (val / yMax) * plotH;
      ctx.strokeStyle = colGrid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(minWidth - padR, y);
      ctx.stroke();

      ctx.fillStyle = colText;
      ctx.fillText(String(val), padL - 8, y);
    }

    if (stats.length === 0) return;

    const xFor = (i) => (stats.length === 1 ? padL + plotW / 2 : padL + (i / (stats.length - 1)) * plotW);
    const yFor = (v) => padT + plotH - (v / yMax) * plotH;

    // Average line
    const avgY = yFor(res.avgPerCol);
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = colText;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(padL, avgY);
    ctx.lineTo(minWidth - padR, avgY);
    ctx.stroke();
    ctx.restore();

    // Total answered dashed line
    if (stats.length > 1) {
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = colText;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      stats.forEach((s, i) => {
        if (i === 0) ctx.moveTo(xFor(i), yFor(s.answered));
        else ctx.lineTo(xFor(i), yFor(s.answered));
      });
      ctx.stroke();
      ctx.restore();
    }

    // Area fill
    if (stats.length > 1) {
      ctx.save();
      ctx.beginPath();
      stats.forEach((s, i) => {
        if (i === 0) ctx.moveTo(xFor(i), yFor(s.correct));
        else ctx.lineTo(xFor(i), yFor(s.correct));
      });
      ctx.lineTo(xFor(stats.length - 1), padT + plotH);
      ctx.lineTo(xFor(0), padT + plotH);
      ctx.closePath();
      ctx.fillStyle = colLine;
      ctx.globalAlpha = 0.1;
      ctx.fill();
      ctx.restore();
    }

    // Main curve
    ctx.strokeStyle = colLine;
    ctx.lineWidth = 2.5;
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
      ctx.arc(x, y, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = colCard;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = colLine;
      ctx.stroke();

      if (s.wrong > 0) {
        ctx.beginPath();
        ctx.arc(x, yFor(s.answered), 3.5, 0, Math.PI * 2);
        ctx.fillStyle = colErr;
        ctx.fill();
      }

      ctx.fillStyle = colFg;
      ctx.textBaseline = 'bottom';
      ctx.fillText(String(s.correct), x, y - 8);

      ctx.fillStyle = colText;
      ctx.textBaseline = 'top';
      ctx.fillText(`K${s.col}`, x, padT + plotH + 10);
    });
  }

  // ---------- History Modal ----------
  function renderHistoryModal() {
    const items = getHistory();
    if (items.length === 0) {
      historyList.innerHTML = '<div class="empty-state">Belum ada riwayat latihan tersimpan.</div>';
      return;
    }
    historyList.innerHTML = items
      .map(
        (item) => `
        <div class="history-item">
          <div>
            <div style="font-size: 13.5px; font-weight: 600;">
              ${item.mode === 'kraepelin' ? 'Kraepelin ↑' : 'Pauli ↓'}
              <span style="font-weight: 400; color: var(--text-muted)">• ${item.cols} kol × ${item.duration}d</span>
            </div>
            <div style="font-size: 12px; color: var(--text-muted); margin-top: 2px;">${item.date}</div>
          </div>
          <div class="mono" style="text-align: right;">
            <div style="font-size: 14.5px; font-weight: 700;">${item.avg}/kol</div>
            <div style="font-size: 12px; color: var(--text-muted);">${item.accuracy}% (${item.correct}/${item.total})</div>
          </div>
        </div>
      `
      )
      .join('');
  }

  // ---------- Events ----------
  document.querySelectorAll('.mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      config.mode = btn.dataset.mode;
      renderSetupState();
    });
  });

  document.querySelectorAll('#duration-group .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      config.duration = Number(btn.dataset.duration);
      renderSetupState();
    });
  });

  document.querySelectorAll('#columns-group .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      config.columns = Number(btn.dataset.columns);
      renderSetupState();
    });
  });

  toggleFeedback.addEventListener('change', () => {
    config.instantFeedback = toggleFeedback.checked;
  });

  btnSoundToggle.addEventListener('click', () => {
    config.soundEnabled = !config.soundEnabled;
    renderSetupState();
  });

  btnThemeToggle.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme');
    applyTheme(current === 'dark' ? 'light' : 'dark');
  });

  $('btn-start').addEventListener('click', startTest);
  $('btn-pause').addEventListener('click', togglePause);
  $('btn-resume').addEventListener('click', togglePause);
  $('btn-quit-setup').addEventListener('click', () => {
    stopTimerLoop();
    session = null;
    showView('setup');
  });
  $('btn-finish-early').addEventListener('click', finishTest);
  $('btn-retry').addEventListener('click', startTest);
  $('btn-back-setup').addEventListener('click', () => showView('setup'));

  document.querySelectorAll('#numpad [data-digit]').forEach((btn) => {
    btn.addEventListener('click', () => submitDigit(Number(btn.dataset.digit)));
  });
  $('btn-backspace').addEventListener('click', undoLastAnswer);
  $('btn-next-col-manual').addEventListener('click', () => advanceColumn(true));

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
        undoLastAnswer();
      }
    } else if (!viewSetup.classList.contains('hidden') && e.key === 'Enter') {
      if (document.activeElement === document.body) {
        e.preventDefault();
        startTest();
      }
    }
  });

  btnHistoryToggle.addEventListener('click', () => {
    renderHistoryModal();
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
    renderHistoryModal();
  });

  window.addEventListener('resize', () => {
    if (lastResult && !viewResults.classList.contains('hidden')) {
      drawResultChart(lastResult);
    }
  });

  // ---------- Init ----------
  initTheme();
  renderSetupState();
  updateHistoryBadge();
})();
