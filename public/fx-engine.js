/* ============================================================================
 * SugboLingo Visual & Sound FX Engine (window.SugboFX)
 * - Rich Procedural Web Audio Synthesizer (zero external audio files, 100% offline)
 * - Zero-GC Pre-Allocated Canvas2D Particle & Confetti Ring Buffer
 * - Compositor-Only Floating Popups (+XP, Combo, Streak), Screen Flash & Shake
 * - Respects user soundEnabled setting and prefers-reduced-motion
 * ============================================================================ */
(function () {
  const MAX_PARTICLES = 220;
  const PALETTE = [
    "#58cc02",
    "#1cb0f6",
    "#ffc800",
    "#ff9600",
    "#a855f7",
    "#f43f5e",
    "#14b8a6",
  ];

  let audioCtx = null;
  let masterOut = null;
  let sfxBus = null;
  let soundCheckFn = () => true;

  let canvas = null;
  let ctx = null;
  let rafId = null;
  let lastTs = 0;
  let activeCount = 0;
  let cursor = 0;
  let reducedMotion = false;

  // Pre-allocated zero-GC ring buffer
  const pool = Array.from({ length: MAX_PARTICLES }, () => ({
    alive: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    gravity: 0,
    size: 6,
    color: "#58cc02",
    alpha: 1,
    life: 0,
    maxLife: 0.7,
    rot: 0,
    vrot: 0,
    shape: 0, // 0=circle, 1=rect, 2=star, 3=ring
  }));

  function ensureReducedMotion() {
    try {
      reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch (_) {
      reducedMotion = false;
    }
  }

  function ensureAudio() {
    if (!soundCheckFn()) return null;
    try {
      if (!audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        audioCtx = new AC();
        // Master output chain: unity bus -> transparent limiter -> -0.5 dBFS ceiling (loud & zero clipping)
        const masterBus = audioCtx.createGain();
        masterBus.gain.setValueAtTime(1.0, audioCtx.currentTime);
        const ceilingGain = audioCtx.createGain();
        ceilingGain.gain.setValueAtTime(0.94, audioCtx.currentTime);
        if (typeof audioCtx.createDynamicsCompressor === "function") {
          const comp = audioCtx.createDynamicsCompressor();
          comp.threshold.setValueAtTime(-9, audioCtx.currentTime);
          comp.knee.setValueAtTime(5, audioCtx.currentTime);
          comp.ratio.setValueAtTime(16, audioCtx.currentTime);
          comp.attack.setValueAtTime(0.001, audioCtx.currentTime);
          comp.release.setValueAtTime(0.08, audioCtx.currentTime);
          masterBus.connect(comp);
          comp.connect(ceilingGain);
          ceilingGain.connect(audioCtx.destination);
        } else {
          masterBus.connect(ceilingGain);
          ceilingGain.connect(audioCtx.destination);
        }
        masterOut = masterBus;
        sfxBus = audioCtx.createGain();
        sfxBus.gain.setValueAtTime(4.2, audioCtx.currentTime);
        sfxBus.connect(masterOut);
      }
      if (audioCtx.state === "suspended") {
        audioCtx.resume().catch(() => {});
      }
      return audioCtx;
    } catch (_) {
      return null;
    }
  }

  function tone(ac, type, freqStart, freqEnd, startOffset, duration, vol) {
    const dest = sfxBus || ac.destination;
    const now = ac.currentTime + startOffset;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd && freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + duration + 0.015);
  }

  function noiseBurst(ac, startOffset, duration, vol, filterFreq) {
    const dest = sfxBus || ac.destination;
    const bufferSize = Math.max(1, Math.floor(ac.sampleRate * duration));
    const buffer = ac.createBuffer(1, bufferSize, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }
    const src = ac.createBufferSource();
    src.buffer = buffer;
    const filter = ac.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(filterFreq || 1200, ac.currentTime + startOffset);
    filter.Q.setValueAtTime(1.2, ac.currentTime + startOffset);
    const gain = ac.createGain();
    gain.gain.setValueAtTime(vol * 1.4, ac.currentTime + startOffset);
    gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + startOffset + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(ac.currentTime + startOffset);
  }

  // ---- SOUND EFFECTS (Normalized for crisp audibility at 50% device volume) ----
  function click() {
    const ac = ensureAudio();
    if (!ac) return;
    const jitter = 0.96 + Math.random() * 0.08;
    tone(ac, "triangle", 640 * jitter, 420 * jitter, 0, 0.055, 0.42);
  }

  function pop(stepIndex) {
    const ac = ensureAudio();
    if (!ac) return;
    const scale = [440, 493.88, 523.25, 587.33, 659.25, 783.99, 880, 987.77, 1046.5];
    const idx = Math.max(0, Math.min(scale.length - 1, Number(stepIndex) || 0));
    const freq = scale[idx];
    tone(ac, "sine", freq * 0.92, freq * 1.06, 0, 0.13, 0.3);
    tone(ac, "triangle", freq * 1.5, freq * 1.5, 0.015, 0.09, 0.115);
  }

  function tileSlide() {
    const ac = ensureAudio();
    if (!ac) return;
    const jitter = 0.94 + Math.random() * 0.12;
    tone(ac, "sine", 340 * jitter, 230 * jitter, 0, 0.032, 0.055);
    noiseBurst(ac, 0, 0.022, 0.024, 720 * jitter);
  }

  function tileTap() {
    const ac = ensureAudio();
    if (!ac) return;
    const jitter = 0.96 + Math.random() * 0.08;
    tone(ac, "sine", 420 * jitter, 325 * jitter, 0, 0.04, 0.072);
  }

  function correct(combo) {
    const ac = ensureAudio();
    if (!ac) return;
    const boost = Math.min(8, Math.max(0, (Number(combo) || 1) - 1));
    const semitone = Math.pow(2, boost / 24);
    const root = 523.25 * semitone;
    tone(ac, "triangle", root, root, 0, 0.16, 0.17);
    tone(ac, "triangle", root * 1.2599, root * 1.2599, 0.065, 0.22, 0.18);
    tone(ac, "sine", root * 1.4983, root * 1.4983, 0.12, 0.2, 0.1);
  }

  function wrong() {
    const ac = ensureAudio();
    if (!ac) return;
    tone(ac, "sawtooth", 215, 160, 0, 0.16, 0.18);
    tone(ac, "triangle", 155, 118, 0.085, 0.19, 0.2);
  }

  function comboMilestone(streak) {
    const ac = ensureAudio();
    if (!ac) return;
    const notes = streak >= 10
      ? [587.33, 739.99, 880, 1174.66]
      : streak >= 5
      ? [523.25, 659.25, 783.99, 1046.5]
      : [493.88, 622.25, 739.99];
    notes.forEach((f, i) => {
      tone(ac, "triangle", f, f * 1.01, i * 0.055, 0.24, 0.145);
    });
  }

  function tick(urgent) {
    const ac = ensureAudio();
    if (!ac) return;
    tone(ac, "sine", urgent ? 1020 : 760, urgent ? 880 : 680, 0, 0.05, urgent ? 0.4 : 0.34);
  }

  function whoosh() {
    const ac = ensureAudio();
    if (!ac) return;
    noiseBurst(ac, 0, 0.15, 1.65, 1400);
  }

  function splash() {
    const ac = ensureAudio();
    if (!ac) return;
    [523.25, 659.25, 783.99, 987.77, 1046.5].forEach((f, i) => {
      tone(ac, "sine", f, f, i * 0.04, 0.22, 0.11);
    });
  }

  function laser() {
    const ac = ensureAudio();
    if (!ac) return;
    tone(ac, "triangle", 980, 340, 0, 0.14, 0.26);
    tone(ac, "sine", 1320, 660, 0.03, 0.12, 0.16);
  }

  function fanfare() {
    const ac = ensureAudio();
    if (!ac) return;
    const melody = [
      { f: 523.25, t: 0, d: 0.22 },
      { f: 659.25, t: 0.09, d: 0.22 },
      { f: 783.99, t: 0.18, d: 0.24 },
      { f: 1046.5, t: 0.28, d: 0.45 },
      { f: 783.99, t: 0.28, d: 0.42 },
      { f: 1318.5, t: 0.36, d: 0.48 },
    ];
    melody.forEach((n) => tone(ac, "triangle", n.f, n.f, n.t, n.d, 0.135));
  }

  function gameOver() {
    const ac = ensureAudio();
    if (!ac) return;
    const notes = [392.0, 349.23, 311.13, 261.63];
    notes.forEach((f, i) => {
      tone(ac, "triangle", f, f * 0.96, i * 0.13, 0.28, 0.155);
    });
  }

  // ---- CANVAS2D POOLED PARTICLE SYSTEM ----
  let canvasResizeBound = false;
  let canvasResizeTimer = null;

  function ensureCanvas() {
    if (canvas && ctx) return true;
    canvas = document.getElementById("fxCanvasOverlay");
    if (!canvas) {
      canvas = document.createElement("canvas");
      canvas.id = "fxCanvasOverlay";
      canvas.setAttribute("aria-hidden", "true");
      canvas.style.cssText =
        "position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:80;";
      document.body.appendChild(canvas);
    }
    ctx = canvas.getContext("2d");
    resizeCanvas();
    if (!canvasResizeBound) {
      canvasResizeBound = true;
      window.addEventListener("resize", () => {
        clearTimeout(canvasResizeTimer);
        canvasResizeTimer = setTimeout(resizeCanvas, 120);
      }, { passive: true });
    }
    return Boolean(ctx);
  }

  function resizeCanvas() {
    if (!canvas || !ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = Math.max(1, Math.floor(w * dpr));
    canvas.height = Math.max(1, Math.floor(h * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function spawnParticle(x, y, vx, vy, gravity, size, color, maxLife, shape) {
    const p = pool[cursor];
    cursor = (cursor + 1) % MAX_PARTICLES;
    if (!p.alive) activeCount++;
    p.alive = true;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.gravity = gravity;
    p.size = size;
    p.color = color;
    p.alpha = 1;
    p.life = 0;
    p.maxLife = maxLife;
    p.rot = Math.random() * Math.PI * 2;
    p.vrot = (Math.random() - 0.5) * 10;
    p.shape = shape;
  }

  function startLoop() {
    if (rafId !== null) return;
    lastTs = performance.now();
    rafId = requestAnimationFrame(tickParticles);
  }

  function drawStar(c, r) {
    c.beginPath();
    for (let i = 0; i < 5; i++) {
      const a1 = (i * 2 * Math.PI) / 5 - Math.PI / 2;
      const a2 = a1 + Math.PI / 5;
      if (i === 0) c.moveTo(Math.cos(a1) * r, Math.sin(a1) * r);
      else c.lineTo(Math.cos(a1) * r, Math.sin(a1) * r);
      c.lineTo(Math.cos(a2) * (r * 0.45), Math.sin(a2) * (r * 0.45));
    }
    c.closePath();
    c.fill();
  }

  function tickParticles(ts) {
    const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
    lastTs = ts;
    if (!ctx || !canvas) {
      rafId = null;
      return;
    }
    const w = window.innerWidth;
    const h = window.innerHeight;
    ctx.clearRect(0, 0, w, h);

    let remaining = 0;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = pool[i];
      if (!p.alive) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.alive = false;
        continue;
      }
      remaining++;
      const t = p.life / p.maxLife;
      p.vy += p.gravity * dt;
      p.vx *= Math.pow(0.96, dt * 60);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;
      p.alpha = t < 0.7 ? 1 : Math.max(0, (1 - t) / 0.3);

      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.strokeStyle = p.color;

      if (p.shape === 0) {
        ctx.beginPath();
        ctx.arc(0, 0, p.size * (1 - t * 0.35), 0, Math.PI * 2);
        ctx.fill();
      } else if (p.shape === 1) {
        ctx.fillRect(-p.size, -p.size * 0.55, p.size * 2, p.size * 1.1);
      } else if (p.shape === 2) {
        drawStar(ctx, p.size * (1 - t * 0.2));
      } else {
        ctx.lineWidth = Math.max(1.5, 3 * (1 - t));
        ctx.beginPath();
        ctx.arc(0, 0, p.size + t * 38, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    activeCount = remaining;
    if (remaining > 0) {
      rafId = requestAnimationFrame(tickParticles);
    } else {
      ctx.clearRect(0, 0, w, h);
      rafId = null;
    }
  }

  function getPointFromTarget(target) {
    if (target && typeof target.getBoundingClientRect === "function") {
      const r = target.getBoundingClientRect();
      if (r.width > 0 || r.height > 0) {
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      }
    }
    return { x: window.innerWidth / 2, y: window.innerHeight * 0.38 };
  }

  function burst(xOrEl, yOrColor, colorOrCount, countOpt) {
    ensureReducedMotion();
    if (reducedMotion || !ensureCanvas()) return;
    let x, y, color, count;
    if (typeof xOrEl === "number") {
      x = xOrEl;
      y = typeof yOrColor === "number" ? yOrColor : window.innerHeight * 0.4;
      color = typeof colorOrCount === "string" ? colorOrCount : null;
      count = typeof countOpt === "number" ? countOpt : 18;
    } else {
      const pt = getPointFromTarget(xOrEl);
      x = pt.x;
      y = pt.y;
      color = typeof yOrColor === "string" ? yOrColor : null;
      count = typeof colorOrCount === "number" ? colorOrCount : 18;
    }

    // Expanding shockwave ring
    spawnParticle(x, y, 0, 0, 0, 10, color || "#58cc02", 0.38, 3);

    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const speed = 95 + Math.random() * 210;
      const c = color || PALETTE[i % PALETTE.length];
      const shape = i % 3 === 0 ? 2 : i % 2;
      spawnParticle(
        x,
        y,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed - 65,
        420,
        4 + Math.random() * 4.5,
        c,
        0.5 + Math.random() * 0.35,
        shape
      );
    }
    startLoop();
  }

  function confetti(count) {
    ensureReducedMotion();
    if (reducedMotion || !ensureCanvas()) return;
    const n = Math.min(110, count || 72);
    const w = window.innerWidth;
    for (let i = 0; i < n; i++) {
      const fromLeft = i % 2 === 0;
      const x = fromLeft ? w * (0.1 + Math.random() * 0.35) : w * (0.55 + Math.random() * 0.35);
      const y = -12 - Math.random() * 40;
      const vx = (Math.random() - 0.5) * 240;
      const vy = 80 + Math.random() * 220;
      const c = PALETTE[i % PALETTE.length];
      spawnParticle(x, y, vx, vy, 280, 4.5 + Math.random() * 4, c, 1.35 + Math.random() * 0.85, i % 4 === 0 ? 2 : 1);
    }
    startLoop();
  }

  function floatingText(targetOrX, yOrText, textOrColor, colorOpt) {
    ensureReducedMotion();
    if (reducedMotion) return;
    let x, y, text, color;
    if (typeof targetOrX === "number") {
      x = targetOrX;
      y = yOrText;
      text = textOrColor;
      color = colorOpt || "#58cc02";
    } else {
      const pt = getPointFromTarget(targetOrX);
      x = pt.x;
      y = pt.y - 12;
      text = yOrText;
      color = textOrColor || "#58cc02";
    }
    const el = document.createElement("div");
    el.className = "fx-float-label";
    el.textContent = text;
    el.style.left = `${Math.round(x)}px`;
    el.style.top = `${Math.round(y)}px`;
    el.style.color = color;
    document.body.appendChild(el);
    setTimeout(() => {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 860);
  }

  function screenFlash(kind) {
    ensureReducedMotion();
    if (reducedMotion) return;
    let overlay = document.getElementById("fxFlashOverlay");
    if (!overlay) {
      overlay = document.createElement("div");
      overlay.id = "fxFlashOverlay";
      overlay.setAttribute("aria-hidden", "true");
      document.body.appendChild(overlay);
    }
    overlay.className = kind === "danger" ? "fx-flash-danger" : "fx-flash-success";
    void overlay.offsetWidth;
    overlay.classList.add("fx-flash-active");
    clearTimeout(overlay._t);
    overlay._t = setTimeout(() => {
      overlay.classList.remove("fx-flash-active");
    }, 260);
  }

  function shake(el) {
    ensureReducedMotion();
    if (reducedMotion || !el) return;
    el.classList.remove("fx-shake-pop");
    void el.offsetWidth;
    el.classList.add("fx-shake-pop");
    clearTimeout(el._shakeT);
    el._shakeT = setTimeout(() => el.classList.remove("fx-shake-pop"), 380);
  }

  function pulse(el) {
    ensureReducedMotion();
    if (reducedMotion || !el) return;
    el.classList.remove("fx-pulse-pop");
    void el.offsetWidth;
    el.classList.add("fx-pulse-pop");
    clearTimeout(el._pulseT);
    el._pulseT = setTimeout(() => el.classList.remove("fx-pulse-pop"), 320);
  }

  // =========================================================================
  // PROCEDURAL 10-TRACK GAME BACKGROUND MUSIC SEQUENCER (100% OFFLINE)
  // Each of the 8 mini-games has its own unique tempo, key, scale, timbres,
  // melody motif, bassline, chords, and percussion groove.
  // =========================================================================
  // Always follow the app-wide sound toggle so music is never stuck muted with no separate music toggle
  let musicEnabled = true;

  const MUSIC_TRACKS = {
    falling_words: {
      id: "falling_words",
      title: "Neon Cloud Drop",
      mood: "Arcade Synthwave",
      bpm: 132,
      stepsPerBeat: 2,
      filterHz: 1850,
      leadWave: "square",
      bassWave: "triangle",
      chordWave: "sine",
      leadGain: 0.046,
      bassGain: 0.082,
      chordGain: 0.032,
      lead: [72, 75, 79, 75, 82, 79, 75, 72, 74, 77, 82, 77, 79, 75, 74, 72],
      bass: [48, null, 48, 48, 46, null, 46, 46, 44, null, 44, 44, 43, null, 46, 43],
      chords: [[60, 63, 67], null, null, null, [58, 62, 65], null, null, null, [56, 60, 63], null, null, null, [55, 58, 62], null, null, null],
      perc: ["K", "H", "S", "H", "K", "H", "S", "H", "K", "H", "S", "H", "K", "K", "S", "H"],
    },
    crossword: {
      id: "crossword",
      title: "Cebuano Café Lo-Fi",
      mood: "Cozy Puzzle Rhodes",
      bpm: 86,
      stepsPerBeat: 2,
      filterHz: 1200,
      leadWave: "sine",
      bassWave: "triangle",
      chordWave: "triangle",
      leadGain: 0.062,
      bassGain: 0.072,
      chordGain: 0.04,
      lead: [72, null, 74, 76, null, 72, 69, null, 70, null, 72, 74, null, 69, 67, null],
      bass: [53, null, null, 57, 50, null, null, 53, 43, null, null, 50, 48, null, 55, null],
      chords: [[65, 69, 72, 76], null, null, null, [62, 65, 69, 72], null, null, null, [62, 65, 67, 70], null, null, null, [60, 64, 67, 70], null, null, null],
      perc: ["K", "", "R", "", "", "K", "R", "H", "K", "", "R", "", "", "K", "R", ""],
    },
    word_search: {
      id: "word_search",
      title: "Secret Garden Kalimba",
      mood: "Curious Marimba",
      bpm: 96,
      stepsPerBeat: 2,
      filterHz: 1500,
      leadWave: "triangle",
      bassWave: "sine",
      chordWave: "sine",
      leadGain: 0.068,
      bassGain: 0.072,
      chordGain: 0.03,
      lead: [74, 77, 81, null, 79, 77, 74, null, 76, 79, 83, null, 81, 79, 76, 74],
      bass: [50, null, 57, null, 50, null, 55, null, 48, null, 55, null, 50, null, 57, null],
      chords: [[62, 65, 69], null, null, null, [62, 67, 71], null, null, null, [60, 64, 67], null, null, null, [62, 65, 69], null, null, null],
      perc: ["R", "", "H", "R", "", "", "H", "", "R", "", "H", "R", "", "R", "H", ""],
    },
    memory_flip: {
      id: "memory_flip",
      title: "Carillon Music Box",
      mood: "Playful Waltz",
      bpm: 104,
      stepsPerBeat: 2,
      filterHz: 2100,
      leadWave: "sine",
      bassWave: "triangle",
      chordWave: "sine",
      leadGain: 0.065,
      bassGain: 0.07,
      chordGain: 0.034,
      lead: [79, 83, 86, 83, 81, 79, 76, 79, 83, 81, 78, 74],
      bass: [55, null, 62, 55, null, 62, 52, null, 59, 50, null, 57],
      chords: [[67, 71, 74], null, [67, 71], null, [67, 71], null, [64, 67, 71], null, [64, 67], [62, 66, 69], null, [62, 66]],
      perc: ["K", "", "H", "", "H", "", "K", "", "H", "", "R", ""],
    },
    scramble: {
      id: "scramble",
      title: "Bouncy Toy-Box Groove",
      mood: "Upbeat Wordplay",
      bpm: 118,
      stepsPerBeat: 2,
      filterHz: 1750,
      leadWave: "triangle",
      bassWave: "square",
      chordWave: "triangle",
      leadGain: 0.068,
      bassGain: 0.04,
      chordGain: 0.032,
      lead: [70, 74, null, 77, 79, 77, 74, null, 75, 79, null, 82, 81, 77, 74, 70],
      bass: [46, 58, 46, null, 53, 46, 50, 53, 51, 63, 51, null, 53, 48, 53, 46],
      chords: [[58, 62, 65], null, null, null, [58, 62, 65], null, null, null, [63, 67, 70], null, null, null, [60, 65, 69], null, null, null],
      perc: ["K", "H", "S", "H", "K", "R", "S", "H", "K", "H", "S", "H", "K", "S", "R", "H"],
    },
    speed_blitz: {
      id: "speed_blitz",
      title: "Turbo Chiptune Rush",
      mood: "High-Energy 8-Bit",
      bpm: 152,
      stepsPerBeat: 2,
      filterHz: 2200,
      leadWave: "square",
      bassWave: "square",
      chordWave: "triangle",
      leadGain: 0.044,
      bassGain: 0.042,
      chordGain: 0.03,
      lead: [69, 72, 76, 81, 79, 76, 72, 76, 74, 77, 81, 84, 83, 79, 76, 74],
      bass: [45, 45, 57, 45, 43, 43, 55, 43, 41, 41, 53, 41, 40, 40, 52, 43],
      chords: [[69, 72, 76], null, null, null, [67, 71, 74], null, null, null, [65, 69, 72], null, null, null, [64, 68, 71], null, null, null],
      perc: ["K", "H", "S", "H", "K", "K", "S", "H", "K", "H", "S", "H", "K", "S", "S", "H"],
    },
    true_false: {
      id: "true_false",
      title: "Quiz Show Funk",
      mood: "Snappy Reflex Funk",
      bpm: 124,
      stepsPerBeat: 2,
      filterHz: 1650,
      leadWave: "sawtooth",
      bassWave: "triangle",
      chordWave: "square",
      leadGain: 0.04,
      bassGain: 0.086,
      chordGain: 0.026,
      lead: [76, null, 79, 76, null, 74, 71, null, 76, 78, 79, null, 81, 79, 74, null],
      bass: [40, null, 40, 43, 45, null, 47, 45, 40, null, 40, 43, 47, 45, 43, 42],
      chords: [[64, 67, 71], null, null, [64, 67, 71], null, null, [62, 66, 69], null, [64, 67, 71], null, null, [64, 67, 71], null, [66, 69, 73], null, null],
      perc: ["K", "H", "S", "H", "K", "H", "S", "K", "K", "H", "S", "H", "K", "R", "S", "H"],
    },
    sentence_builder: {
      id: "sentence_builder",
      title: "Island Guitar Breeze",
      mood: "Sunny Acoustic Flow",
      bpm: 108,
      stepsPerBeat: 2,
      filterHz: 1600,
      leadWave: "triangle",
      bassWave: "triangle",
      chordWave: "sine",
      leadGain: 0.065,
      bassGain: 0.075,
      chordGain: 0.036,
      lead: [72, 76, 79, null, 74, 79, 83, null, 72, 76, 81, null, 77, 76, 74, 72],
      bass: [48, null, 55, null, 43, null, 50, null, 45, null, 52, null, 41, null, 48, 43],
      chords: [[60, 64, 67], null, [60, 64], null, [59, 62, 67], null, [59, 62], null, [57, 60, 64], null, [57, 60], null, [53, 57, 60], null, [55, 59, 62], null],
      perc: ["K", "H", "R", "H", "K", "H", "R", "H", "K", "H", "R", "H", "K", "H", "R", "H"],
    },
    archipelago_voyage: {
      id: "archipelago_voyage",
      title: "Visayan Sea Breeze",
      mood: "Serene Island Acoustic",
      bpm: 78,
      stepsPerBeat: 2,
      filterHz: 1250,
      leadWave: "sine",
      bassWave: "sine",
      chordWave: "triangle",
      leadGain: 0.036,
      bassGain: 0.048,
      chordGain: 0.022,
      lead: [67, null, 71, 74, null, 76, 74, null, 71, null, 69, 67, null, 69, 71, null],
      bass: [43, null, null, null, 48, null, null, null, 45, null, null, null, 50, null, null, null],
      chords: [[55, 59, 62], null, null, null, [60, 64, 67], null, null, null, [57, 60, 64], null, null, null, [57, 62, 66], null, null, null],
      perc: ["", "", "", "H", "", "", "", "", "", "", "", "H", "", "", "", ""],
    },
    lesson_focus: {
      id: "lesson_focus",
      title: "Island Study Groove",
      mood: "Subtle Cozy Game Loop",
      bpm: 96,
      stepsPerBeat: 2,
      filterHz: 1180,
      leadWave: "triangle",
      bassWave: "sine",
      chordWave: "sine",
      leadGain: 0.032,
      bassGain: 0.042,
      chordGain: 0.02,
      lead: [72, null, 76, 79, null, 76, 74, null, 72, null, 74, 76, null, 74, 72, null],
      bass: [48, null, null, 55, 45, null, null, 52, 41, null, null, 48, 43, null, 50, null],
      chords: [[60, 64, 67], null, null, null, [57, 60, 64], null, null, null, [53, 57, 60], null, null, null, [55, 59, 62], null, null, null],
      perc: ["", "", "H", "", "R", "", "H", "", "", "", "H", "", "R", "", "H", ""],
    },
    pirate_raid: {
      id: "pirate_raid",
      title: "Dreadnought Siege",
      mood: "Menacing Pirate Boss Battle",
      bpm: 124,
      stepsPerBeat: 2,
      filterHz: 1180,
      filterQ: 2.1,
      noBarLift: true,
      detuneLead: true,
      leadWave: "sawtooth",
      bassWave: "sawtooth",
      chordWave: "sawtooth",
      leadGain: 0.052,
      bassGain: 0.088,
      chordGain: 0.036,
      subGain: 0.085,
      // D Locrian / Phrygian + Harmonic Minor with sinister tritone (Ab = 56) & b2 (Eb = 51)
      lead:    [50, null, 51, 50, 56, null, 55, 51, 50, null, 53, 56, 55, 51, 49, 50],
      altLead: [50, 51, 56, null, 57, 56, 53, 51, 56, null, 55, 53, 51, 49, 44, 49],
      bass:    [38, 38, 38, null, 44, 38, 43, 38, 39, 39, 39, null, 44, 43, 37, 38],
      subBass: [26, null, null, null, 32, null, null, null, 27, null, null, null, 31, null, 25, null],
      chords: [
        [50, 56, 62], null, null, [50, 51, 56],
        [50, 56, 58], null, null, null,
        [51, 55, 58], null, null, [49, 55, 58],
        [49, 52, 56], null, [49, 55, 61], null,
      ],
      perc: ["T", "T", "K", "M", "T", "K", "S", "T", "T", "T", "K", "M", "T", "S", "T", "S"],
    },
    pirate_victory: {
      id: "pirate_victory",
      title: "Sinulog Fiesta Victory",
      mood: "Festive Island Celebration",
      bpm: 130,
      stepsPerBeat: 2,
      filterHz: 2450,
      leadWave: "triangle",
      bassWave: "triangle",
      chordWave: "sine",
      leadGain: 0.068,
      bassGain: 0.072,
      chordGain: 0.038,
      lead:    [72, 76, 79, null, 84, 83, 79, 76, 77, 81, 84, null, 83, 79, 86, 84],
      altLead: [84, null, 83, 79, 81, 84, 88, null, 86, 84, 83, 81, 79, 83, 86, 84],
      bass:    [48, null, 55, null, 48, 52, 55, null, 41, null, 48, null, 43, 47, 50, 55],
      chords: [
        [60, 64, 67], null, [64, 67, 72], null,
        [60, 64, 67], null, [64, 67, 72], null,
        [65, 69, 72], null, [65, 69, 72], null,
        [67, 71, 74], null, [67, 71, 74], null,
      ],
      perc: ["K", "H", "R", "H", "K", "H", "S", "R", "K", "H", "R", "H", "K", "R", "S", "H"],
    },
    tropical_voyage: {
      id: "tropical_voyage",
      title: "Visayan Lagoon Breeze",
      mood: "Sunny Tropical Steel-Pan & Marimba",
      bpm: 108,
      stepsPerBeat: 2,
      filterHz: 2350,
      tropicalShimmer: true,
      leadWave: "triangle",
      bassWave: "sine",
      chordWave: "triangle",
      leadGain: 0.064,
      bassGain: 0.082,
      chordGain: 0.036,
      // Sunny G major syncopated calypso / island steel-pan melody
      lead:    [79, null, 83, 86, null, 83, 81, 79, 76, null, 79, 84, null, 83, 81, null],
      altLead: [86, null, 83, 81, 79, null, 83, 86, 88, null, 84, 83, 81, 79, 78, null],
      bass:    [43, null, null, 50, null, 47, 50, null, 48, null, null, 55, 50, null, 45, 50],
      chords: [
        [67, 71, 74], null, null, [67, 71, 74],
        null, null, [64, 67, 71], null,
        [60, 64, 67, 71], null, null, [60, 64, 67],
        [62, 66, 69, 72], null, [62, 66, 69], null,
      ],
      perc: ["K", "H", "R", "H", "", "R", "K", "H", "K", "H", "R", "H", "K", "R", "H", "R"],
    },
    lesson_festive: {
      id: "lesson_festive",
      title: "Sinulog Streak Fiesta",
      mood: "Festive Torchlight Celebration",
      bpm: 136,
      stepsPerBeat: 2,
      filterHz: 2650,
      tropicalShimmer: true,
      leadWave: "triangle",
      bassWave: "triangle",
      chordWave: "sine",
      leadGain: 0.072,
      bassGain: 0.076,
      chordGain: 0.042,
      // Joyful D major Sinulog fiesta fanfare melody
      lead:    [74, 78, 81, null, 86, 85, 81, 78, 79, 83, 86, null, 85, 81, 88, 86],
      altLead: [86, 88, 90, null, 86, 85, 81, 83, 86, null, 85, 83, 81, 85, 88, 86],
      bass:    [50, null, 57, null, 50, 54, 57, null, 43, null, 50, null, 45, 49, 52, 57],
      chords: [
        [62, 66, 69], null, [66, 69, 74], null,
        [62, 66, 69], null, [66, 69, 74], null,
        [67, 71, 74], null, [67, 71, 74], null,
        [69, 73, 76], null, [69, 73, 76], null,
      ],
      perc: ["K", "H", "R", "H", "K", "R", "S", "H", "K", "H", "R", "H", "K", "R", "S", "R"],
    },
  };

  let desiredMusicId = null;
  let activeMusicId = null;
  let musicPaused = false;
  let musicTimer = null;
  let musicBus = null;
  let musicFilter = null;
  let musicStepIdx = 0;
  let musicBarCount = 0;
  let musicNextTime = 0;
  let noiseBufCache = null;

  // =========================================================================
  // MARITIME SFX & PROCEDURAL OCEAN + SEAGULL AMBIENCE
  // =========================================================================
  let oceanWanted = false;
  let oceanActive = false;
  let oceanNodes = null;
  let oceanBufCache = null;
  let sailBufCache = null;
  let gullTimeout = null;
  let ambienceEnabled = true;

  function getOceanSurfBuffer(ac) {
    if (oceanBufCache && oceanBufCache.sampleRate === ac.sampleRate) return oceanBufCache;
    const len = ac.sampleRate * 3;
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const ch = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      ch[i] = (b0 + b1 + b2 + white * 0.015) * 0.55;
    }
    oceanBufCache = buf;
    return buf;
  }

  function getSailWaveBuffer(ac, duration) {
    const sampleRate = ac.sampleRate || 44100;
    if (sailBufCache && sailBufCache.sampleRate === sampleRate) return sailBufCache;
    const len = Math.max(1, Math.floor(sampleRate * duration));
    const buf = ac.createBuffer(1, len, sampleRate);
    const ch = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let w = 0; w < 64; w++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
    }
    const fadeInSamples = Math.min(len, Math.floor(sampleRate * 0.035));
    const fadeOutSamples = Math.min(len, Math.floor(sampleRate * 0.055));
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      let sample = (b0 + b1 + b2 + white * 0.03) * 0.48;
      if (sample > 0.95) sample = 0.95;
      else if (sample < -0.95) sample = -0.95;
      if (i < fadeInSamples) {
        sample *= 0.5 - 0.5 * Math.cos((Math.PI * i) / fadeInSamples);
      } else if (i > len - fadeOutSamples) {
        const rem = len - i;
        sample *= 0.5 - 0.5 * Math.cos((Math.PI * rem) / fadeOutSamples);
      }
      ch[i] = sample;
    }
    sailBufCache = buf;
    return buf;
  }

  function seagull(soft) {
    const ac = ensureAudio();
    if (!ac) return;
    const dest = sfxBus || ac.destination;
    const now = ac.currentTime;
    const base = 1350 + Math.random() * 420;
    const vol = soft ? 0.09 : 0.125;
    const calls = Math.random() > 0.4 ? 2 : 1;
    for (let c = 0; c < calls; c++) {
      const t = now + c * 0.24;
      const osc = ac.createOscillator();
      const g = ac.createGain();
      const flt = ac.createBiquadFilter();
      osc.type = "sine";
      osc.frequency.setValueAtTime(base * 0.86, t);
      osc.frequency.exponentialRampToValueAtTime(base * 1.24, t + 0.08);
      osc.frequency.exponentialRampToValueAtTime(base * 0.72, t + 0.22);
      flt.type = "bandpass";
      flt.frequency.setValueAtTime(base, t);
      flt.Q.setValueAtTime(2.6, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.23);
      osc.connect(flt);
      flt.connect(g);
      g.connect(dest);
      osc.start(t);
      osc.stop(t + 0.25);
    }
  }

  function boatBell() {
    const ac = ensureAudio();
    if (!ac) return;
    // Soft wooden creak + brass ship bell double-chime + gentle splash
    noiseBurst(ac, 0, 0.16, 0.09, 650);
    tone(ac, "sine", 880, 876, 0.01, 0.36, 0.135);
    tone(ac, "triangle", 1760, 1752, 0.01, 0.24, 0.065);
    tone(ac, "sine", 1174.66, 1170, 0.14, 0.42, 0.125);
    tone(ac, "triangle", 2349.32, 2340, 0.14, 0.26, 0.055);
  }

  function pirateSink() {
    const ac = ensureAudio();
    if (!ac) return;
    // Naval cannon thump + descending timber/water submerge + triumphant island defense chime
    tone(ac, "sine", 130, 38, 0, 0.34, 0.24);
    noiseBurst(ac, 0.02, 0.26, 0.12, 520);
    // Bubbly water submerge glugs
    tone(ac, "sine", 340, 170, 0.22, 0.14, 0.11);
    tone(ac, "sine", 280, 130, 0.36, 0.16, 0.105);
    tone(ac, "sine", 420, 210, 0.5, 0.14, 0.09);
    noiseBurst(ac, 0.24, 0.42, 0.085, 920);
    // Victory chord as pirate sinks
    tone(ac, "triangle", 523.25, 523.25, 0.56, 0.36, 0.12);
    tone(ac, "triangle", 659.25, 659.25, 0.64, 0.38, 0.12);
    tone(ac, "triangle", 783.99, 783.99, 0.72, 0.45, 0.135);
    tone(ac, "sine", 1046.5, 1046.5, 0.8, 0.52, 0.115);
  }

  function pirateHorn() {
    const ac = ensureAudio();
    if (!ac) return;
    // Deep ominous pirate war-horn (D2 + A2 + Eb3 tritone edge) + booming cannon drum
    tone(ac, "sine", 118, 42, 0, 0.28, 0.21);
    noiseBurst(ac, 0.01, 0.24, 0.095, 420);
    tone(ac, "sawtooth", 73.42, 71.8, 0.03, 0.56, 0.095);
    tone(ac, "triangle", 110.0, 108.4, 0.05, 0.52, 0.085);
    tone(ac, "sawtooth", 146.83, 142.0, 0.07, 0.48, 0.065);
  }

  function sailWhoosh() {
    const ac = ensureAudio();
    if (!ac) return;
    const dest = sfxBus || ac.destination;
    const now = ac.currentTime;
    const duration = 0.56;
    const buf = getSailWaveBuffer(ac, duration);

    const varScale = 0.94 + Math.random() * 0.12;
    const src = ac.createBufferSource();
    src.buffer = buf;

    // Layer 1: Gentle warm ocean swell gliding toward shore and ebbing softly
    const bodyFilter = ac.createBiquadFilter();
    bodyFilter.type = "lowpass";
    bodyFilter.Q.setValueAtTime(0.55, now);
    bodyFilter.frequency.setValueAtTime(140 * varScale, now);
    bodyFilter.frequency.exponentialRampToValueAtTime(580 * varScale, now + 0.21);
    bodyFilter.frequency.exponentialRampToValueAtTime(380 * varScale, now + 0.34);
    bodyFilter.frequency.exponentialRampToValueAtTime(175 * varScale, now + 0.54);

    const bodyGain = ac.createGain();
    bodyGain.gain.setValueAtTime(0.0001, now);
    bodyGain.gain.linearRampToValueAtTime(0.105, now + 0.09);
    bodyGain.gain.linearRampToValueAtTime(0.28, now + 0.21);
    bodyGain.gain.linearRampToValueAtTime(0.165, now + 0.34);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.54);

    // Layer 2: Whisper-soft shore foam lapping lightly onto sand
    const foamFilter = ac.createBiquadFilter();
    foamFilter.type = "bandpass";
    foamFilter.Q.setValueAtTime(0.7, now);
    foamFilter.frequency.setValueAtTime(680 * varScale, now);
    foamFilter.frequency.setValueAtTime(680 * varScale, now + 0.09);
    foamFilter.frequency.exponentialRampToValueAtTime(1350 * varScale, now + 0.24);
    foamFilter.frequency.exponentialRampToValueAtTime(720 * varScale, now + 0.50);

    const foamGain = ac.createGain();
    foamGain.gain.setValueAtTime(0.0001, now);
    foamGain.gain.setValueAtTime(0.0001, now + 0.09);
    foamGain.gain.linearRampToValueAtTime(0.095, now + 0.24);
    foamGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.50);

    src.connect(bodyFilter);
    bodyFilter.connect(bodyGain);
    bodyGain.connect(dest);

    src.connect(foamFilter);
    foamFilter.connect(foamGain);
    foamGain.connect(dest);

    src.start(now);
    src.stop(now + duration + 0.02);
  }

  function conquerChime() {
    const ac = ensureAudio();
    if (!ac) return;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      tone(ac, "triangle", f, f * 1.005, i * 0.055, 0.26, 0.13);
    });
  }

  function lockedThud() {
    const ac = ensureAudio();
    if (!ac) return;
    tone(ac, "triangle", 190, 120, 0, 0.11, 0.18);
    tone(ac, "sine", 140, 95, 0.07, 0.12, 0.16);
  }

  function landmarkChime() {
    const ac = ensureAudio();
    if (!ac) return;
    [587.33, 739.99, 880, 1174.66].forEach((f, i) => {
      tone(ac, "sine", f, f, i * 0.045, 0.24, 0.105);
    });
  }

  function scheduleNextGull() {
    if (gullTimeout !== null) {
      clearTimeout(gullTimeout);
      gullTimeout = null;
    }
    if (!oceanActive || !ambienceEnabled || !soundCheckFn() || document.hidden) return;
    const delayMs = 7500 + Math.random() * 9000;
    gullTimeout = setTimeout(() => {
      if (oceanActive && ambienceEnabled && soundCheckFn() && !document.hidden) {
        seagull(true);
        scheduleNextGull();
      }
    }, delayMs);
  }

  function teardownOceanNodes() {
    if (gullTimeout !== null) {
      clearTimeout(gullTimeout);
      gullTimeout = null;
    }
    oceanActive = false;
    const nodesToStop = oceanNodes;
    oceanNodes = null;
    if (nodesToStop && audioCtx) {
      try {
        const now = audioCtx.currentTime;
        nodesToStop.masterGain.gain.cancelScheduledValues(now);
        nodesToStop.masterGain.gain.setValueAtTime(Math.max(0.0001, nodesToStop.masterGain.gain.value), now);
        nodesToStop.masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
        setTimeout(() => {
          try { nodesToStop.src.stop(); } catch (_) {}
          try { nodesToStop.lfo.stop(); } catch (_) {}
          try { nodesToStop.masterGain.disconnect(); } catch (_) {}
        }, 210);
      } catch (_) {
        try { nodesToStop.src.stop(); } catch (__) {}
        try { nodesToStop.lfo.stop(); } catch (__) {}
      }
    }
  }

  function beginOceanPlayback() {
    if (!oceanWanted || !ambienceEnabled || !soundCheckFn() || document.hidden) return false;
    if (oceanActive) return true;
    const ac = ensureAudio();
    if (!ac) return false;
    try {
      const buf = getOceanSurfBuffer(ac);
      const src = ac.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      const filter = ac.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(340, ac.currentTime);
      filter.Q.setValueAtTime(0.65, ac.currentTime);

      const waveGain = ac.createGain();
      waveGain.gain.setValueAtTime(0.11, ac.currentTime);

      // Slow ocean swell LFO (0.14 Hz = ~7s per wave crest)
      const lfo = ac.createOscillator();
      lfo.type = "sine";
      lfo.frequency.setValueAtTime(0.14, ac.currentTime);
      const lfoFilterDepth = ac.createGain();
      lfoFilterDepth.gain.setValueAtTime(190, ac.currentTime);
      const lfoGainDepth = ac.createGain();
      lfoGainDepth.gain.setValueAtTime(0.055, ac.currentTime);

      lfo.connect(lfoFilterDepth);
      lfoFilterDepth.connect(filter.frequency);
      lfo.connect(lfoGainDepth);
      lfoGainDepth.connect(waveGain.gain);

      const masterGain = ac.createGain();
      masterGain.gain.setValueAtTime(0.0001, ac.currentTime);
      masterGain.gain.linearRampToValueAtTime(1.85, ac.currentTime + 0.6);

      src.connect(filter);
      filter.connect(waveGain);
      waveGain.connect(masterGain);
      masterGain.connect(masterOut || ac.destination);

      src.start();
      lfo.start();

      oceanNodes = { src, lfo, masterGain };
      oceanActive = true;
      scheduleNextGull();
      return true;
    } catch (_) {
      teardownOceanNodes();
      return false;
    }
  }

  function startOceanAmbience() {
    oceanWanted = true;
    if (!soundCheckFn() || !ambienceEnabled) return;
    beginOceanPlayback();
    startMusic("archipelago_voyage");
  }

  function stopOceanAmbience(opts) {
    oceanWanted = false;
    teardownOceanNodes();
    if (!(opts && opts.keepMusic) && desiredMusicId === "archipelago_voyage") {
      stopMusic();
    }
  }

  function isAmbienceEnabled() {
    return ambienceEnabled;
  }

  function setAmbienceEnabled(enabled) {
    ambienceEnabled = Boolean(enabled);
    if (!ambienceEnabled) {
      teardownOceanNodes();
      if (desiredMusicId === "archipelago_voyage") stopMusic();
    } else if (oceanWanted && soundCheckFn()) {
      beginOceanPlayback();
      startMusic("archipelago_voyage");
    }
    return ambienceEnabled;
  }

  function midiFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function getMusicNoiseBuffer(ac) {
    if (noiseBufCache && noiseBufCache.sampleRate === ac.sampleRate) return noiseBufCache;
    const len = Math.floor(ac.sampleRate * 0.14);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    noiseBufCache = buf;
    return buf;
  }

  function scheduleVoice(ac, dest, wave, freq, when, dur, peakVol) {
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, when);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(peakVol, when + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    osc.connect(g);
    g.connect(dest);
    osc.start(when);
    osc.stop(when + dur + 0.02);
  }

  function schedulePerc(ac, dest, hit, when) {
    if (!hit) return;
    if (hit === "K") {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(145, when);
      osc.frequency.exponentialRampToValueAtTime(48, when + 0.11);
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(0.15, when + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, when + 0.13);
      osc.connect(g);
      g.connect(dest);
      osc.start(when);
      osc.stop(when + 0.15);
    } else if (hit === "T") {
      // Deep booming naval war-drum (taiko/cannon drum pulse)
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(112, when);
      osc.frequency.exponentialRampToValueAtTime(38, when + 0.18);
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(0.20, when + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, when + 0.22);
      osc.connect(g);
      g.connect(dest);
      osc.start(when);
      osc.stop(when + 0.24);
    } else if (hit === "M") {
      // Dark metallic anvil / cutlass clang accent
      const src = ac.createBufferSource();
      src.buffer = getMusicNoiseBuffer(ac);
      const flt = ac.createBiquadFilter();
      flt.type = "bandpass";
      flt.frequency.setValueAtTime(2950, when);
      flt.Q.setValueAtTime(4.2, when);
      const g = ac.createGain();
      g.gain.setValueAtTime(0.085, when);
      g.gain.exponentialRampToValueAtTime(0.0001, when + 0.095);
      src.connect(flt);
      flt.connect(g);
      g.connect(dest);
      src.start(when);
      src.stop(when + 0.11);
    } else if (hit === "R") {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(920, when);
      osc.frequency.exponentialRampToValueAtTime(540, when + 0.035);
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(0.075, when + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, when + 0.045);
      osc.connect(g);
      g.connect(dest);
      osc.start(when);
      osc.stop(when + 0.055);
    } else if (hit === "S" || hit === "H") {
      const src = ac.createBufferSource();
      src.buffer = getMusicNoiseBuffer(ac);
      const flt = ac.createBiquadFilter();
      flt.type = hit === "H" ? "highpass" : "bandpass";
      flt.frequency.setValueAtTime(hit === "H" ? 6200 : 1850, when);
      flt.Q.setValueAtTime(hit === "H" ? 0.9 : 1.1, when);
      const g = ac.createGain();
      const dur = hit === "H" ? 0.036 : 0.09;
      g.gain.setValueAtTime(hit === "H" ? 0.045 : 0.08, when);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
      src.connect(flt);
      flt.connect(g);
      g.connect(dest);
      src.start(when);
      src.stop(when + dur + 0.015);
    }
  }

  function scheduleMusicStep(ac, track, when, stepIdx, barNum) {
    if (!musicFilter) return;
    const stepDur = 60 / track.bpm / track.stepsPerBeat;
    const total = track.lead.length;
    const leadPattern = (barNum % 2 === 1 && Array.isArray(track.altLead)) ? track.altLead : track.lead;
    const leadMidi = leadPattern[stepIdx];
    const bassMidi = track.bass[stepIdx];
    const subMidi = Array.isArray(track.subBass) ? track.subBass[stepIdx] : null;
    const chordMidis = track.chords[stepIdx];
    const percHit = track.perc[stepIdx];

    if (typeof leadMidi === "number") {
      const lift = (!track.noBarLift && barNum % 2 === 1 && stepIdx >= total - 2) ? 2 : 0;
      const baseFreq = midiFreq(leadMidi + lift);
      scheduleVoice(ac, musicFilter, track.leadWave, baseFreq, when, stepDur * 0.92, track.leadGain);
      if (track.detuneLead) {
        // Thick ominous double-tracked brass/horn detune + octave-below growl
        scheduleVoice(ac, musicFilter, track.leadWave, baseFreq * 0.995, when, stepDur * 0.96, track.leadGain * 0.65);
        scheduleVoice(ac, musicFilter, "triangle", baseFreq * 0.5, when, stepDur * 1.05, track.leadGain * 0.55);
      }
      if (track.tropicalShimmer) {
        // Steel-pan bright octave ring + woody marimba fifth overtone pluck
        scheduleVoice(ac, musicFilter, "sine", baseFreq * 2, when, stepDur * 0.48, track.leadGain * 0.34);
        scheduleVoice(ac, musicFilter, "triangle", baseFreq * 1.498, when, stepDur * 0.22, track.leadGain * 0.18);
      }
    }
    if (typeof bassMidi === "number") {
      scheduleVoice(ac, musicFilter, track.bassWave, midiFreq(bassMidi), when, stepDur * 1.15, track.bassGain);
    }
    if (typeof subMidi === "number") {
      scheduleVoice(ac, musicFilter, "sine", midiFreq(subMidi), when, stepDur * 3.6, track.subGain || 0.08);
    }
    if (Array.isArray(chordMidis) && chordMidis.length) {
      const perVoice = track.chordGain / Math.max(1, chordMidis.length * 0.72);
      const chordDur = stepDur * (track.tropicalShimmer ? 1.75 : (track.bpm > 125 ? 2.4 : 3.2));
      for (let i = 0; i < chordMidis.length; i++) {
        scheduleVoice(ac, musicFilter, track.chordWave, midiFreq(chordMidis[i]), when, chordDur, perVoice);
      }
    }
    if (percHit) {
      schedulePerc(ac, musicFilter, percHit, when);
    }
  }

  function stopMusicLoopOnly() {
    if (musicTimer !== null) {
      clearInterval(musicTimer);
      musicTimer = null;
    }
    activeMusicId = null;
    const oldBus = musicBus;
    const oldFilter = musicFilter;
    musicBus = null;
    musicFilter = null;
    if (oldBus && audioCtx) {
      try {
        const now = audioCtx.currentTime;
        oldBus.gain.cancelScheduledValues(now);
        oldBus.gain.setValueAtTime(Math.max(0.0001, oldBus.gain.value), now);
        oldBus.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
        setTimeout(() => {
          try { oldFilter && oldFilter.disconnect(); } catch (_) {}
          try { oldBus.disconnect(); } catch (_) {}
        }, 130);
      } catch (_) {}
    }
  }

  function beginMusicPlayback(gameId) {
    const track = MUSIC_TRACKS[gameId];
    if (!track || !musicEnabled || !soundCheckFn() || document.hidden) return false;
    const ac = ensureAudio();
    if (!ac) return false;

    stopMusicLoopOnly();

    try {
      musicBus = ac.createGain();
      musicFilter = ac.createBiquadFilter();
      musicFilter.type = "lowpass";
      musicFilter.frequency.setValueAtTime(Math.min(4800, track.filterHz + 950), ac.currentTime);
      musicFilter.Q.setValueAtTime(track.filterQ || 0.7, ac.currentTime);

      // Per-track loudness-normalized bus gains targeting ~-15.2 dBFS RMS
      // (audible and balanced even at 50% device volume, zero clipping via master limiter).
      const MUSIC_BUS_GAINS = {
        archipelago_voyage: 21.0,
        lesson_focus: 21.5,
        tropical_voyage: 16.0,
        word_search: 15.2,
        crossword: 13.5,
        scramble: 12.0,
        sentence_builder: 12.2,
        pirate_victory: 13.2,
        lesson_festive: 13.8,
        true_false: 11.4,
        memory_flip: 9.4,
        speed_blitz: 10.6,
        falling_words: 11.4,
        pirate_raid: 5.4,
      };
      const targetVol = MUSIC_BUS_GAINS[gameId] || 6.5;
      musicBus.gain.setValueAtTime(0.0001, ac.currentTime);
      musicBus.gain.linearRampToValueAtTime(targetVol, ac.currentTime + 0.25);

      musicFilter.connect(musicBus);
      musicBus.connect(masterOut || ac.destination);

      activeMusicId = gameId;
      musicStepIdx = 0;
      musicBarCount = 0;
      musicNextTime = ac.currentTime + 0.04;

      const stepDur = 60 / track.bpm / track.stepsPerBeat;
      const totalSteps = track.lead.length;

      const pump = () => {
        if (!audioCtx || activeMusicId !== gameId || !musicEnabled || !soundCheckFn() || document.hidden) {
          stopMusicLoopOnly();
          return;
        }
        if (audioCtx.state === "suspended") {
          return;
        }
        if (musicNextTime < audioCtx.currentTime - 0.1) {
          musicNextTime = audioCtx.currentTime + 0.03;
        }
        const horizon = audioCtx.currentTime + 0.16;
        let safety = 0;
        while (musicNextTime < horizon && safety < 8) {
          scheduleMusicStep(audioCtx, track, musicNextTime, musicStepIdx, musicBarCount);
          musicStepIdx = (musicStepIdx + 1) % totalSteps;
          if (musicStepIdx === 0) musicBarCount++;
          musicNextTime += stepDur;
          safety++;
        }
      };

      if (ac.state === "suspended") {
        ac.resume().then(() => {
          if (activeMusicId === gameId) {
            musicNextTime = ac.currentTime + 0.04;
            pump();
          }
        }).catch(() => {});
      } else {
        pump();
      }
      musicTimer = setInterval(pump, 55);
      return true;
    } catch (_) {
      stopMusicLoopOnly();
      return false;
    }
  }

  function startMusic(gameId) {
    if (!MUSIC_TRACKS[gameId]) return false;
    desiredMusicId = gameId;
    musicPaused = false;
    if (activeMusicId === gameId && musicTimer) {
      if (audioCtx && audioCtx.state === "suspended") {
        audioCtx.resume().catch(() => {});
      }
      return true;
    }
    return beginMusicPlayback(gameId);
  }

  function stopMusic() {
    desiredMusicId = null;
    musicPaused = false;
    stopMusicLoopOnly();
  }

  function pauseMusic() {
    musicPaused = true;
    stopMusicLoopOnly();
  }

  function resumeMusic() {
    musicPaused = false;
    if (desiredMusicId && musicEnabled && soundCheckFn() && !document.hidden) {
      beginMusicPlayback(desiredMusicId);
    }
  }

  function isMusicEnabled() {
    return musicEnabled;
  }

  function setMusicEnabled(enabled) {
    musicEnabled = Boolean(enabled);
    if (!musicEnabled) {
      stopMusicLoopOnly();
    } else if (desiredMusicId && soundCheckFn() && !musicPaused) {
      beginMusicPlayback(desiredMusicId);
    }
    return musicEnabled;
  }

  function toggleMusic() {
    return setMusicEnabled(!musicEnabled);
  }

  function syncAudioState() {
    if (!soundCheckFn()) {
      stopMusicLoopOnly();
      teardownOceanNodes();
    } else {
      if (desiredMusicId && musicEnabled && !activeMusicId && !musicPaused) {
        beginMusicPlayback(desiredMusicId);
      }
      if (oceanWanted && ambienceEnabled && !oceanActive) {
        beginOceanPlayback();
      }
    }
  }

  function getMusicTrackInfo(gameId) {
    const t = MUSIC_TRACKS[gameId];
    return t ? { id: t.id, title: t.title, mood: t.mood, bpm: t.bpm } : null;
  }

  function getActiveMusicTrack() {
    return activeMusicId;
  }

  function getDesiredMusicTrack() {
    return desiredMusicId;
  }

  function unlockAudioOnGesture() {
    if (!soundCheckFn()) return;
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume().then(() => {
        if (desiredMusicId && musicEnabled && soundCheckFn() && !document.hidden && !musicPaused) {
          if (!activeMusicId) {
            beginMusicPlayback(desiredMusicId);
          } else {
            musicNextTime = audioCtx.currentTime + 0.04;
          }
        }
        if (oceanWanted && ambienceEnabled && !oceanActive && !document.hidden) {
          beginOceanPlayback();
        }
      }).catch(() => {});
    } else if (!audioCtx && !document.hidden) {
      if (desiredMusicId && musicEnabled && !musicPaused) {
        beginMusicPlayback(desiredMusicId);
      }
      if (oceanWanted && ambienceEnabled && !oceanActive) {
        beginOceanPlayback();
      }
    }
  }

  if (typeof document !== "undefined") {
    document.addEventListener("pointerdown", unlockAudioOnGesture, { passive: true });
    document.addEventListener("touchstart", unlockAudioOnGesture, { passive: true });
    document.addEventListener("keydown", unlockAudioOnGesture, { passive: true });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        stopMusicLoopOnly();
        teardownOceanNodes();
      } else {
        if (desiredMusicId && musicEnabled && soundCheckFn() && !musicPaused) {
          beginMusicPlayback(desiredMusicId);
        }
        if (oceanWanted && ambienceEnabled && soundCheckFn()) {
          beginOceanPlayback();
        }
      }
    });
  }

  function configure(opts) {
    if (opts && typeof opts.isSoundEnabled === "function") {
      soundCheckFn = opts.isSoundEnabled;
    }
  }

  function streakIgnite() {
    if (!soundCheckFn()) return;
    const ac = ensureAudio();
    if (!ac) return;
    try {
      const now = ac.currentTime;
      const notes = [587.33, 739.99, 880.0, 1174.66, 1479.98];
      notes.forEach((freq, i) => {
        const osc = ac.createOscillator();
        const g = ac.createGain();
        osc.type = i >= 3 ? "triangle" : "sine";
        const t = now + i * 0.068;
        osc.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.12, t + 0.018);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
        osc.connect(g);
        g.connect(masterOut || ac.destination);
        osc.start(t);
        osc.stop(t + 0.36);
      });
    } catch (_) {}
  }

  window.SugboFX = {
    configure,
    click,
    pop,
    tileSlide,
    tileTap,
    correct,
    wrong,
    comboMilestone,
    tick,
    whoosh,
    splash,
    laser,
    fanfare,
    streakIgnite,
    gameOver,
    seagull,
    boatBell,
    pirateSink,
    pirateHorn,
    sailWhoosh,
    conquerChime,
    lockedThud,
    landmarkChime,
    startOceanAmbience,
    stopOceanAmbience,
    isAmbienceEnabled,
    setAmbienceEnabled,
    burst,
    confetti,
    floatingText,
    screenFlash,
    shake,
    pulse,
    startMusic,
    stopMusic,
    pauseMusic,
    resumeMusic,
    isMusicEnabled,
    setMusicEnabled,
    toggleMusic,
    syncAudioState,
    getMusicTrackInfo,
    getActiveMusicTrack,
    getDesiredMusicTrack,
  };
})();
