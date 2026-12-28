/* ============================================================================
 * SugboLingo Recall Arcade — 8 Vocabulary Recall Mini-Games (window.SugboGames)
 * Uses random words already studied by the user (SRS + Completed Lessons),
 * with clear status & optional starter preview if < 8 words studied yet.
 * High scores stored in localStorage ("sugbolingo_games_v1"); earned XP syncs
 * cleanly into SugboLingo's state.xp & Firestore without altering DB schema.
 * ============================================================================ */
(function () {
  const GAMES_STORAGE_KEY = "sugbolingo_games_v1";

  const GAME_CATALOG = [
    {
      id: "falling_words",
      title: "Falling Words",
      tag: "Arcade Speed",
      accent: "emerald",
      icon: "cloud-rain",
      desc: "Catch descending Cebuano words by tapping their meaning before they hit the danger line.",
    },
    {
      id: "crossword",
      title: "Cebuano Crossword",
      tag: "Puzzle Grid",
      accent: "sky",
      icon: "grid-3x3",
      desc: "Solve an interlocking crossword of your studied Cebuano words using English & Tagalog clues.",
    },
    {
      id: "word_search",
      title: "Word Search",
      tag: "Visual Recall",
      accent: "violet",
      icon: "search",
      desc: "Recall each Cebuano word from its meaning, then trace it horizontally or vertically in the grid.",
    },
    {
      id: "memory_flip",
      title: "Memory Flip",
      tag: "Card Pairs",
      accent: "amber",
      icon: "layers",
      desc: "Flip cards on the table to pair studied Cebuano words with their matching meanings.",
    },
    {
      id: "scramble",
      title: "Word Scramble",
      tag: "Spelling",
      accent: "teal",
      icon: "shuffle",
      desc: "Unscramble shuffled letter tiles to spell the Cebuano word from its meaning clue.",
    },
    {
      id: "speed_blitz",
      title: "60s Speed Blitz",
      tag: "Rapid Fire",
      accent: "orange",
      icon: "zap",
      desc: "Race the 60-second clock across both directions and trigger 2× Fever Mode on 5× streaks.",
    },
    {
      id: "true_false",
      title: "True or False Flash",
      tag: "Reflex",
      accent: "rose",
      icon: "check-check",
      desc: "Decide in seconds whether a Cebuano word matches the shown meaning before the bar drains.",
    },
    {
      id: "sentence_builder",
      title: "Sentence Builder",
      tag: "Context",
      accent: "cyan",
      icon: "align-left",
      desc: "Arrange scrambled Cebuano words into real sample sentences using the translation clue.",
    },
  ];

  let host = null; // { getVocab, getState, parseWordEntry, evaluateTypedAnswer, awardGameXp, onActiveChange, escapeHtml }
  let langPref = "mixed"; // "mixed" | "english" | "tagalog"
  let activeGame = null;
  let checkpointContext = null; // { gameId, containerEl, lessonWords, checkpointNumber, lessonNum, onComplete }
  let keydownHandler = null;
  let resizeHandler = null;
  let rafId = null;
  let intervalId = null;
  let timeoutIds = [];
  let gameScores = loadGameScores();

  function loadGameScores() {
    try {
      const raw = localStorage.getItem(GAMES_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") return parsed;
      }
    } catch (_) {}
    return { bests: {}, played: 0 };
  }

  function saveGameScores() {
    try {
      localStorage.setItem(GAMES_STORAGE_KEY, JSON.stringify(gameScores));
    } catch (_) {}
  }

  function fx() {
    return window.SugboFX || {
      click() {}, pop() {}, correct() {}, wrong() {}, comboMilestone() {},
      tick() {}, whoosh() {}, splash() {}, laser() {}, fanfare() {}, gameOver() {},
      burst() {}, confetti() {}, floatingText() {}, screenFlash() {}, shake() {}, pulse() {},
      startMusic() {}, stopMusic() {}, isMusicEnabled() { return true; },
      toggleMusic() { return true; }, getMusicTrackInfo() { return null; },
    };
  }

  function esc(str) {
    if (host && host.escapeHtml) return host.escapeHtml(str);
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function stripDiacritics(s) {
    return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }

  function normLetters(word) {
    return stripDiacritics(word).toUpperCase().replace(/[^A-Z]/g, "");
  }

  function shuffle(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function compactMeaning(text, maxLen = 54) {
    const clean = String(text || "").trim();
    if (!clean) return "";
    if (clean.length <= maxLen) return clean;
    const parts = clean.split(/\s+\/\s+/).map((s) => s.trim()).filter(Boolean);
    if (parts.length > 1) {
      let out = parts[0];
      for (let i = 1; i < parts.length; i++) {
        const next = `${out} / ${parts[i]}`;
        if (next.length <= maxLen) out = next;
        else break;
      }
      if (out.length <= maxLen) return out;
    }
    return clean.slice(0, maxLen - 1).trimEnd() + "…";
  }

  function renderGameNotesPillsHtml(notes, opts = {}) {
    if (!Array.isArray(notes) || !notes.length) return "";
    const { lang = "English", compact = false, maxPills = Infinity, centered = false } = opts;
    const list = Number.isFinite(maxPills) ? notes.slice(0, maxPills) : notes;
    if (!list.length) return "";
    const langKey = String(lang || "").toLowerCase();
    const toneCls = langKey === "tagalog" ? " def-pill-tl" : langKey === "english" ? " def-pill-en" : "";
    const compactCls = compact ? " def-pill-compact" : "";
    const wrapCls = centered ? "def-pills is-centered" : "def-pills";
    return `<span class="${wrapCls}">${list.map((n) => `<span class="def-pill${toneCls}${compactCls}">${esc(n)}</span>`).join("")}</span>`;
  }

  function renderGameMeaningHtml(text, notes, opts = {}) {
    const pillsHtml = renderGameNotesPillsHtml(notes, opts);
    const textCls = opts.textClass ? ` class="${opts.textClass}"` : "";
    return `<span${textCls}>${esc(text)}</span>${pillsHtml}`;
  }

  function hasDistinctTagalog(entry) {
    if (!entry || entry.tlIsEnglishFallback || !entry.tlClean || !entry.tlClean.trim()) return false;
    const tlCompact = compactMeaning(entry.tlClean);
    return Boolean(tlCompact) && normLetters(tlCompact) !== normLetters(entry.word);
  }

  function extractSingleWordTranslation(rawText, forbidWord = "") {
    if (!rawText) return null;
    const senses = String(rawText).split(/[;,/]/);
    const forbid = normLetters(forbidWord);
    for (const raw of senses) {
      const stripped = raw.replace(/\([^)]*\)/g, "").trim();
      if (/^[A-Za-z]{3,11}$/.test(stripped)) {
        const letters = stripped.toUpperCase();
        if (!forbid || letters !== forbid) {
          return { display: stripped, letters };
        }
      }
    }
    return null;
  }

  function renderDirPill(fromLang, toLang, opts = {}) {
    const arrow = opts.bidir ? "↔" : "→";
    const compactCls = opts.compact ? " is-compact" : "";
    const toKey = String(toLang || "").toLowerCase();
    const fromKey = String(fromLang || "").toLowerCase();
    return `<span class="game-dir-pill${compactCls}" data-from="${esc(fromKey)}" data-to="${esc(toKey)}"><span class="gdp-from">${esc(fromLang)}</span><span class="gdp-arrow" aria-hidden="true">${arrow}</span><span class="gdp-to">${esc(toLang)}</span></span>`;
  }

  function pickRandomDirection(entry, opts = {}) {
    const allModes = opts.allowedModes || ["ceb_tl", "ceb_en", "tl_ceb", "en_ceb"];
    const canTl = hasDistinctTagalog(entry);
    const validModes = allModes.filter((m) => (m === "ceb_tl" || m === "tl_ceb") ? canTl : true);
    const poolModes = validModes.length ? validModes : ["en_ceb"];
    const mode = poolModes[Math.floor(Math.random() * poolModes.length)];

    const enText = compactMeaning(entry.enClean, opts.maxLen || 54);
    const tlText = canTl ? compactMeaning(entry.tlClean, opts.maxLen || 54) : enText;
    const enNotes = Array.isArray(entry.enNotes) ? entry.enNotes : (Array.isArray(entry.enSafeNotes) ? entry.enSafeNotes : []);
    const tlNotes = canTl ? (Array.isArray(entry.tlNotes) ? entry.tlNotes : (Array.isArray(entry.tlSafeNotes) ? entry.tlSafeNotes : [])) : [];

    switch (mode) {
      case "ceb_tl":
        return { mode, fromLang: "Cebuano", toLang: "Tagalog", promptText: entry.word, answerText: tlText, promptNotes: [], answerNotes: tlNotes };
      case "ceb_en":
        return { mode, fromLang: "Cebuano", toLang: "English", promptText: entry.word, answerText: enText, promptNotes: [], answerNotes: enNotes };
      case "tl_ceb":
        return { mode, fromLang: "Tagalog", toLang: "Cebuano", promptText: tlText, answerText: entry.word, promptNotes: tlNotes, answerNotes: [] };
      case "en_ceb":
      default:
        return { mode: "en_ceb", fromLang: "English", toLang: "Cebuano", promptText: enText, answerText: entry.word, promptNotes: enNotes, answerNotes: [] };
    }
  }

  function pickChoiceDistractors(target, pool, count, answerLang, maxLen = 54) {
    const others = shuffle(pool.filter((w) => w.rank !== target.rank));
    const targetAnswer = (
      answerLang === "Cebuano"
        ? target.word
        : answerLang === "Tagalog" && !target.tlIsEnglishFallback && target.tlClean
          ? compactMeaning(target.tlClean, maxLen)
          : compactMeaning(target.enClean, maxLen)
    ).toLowerCase();
    const out = [];
    const seen = new Set([targetAnswer]);

    const addCandidate = (w, requireTl) => {
      if (answerLang === "Cebuano") {
        const text = w.word;
        const key = text.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          out.push({ entry: w, text, notes: [] });
        }
        return;
      }
      const hasTl = !w.tlIsEnglishFallback && w.tlClean && w.tlClean.trim().length > 0;
      if (answerLang === "Tagalog" && requireTl && !hasTl) return;
      const useTl = answerLang === "Tagalog" && hasTl;
      const text = compactMeaning(useTl ? w.tlClean : w.enClean, maxLen);
      const notes = useTl
        ? (Array.isArray(w.tlNotes) ? w.tlNotes : (Array.isArray(w.tlSafeNotes) ? w.tlSafeNotes : []))
        : (Array.isArray(w.enNotes) ? w.enNotes : (Array.isArray(w.enSafeNotes) ? w.enSafeNotes : []));
      const key = text.toLowerCase();
      if (text && !seen.has(key)) {
        seen.add(key);
        out.push({ entry: w, text, notes });
      }
    };

    for (let i = 0; i < others.length && out.length < count; i++) addCandidate(others[i], true);
    if (out.length < count && answerLang === "Tagalog") {
      for (let i = 0; i < others.length && out.length < count; i++) addCandidate(others[i], false);
    }
    return out;
  }

  function pickMeaning(entry, seed = 0) {
    const hasTl = !entry.tlIsEnglishFallback && entry.tlClean && entry.tlClean.trim().length > 0;
    if (langPref === "tagalog" && hasTl) {
      return { text: compactMeaning(entry.tlClean), lang: "Tagalog" };
    }
    if (langPref === "english" || !hasTl) {
      return { text: compactMeaning(entry.enClean), lang: "English" };
    }
    const tlCompact = compactMeaning(entry.tlClean);
    const tlSameAsWord = normLetters(tlCompact) === normLetters(entry.word);
    if (seed % 2 === 1 && !tlSameAsWord) {
      return { text: tlCompact, lang: "Tagalog" };
    }
    return { text: compactMeaning(entry.enClean), lang: "English" };
  }

  function getStudiedPool() {
    if (!host) return { studiedWords: [], playableWords: [], studiedCount: 0, usedStarterFallback: true };
    const vocab = host.getVocab() || [];
    const st = host.getState() || { srs: {}, completedLessons: [] };
    const rankSet = new Set();

    Object.keys(st.srs || {}).forEach((k) => {
      const r = Number(k);
      if (Number.isFinite(r) && r >= 1) rankSet.add(r);
    });
    const rawCompleted = st.completedLessons;
    const completedList = Array.isArray(rawCompleted)
      ? rawCompleted
      : (rawCompleted && typeof rawCompleted === "object" ? Object.keys(rawCompleted).map(Number) : []);
    completedList.forEach((lessonNum) => {
      if (!Number.isFinite(lessonNum) || lessonNum < 1) return;
      const start = (lessonNum - 1) * 10 + 1;
      for (let r = start; r < start + 10; r++) rankSet.add(r);
    });

    const studiedWords = [];
    for (let i = 0; i < vocab.length; i++) {
      if (rankSet.has(vocab[i][0])) {
        const p = host.parseWordEntry(vocab[i]);
        if (p) studiedWords.push(p);
      }
    }

    if (studiedWords.length >= 8) {
      return {
        studiedWords,
        playableWords: studiedWords,
        studiedCount: studiedWords.length,
        usedStarterFallback: false,
      };
    }

    const playable = [...studiedWords];
    const seen = new Set(playable.map((w) => w.rank));
    for (let i = 0; i < vocab.length && playable.length < 20; i++) {
      if (!seen.has(vocab[i][0])) {
        seen.add(vocab[i][0]);
        const p = host.parseWordEntry(vocab[i]);
        if (p) playable.push(p);
      }
    }

    return {
      studiedWords,
      playableWords: playable,
      studiedCount: studiedWords.length,
      usedStarterFallback: true,
    };
  }

  function buildCheckpointPoolInfo(rawLessonWords, lessonNum, checkpointNumber) {
    const parsed = [];
    const seen = new Set();
    if (host && Array.isArray(rawLessonWords)) {
      for (const raw of rawLessonWords) {
        const entry = Array.isArray(raw) ? host.parseWordEntry(raw) : raw;
        if (entry && !seen.has(entry.rank)) {
          seen.add(entry.rank);
          parsed.push(entry);
        }
      }
    }

    const playable = [...parsed];
    // Pad only if a final lesson has fewer than 4 words (e.g. Lesson 470 has 3 words)
    if (playable.length < 4 && host) {
      const vocab = host.getVocab() || [];
      for (let i = 0; i < vocab.length && playable.length < 8; i++) {
        if (!seen.has(vocab[i][0])) {
          seen.add(vocab[i][0]);
          const p = host.parseWordEntry(vocab[i]);
          if (p) playable.push(p);
        }
      }
    }

    return {
      studiedWords: parsed,
      playableWords: playable,
      studiedCount: parsed.length,
      usedStarterFallback: false,
      isCheckpoint: true,
      lessonNum,
      checkpointNumber,
    };
  }

  function getEligibleCheckpointGames(rawLessonWords) {
    const parsed = [];
    if (host && Array.isArray(rawLessonWords)) {
      for (const raw of rawLessonWords) {
        const entry = Array.isArray(raw) ? host.parseWordEntry(raw) : raw;
        if (entry) parsed.push(entry);
      }
    }
    let validSentenceWords = 0;
    for (const entry of parsed) {
      const hasValid = (entry.sentences || []).some((s) => {
        if (!s || !s.ceb || !s.translation) return false;
        const len = s.ceb.trim().split(/\s+/).length;
        return len >= 3 && len <= 11;
      });
      if (hasValid) validSentenceWords++;
    }
    return GAME_CATALOG
      .filter((g) => g.id !== "sentence_builder" || validSentenceWords >= 2)
      .map((g) => g.id);
  }

  function getGameMeta(gameId) {
    const meta = GAME_CATALOG.find((g) => g.id === gameId) || null;
    if (!meta) return null;
    const track = fx().getMusicTrackInfo ? fx().getMusicTrackInfo(gameId) : null;
    return { ...meta, track };
  }

  function pickDistractors(target, pool, count, lang, seed = 0) {
    const others = shuffle(pool.filter((w) => w.rank !== target.rank));
    const targetMeaning = (lang === "Tagalog" && !target.tlIsEnglishFallback ? compactMeaning(target.tlClean) : compactMeaning(target.enClean)).toLowerCase();
    const out = [];
    const seenTexts = new Set([targetMeaning]);
    for (let i = 0; i < others.length && out.length < count; i++) {
      const w = others[i];
      const useTl = lang === "Tagalog" && !w.tlIsEnglishFallback && w.tlClean;
      const m = compactMeaning(useTl ? w.tlClean : w.enClean);
      const key = m.toLowerCase();
      if (!seenTexts.has(key)) {
        seenTexts.add(key);
        out.push({ entry: w, text: m });
      }
    }
    return out;
  }

  function cleanupTimers() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (intervalId !== null) {
      clearInterval(intervalId);
      intervalId = null;
    }
    timeoutIds.forEach((id) => clearTimeout(id));
    timeoutIds = [];
    if (keydownHandler) {
      window.removeEventListener("keydown", keydownHandler);
      keydownHandler = null;
    }
    if (resizeHandler) {
      window.removeEventListener("resize", resizeHandler);
      resizeHandler = null;
    }
  }

  function addTimeout(fn, ms) {
    const id = setTimeout(() => {
      timeoutIds = timeoutIds.filter((x) => x !== id);
      fn();
    }, ms);
    timeoutIds.push(id);
    return id;
  }

  function setActiveState(isPlaying) {
    document.body.dataset.gameState = isPlaying ? "playing" : "hub";
    if (host && host.onActiveChange) host.onActiveChange(isPlaying);
  }

  // =========================================================================
  // BESPOKE ARCADE SVG LOGOS (8 UNIQUE VIBRANT GAME EMBLEMS)
  // =========================================================================
  let logoUidCounter = 0;

  function renderGameLogoSvg(gameId) {
    const u = ++logoUidCounter;
    const gloss = `<path d="M12,18 Q40,6 68,18 L68,28 Q40,18 12,28 Z" fill="rgba(255,255,255,0.22)"/>`;
    const rim = `<rect x="2" y="2" width="76" height="76" rx="20" fill="none" stroke="rgba(255,255,255,0.34)" stroke-width="2"/>`;

    switch (gameId) {
      case "falling_words":
        return `
          <svg viewBox="0 0 80 80" class="w-full h-full block" aria-hidden="true">
            <defs>
              <linearGradient id="gl_fw_bg_${u}" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#34d399"/>
                <stop offset="52%" stop-color="#059669"/>
                <stop offset="100%" stop-color="#065f46"/>
              </linearGradient>
              <linearGradient id="gl_fw_bar_${u}" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stop-color="#fde047"/>
                <stop offset="100%" stop-color="#f59e0b"/>
              </linearGradient>
            </defs>
            <rect width="80" height="80" rx="22" fill="url(#gl_fw_bg_${u})"/>
            ${gloss}
            <!-- Kinetic meteor rain trails -->
            <line x1="22" y1="10" x2="22" y2="26" stroke="#a7f3d0" stroke-width="2.6" stroke-linecap="round" opacity="0.7"/>
            <line x1="42" y1="7" x2="42" y2="22" stroke="#fef08a" stroke-width="3" stroke-linecap="round" opacity="0.85"/>
            <line x1="60" y1="13" x2="60" y2="29" stroke="#a7f3d0" stroke-width="2.4" stroke-linecap="round" opacity="0.7"/>
            <!-- Falling letter tiles -->
            <g transform="translate(13,22) rotate(-8)">
              <rect width="18" height="18" rx="5" fill="#ffffff" stroke="#065f46" stroke-width="1.5"/>
              <text x="9" y="13.5" text-anchor="middle" fill="#047857" font-size="12" font-weight="900" font-family="Plus Jakarta Sans,sans-serif">B</text>
            </g>
            <g transform="translate(32,17) rotate(6)">
              <rect width="20" height="20" rx="5.5" fill="#fef08a" stroke="#b45309" stroke-width="1.5"/>
              <text x="10" y="14.5" text-anchor="middle" fill="#92400e" font-size="13" font-weight="900" font-family="Plus Jakarta Sans,sans-serif">A</text>
            </g>
            <g transform="translate(50,31) rotate(-5)">
              <rect width="18" height="18" rx="5" fill="#ffffff" stroke="#065f46" stroke-width="1.5"/>
              <text x="9" y="13.5" text-anchor="middle" fill="#047857" font-size="12" font-weight="900" font-family="Plus Jakarta Sans,sans-serif">G</text>
            </g>
            <!-- Glowing arcade catcher paddle -->
            <rect x="13" y="59" width="54" height="9" rx="4.5" fill="url(#gl_fw_bar_${u})" stroke="#ffffff" stroke-width="1.6"/>
            <path d="M22,63.5 H58" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" opacity="0.65"/>
            ${rim}
          </svg>
        `;

      case "crossword":
        return `
          <svg viewBox="0 0 80 80" class="w-full h-full block" aria-hidden="true">
            <defs>
              <linearGradient id="gl_cw_bg_${u}" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#38bdf8"/>
                <stop offset="55%" stop-color="#0284c7"/>
                <stop offset="100%" stop-color="#1e3a8a"/>
              </linearGradient>
            </defs>
            <rect width="80" height="80" rx="22" fill="url(#gl_cw_bg_${u})"/>
            ${gloss}
            <!-- Interlocking 3D crossword tiles -->
            <g font-family="Plus Jakarta Sans,sans-serif" font-weight="900" font-size="12.5" text-anchor="middle">
              <!-- Top vertical tile -->
              <rect x="31" y="13" width="18" height="18" rx="4.5" fill="#ffffff" stroke="#0369a1" stroke-width="1.4"/>
              <text x="40" y="26.5" fill="#0c4a6e">B</text>
              <!-- Left horizontal tile -->
              <rect x="12" y="32" width="18" height="18" rx="4.5" fill="#ffffff" stroke="#0369a1" stroke-width="1.4"/>
              <text x="21" y="45.5" fill="#0c4a6e">S</text>
              <!-- Glowing gold center intersection tile -->
              <rect x="31" y="32" width="18" height="18" rx="4.5" fill="#fde047" stroke="#ca8a04" stroke-width="1.6"/>
              <text x="40" y="45.5" fill="#78350f">U</text>
              <!-- Right horizontal tile -->
              <rect x="50" y="32" width="18" height="18" rx="4.5" fill="#ffffff" stroke="#0369a1" stroke-width="1.4"/>
              <text x="59" y="45.5" fill="#0c4a6e">G</text>
              <!-- Bottom vertical tile -->
              <rect x="31" y="51" width="18" height="18" rx="4.5" fill="#e0f2fe" stroke="#0369a1" stroke-width="1.4"/>
              <text x="40" y="64.5" fill="#0c4a6e">O</text>
            </g>
            <!-- Tiny sparkle -->
            <path d="M61,16 L62.8,20.2 L67,22 L62.8,23.8 L61,28 L59.2,23.8 L55,22 L59.2,20.2 Z" fill="#fef08a"/>
            ${rim}
          </svg>
        `;

      case "word_search":
        return `
          <svg viewBox="0 0 80 80" class="w-full h-full block" aria-hidden="true">
            <defs>
              <linearGradient id="gl_ws_bg_${u}" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#a78bfa"/>
                <stop offset="52%" stop-color="#7c3aed"/>
                <stop offset="100%" stop-color="#4c1d95"/>
              </linearGradient>
            </defs>
            <rect width="80" height="80" rx="22" fill="url(#gl_ws_bg_${u})"/>
            ${gloss}
            <!-- Crisp letter matrix card -->
            <rect x="13" y="14" width="46" height="46" rx="10" fill="rgba(255,255,255,0.95)"/>
            <!-- Diagonal neon highlight capsule -->
            <line x1="22" y1="23" x2="49" y2="50" stroke="#a3e635" stroke-width="11" stroke-linecap="round" opacity="0.65"/>
            <g fill="#4c1d95" font-family="Plus Jakarta Sans,sans-serif" font-weight="900" font-size="10.5" text-anchor="middle">
              <text x="23" y="27">K</text><text x="36" y="27" opacity="0.45">M</text><text x="49" y="27" opacity="0.45">T</text>
              <text x="23" y="40" opacity="0.45">N</text><text x="36" y="40">A</text><text x="49" y="40" opacity="0.45">L</text>
              <text x="23" y="53" opacity="0.45">P</text><text x="36" y="53" opacity="0.45">S</text><text x="49" y="53">O</text>
            </g>
            <!-- Glossy magnifying glass -->
            <g transform="translate(52,50)">
              <line x1="8" y1="8" x2="17" y2="17" stroke="#fde047" stroke-width="6.5" stroke-linecap="round"/>
              <line x1="8" y1="8" x2="17" y2="17" stroke="#92400e" stroke-width="2" stroke-linecap="round"/>
              <circle r="13" fill="rgba(224,231,255,0.32)" stroke="#fde047" stroke-width="4.2"/>
              <path d="M-6,-5 A8,8 0 0 1 3,-7" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round"/>
            </g>
            ${rim}
          </svg>
        `;

      case "memory_flip":
        return `
          <svg viewBox="0 0 80 80" class="w-full h-full block" aria-hidden="true">
            <defs>
              <linearGradient id="gl_mf_bg_${u}" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#fbbf24"/>
                <stop offset="52%" stop-color="#f59e0b"/>
                <stop offset="100%" stop-color="#b45309"/>
              </linearGradient>
            </defs>
            <rect width="80" height="80" rx="22" fill="url(#gl_mf_bg_${u})"/>
            ${gloss}
            <!-- Back card (deep navy with star emblem) -->
            <g transform="translate(15,17) rotate(-11)">
              <rect width="31" height="42" rx="7" fill="#1e293b" stroke="#fef3c7" stroke-width="2.2"/>
              <rect x="4" y="4" width="23" height="34" rx="4" fill="none" stroke="rgba(251,191,36,0.45)" stroke-width="1.3" stroke-dasharray="3 2.5"/>
              <polygon points="15.5,12 18,17.5 24,18.2 19.5,22.2 20.8,28 15.5,25 10.2,28 11.5,22.2 7,18.2 13,17.5" fill="#fde047"/>
            </g>
            <!-- Front flipped card (bright white with emerald match check) -->
            <g transform="translate(36,21) rotate(9)">
              <rect width="31" height="42" rx="7" fill="#ffffff" stroke="#92400e" stroke-width="1.8"/>
              <circle cx="15.5" cy="18" r="9.5" fill="#d1fae5"/>
              <path d="M11,18.5 L14.2,21.8 L20.5,14.8" fill="none" stroke="#059669" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
              <rect x="8" y="31.5" width="15" height="3.2" rx="1.6" fill="#cbd5e1"/>
            </g>
            <!-- Sparkle stars -->
            <path d="M64,13 L65.5,16.5 L69,18 L65.5,19.5 L64,23 L62.5,19.5 L59,18 L62.5,16.5 Z" fill="#ffffff"/>
            ${rim}
          </svg>
        `;

      case "scramble":
        return `
          <svg viewBox="0 0 80 80" class="w-full h-full block" aria-hidden="true">
            <defs>
              <linearGradient id="gl_sc_bg_${u}" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#2dd4bf"/>
                <stop offset="52%" stop-color="#0d9488"/>
                <stop offset="100%" stop-color="#115e59"/>
              </linearGradient>
            </defs>
            <rect width="80" height="80" rx="22" fill="url(#gl_sc_bg_${u})"/>
            ${gloss}
            <!-- Swirling golden shuffle arcs -->
            <path d="M22,22 A24,24 0 0 1 60,25" fill="none" stroke="#fde047" stroke-width="3.2" stroke-linecap="round"/>
            <polygon points="62,28 53,26 60,19" fill="#fde047"/>
            <path d="M58,58 A24,24 0 0 1 20,55" fill="none" stroke="#99f6e4" stroke-width="3.2" stroke-linecap="round"/>
            <polygon points="18,52 27,54 20,61" fill="#99f6e4"/>
            <!-- Tumbling 3D letter tiles -->
            <g transform="translate(14,29) rotate(-13)">
              <rect width="20" height="20" rx="5.5" fill="#ffffff" stroke="#0f766e" stroke-width="1.6"/>
              <text x="10" y="14.5" text-anchor="middle" fill="#0f766e" font-size="13" font-weight="900" font-family="Plus Jakarta Sans,sans-serif">K</text>
            </g>
            <g transform="translate(31,24) rotate(7)">
              <rect width="21" height="21" rx="5.5" fill="#fef08a" stroke="#b45309" stroke-width="1.6"/>
              <text x="10.5" y="15.2" text-anchor="middle" fill="#92400e" font-size="13.5" font-weight="900" font-family="Plus Jakarta Sans,sans-serif">A</text>
            </g>
            <g transform="translate(46,35) rotate(-9)">
              <rect width="20" height="20" rx="5.5" fill="#ffffff" stroke="#0f766e" stroke-width="1.6"/>
              <text x="10" y="14.5" text-anchor="middle" fill="#0f766e" font-size="13" font-weight="900" font-family="Plus Jakarta Sans,sans-serif">L</text>
            </g>
            ${rim}
          </svg>
        `;

      case "speed_blitz":
        return `
          <svg viewBox="0 0 80 80" class="w-full h-full block" aria-hidden="true">
            <defs>
              <linearGradient id="gl_sb_bg_${u}" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#fb923c"/>
                <stop offset="50%" stop-color="#ea580c"/>
                <stop offset="100%" stop-color="#9a3412"/>
              </linearGradient>
              <linearGradient id="gl_sb_bolt_${u}" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#fef9c3"/>
                <stop offset="100%" stop-color="#facc15"/>
              </linearGradient>
            </defs>
            <rect width="80" height="80" rx="22" fill="url(#gl_sb_bg_${u})"/>
            ${gloss}
            <!-- Racing stopwatch shell -->
            <rect x="34" y="10" width="12" height="5" rx="2.5" fill="#fed7aa"/>
            <circle cx="40" cy="43" r="24" fill="rgba(15,23,42,0.34)" stroke="#ffedd5" stroke-width="3.2"/>
            <circle cx="40" cy="43" r="18.5" fill="none" stroke="rgba(254,215,170,0.45)" stroke-width="2" stroke-dasharray="3 4.2"/>
            <!-- Massive electrifying lightning bolt -->
            <polygon points="44,17 25,45 38,45 33,67 56,37 43,37" fill="url(#gl_sb_bolt_${u})" stroke="#7c2d12" stroke-width="2" stroke-linejoin="round"/>
            <!-- Energy sparks -->
            <circle cx="17" cy="26" r="2.4" fill="#fef08a"/>
            <circle cx="64" cy="54" r="2.6" fill="#fef08a"/>
            ${rim}
          </svg>
        `;

      case "true_false":
        return `
          <svg viewBox="0 0 80 80" class="w-full h-full block" aria-hidden="true">
            <defs>
              <clipPath id="gl_tf_clip_${u}">
                <rect width="80" height="80" rx="22"/>
              </clipPath>
              <linearGradient id="gl_tf_yes_${u}" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#4ade80"/>
                <stop offset="100%" stop-color="#15803d"/>
              </linearGradient>
              <linearGradient id="gl_tf_no_${u}" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#fb7185"/>
                <stop offset="100%" stop-color="#be123c"/>
              </linearGradient>
            </defs>
            <g clip-path="url(#gl_tf_clip_${u})">
              <!-- Split Emerald / Crimson duotone -->
              <polygon points="0,0 80,0 0,80" fill="url(#gl_tf_yes_${u})"/>
              <polygon points="80,0 80,80 0,80" fill="url(#gl_tf_no_${u})"/>
              <!-- Gleaming diagonal slash divider -->
              <line x1="76" y1="4" x2="4" y2="76" stroke="#ffffff" stroke-width="4.5" opacity="0.92"/>
              ${gloss}
              <!-- Bold Checkmark -->
              <path d="M14,27 L22,35 L36,19" fill="none" stroke="#ffffff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
              <!-- Bold X -->
              <path d="M47,47 L63,63 M63,47 L47,63" fill="none" stroke="#ffffff" stroke-width="5.8" stroke-linecap="round"/>
            </g>
            ${rim}
          </svg>
        `;

      case "sentence_builder":
      default:
        return `
          <svg viewBox="0 0 80 80" class="w-full h-full block" aria-hidden="true">
            <defs>
              <linearGradient id="gl_snb_bg_${u}" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#22d3ee"/>
                <stop offset="55%" stop-color="#0284c7"/>
                <stop offset="100%" stop-color="#0c4a6e"/>
              </linearGradient>
            </defs>
            <rect width="80" height="80" rx="22" fill="url(#gl_snb_bg_${u})"/>
            ${gloss}
            <!-- Colorful interlocking word-block sentence bricks -->
            <rect x="11" y="19" width="26" height="15" rx="6" fill="#fef08a" stroke="#ca8a04" stroke-width="1.4"/>
            <rect x="17" y="25" width="14" height="3.2" rx="1.6" fill="#92400e"/>

            <rect x="41" y="19" width="28" height="15" rx="6" fill="#ffffff" stroke="#0369a1" stroke-width="1.4"/>
            <rect x="47" y="25" width="16" height="3.2" rx="1.6" fill="#0284c7"/>

            <rect x="11" y="39" width="36" height="15" rx="6" fill="#ffffff" stroke="#0369a1" stroke-width="1.4"/>
            <rect x="17" y="45" width="24" height="3.2" rx="1.6" fill="#0369a1"/>

            <rect x="51" y="39" width="18" height="15" rx="6" fill="#86efac" stroke="#15803d" stroke-width="1.4"/>
            <path d="M56.5,46.8 L59,49.4 L64.5,43.8" fill="none" stroke="#14532d" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>

            <!-- Speech tail / flow bar -->
            <rect x="19" y="59" width="42" height="7" rx="3.5" fill="rgba(255,255,255,0.34)"/>
            <rect x="19" y="59" width="28" height="7" rx="3.5" fill="#fde047"/>
            ${rim}
          </svg>
        `;
    }
  }

  // =========================================================================
  // TAP-ORIGIN GAME THEME BACKDROP CONTROLLER (HUB + IN-LESSON + IN-REVIEW)
  // =========================================================================
  let lastTapPoint = null;
  let themeBackdropAnim = null;
  let tapTrackerBound = false;

  function bindGlobalTapTracker() {
    if (tapTrackerBound) return;
    tapTrackerBound = true;
    document.addEventListener(
      "pointerdown",
      (e) => {
        if (typeof e.clientX === "number" && typeof e.clientY === "number") {
          lastTapPoint = { x: e.clientX, y: e.clientY, ts: performance.now() };
        }
      },
      { capture: true, passive: true }
    );
  }

  function extractOriginFromEvent(e, fallbackEl) {
    if (e && typeof e.clientX === "number" && typeof e.clientY === "number" && (e.clientX !== 0 || e.clientY !== 0)) {
      return { x: e.clientX, y: e.clientY };
    }
    if (fallbackEl && typeof fallbackEl.getBoundingClientRect === "function") {
      const r = fallbackEl.getBoundingClientRect();
      if (r.width > 0 || r.height > 0) {
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      }
    }
    if (lastTapPoint && performance.now() - lastTapPoint.ts < 1800) {
      return { x: lastTapPoint.x, y: lastTapPoint.y };
    }
    return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  }

  function resolveThemeOrigin(explicitOrigin) {
    if (explicitOrigin && Number.isFinite(explicitOrigin.x) && Number.isFinite(explicitOrigin.y)) {
      return explicitOrigin;
    }
    if (lastTapPoint && performance.now() - lastTapPoint.ts < 1800) {
      return { x: lastTapPoint.x, y: lastTapPoint.y };
    }
    const activeEl = document.activeElement;
    if (activeEl && activeEl !== document.body && typeof activeEl.getBoundingClientRect === "function") {
      const r = activeEl.getBoundingClientRect();
      if (r.width > 0 || r.height > 0) {
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      }
    }
    return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  }

  function ensureGameThemeBackdrop() {
    let el = document.getElementById("gameThemeBackdrop");
    if (!el) {
      el = document.createElement("div");
      el.id = "gameThemeBackdrop";
      el.setAttribute("aria-hidden", "true");
      el.innerHTML = `<div class="game-bg-flow"></div><div class="game-bg-orb game-bg-orb-a"></div><div class="game-bg-orb game-bg-orb-b"></div><div class="game-bg-sheen"></div>`;
      document.body.prepend(el);
    }
    return el;
  }

  function activateGameTheme(gameId, explicitOrigin) {
    const el = ensureGameThemeBackdrop();
    const { x, y } = resolveThemeOrigin(explicitOrigin);
    const vw = window.innerWidth || 1024;
    const vh = window.innerHeight || 768;
    const ox = Math.max(0, Math.min(vw, x));
    const oy = Math.max(0, Math.min(vh, y));
    const maxR = Math.ceil(Math.hypot(Math.max(ox, vw - ox), Math.max(oy, vh - oy))) + 24;

    if (themeBackdropAnim) {
      themeBackdropAnim.cancel();
      themeBackdropAnim = null;
    }

    el.dataset.gameTheme = gameId || "falling_words";
    el.style.display = "block";
    el.style.opacity = "1";
    el.classList.add("is-visible");
    document.body.classList.add("game-theme-active");

    const reduced =
      window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || typeof el.animate !== "function") {
      el.style.clipPath = "none";
      return;
    }

    el.style.clipPath = `circle(0px at ${ox.toFixed(1)}px ${oy.toFixed(1)}px)`;
    const anim = el.animate(
      [
        { clipPath: `circle(0px at ${ox.toFixed(1)}px ${oy.toFixed(1)}px)`, opacity: 0.88 },
        { clipPath: `circle(${maxR}px at ${ox.toFixed(1)}px ${oy.toFixed(1)}px)`, opacity: 1 },
      ],
      {
        duration: 540,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        fill: "forwards",
      }
    );
    themeBackdropAnim = anim;
    anim.onfinish = () => {
      if (themeBackdropAnim === anim) {
        el.style.clipPath = "none";
        el.style.opacity = "1";
        anim.cancel();
        themeBackdropAnim = null;
      }
    };
  }

  function deactivateGameTheme() {
    const el = document.getElementById("gameThemeBackdrop");
    document.body.classList.remove("game-theme-active");
    if (!el || (!el.classList.contains("is-visible") && el.style.display !== "block")) {
      if (el) {
        el.style.display = "none";
        el.style.opacity = "0";
        el.style.clipPath = "none";
      }
      return;
    }

    if (themeBackdropAnim) {
      themeBackdropAnim.cancel();
      themeBackdropAnim = null;
    }

    const reduced =
      window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || typeof el.animate !== "function") {
      el.classList.remove("is-visible");
      el.style.display = "none";
      el.style.opacity = "0";
      el.style.clipPath = "none";
      return;
    }

    const anim = el.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: 240,
      easing: "ease-out",
      fill: "forwards",
    });
    themeBackdropAnim = anim;
    anim.onfinish = () => {
      if (themeBackdropAnim === anim) {
        el.classList.remove("is-visible");
        el.style.display = "none";
        el.style.opacity = "0";
        el.style.clipPath = "none";
        anim.cancel();
        themeBackdropAnim = null;
      }
    };
  }

  // =========================================================================
  // HUB VIEW RENDERER
  // =========================================================================
  function renderHub() {
    cleanupTimers();
    if (activeGame && typeof fx().stopMusic === "function") fx().stopMusic();
    activeGame = null;
    checkpointContext = null;
    setActiveState(false);
    hideHeaderGameControls();
    deactivateGameTheme();

    const hubEl = document.getElementById("gamesHubWrap");
    const stageEl = document.getElementById("gamesStageWrap");
    if (!hubEl || !stageEl) return;

    hubEl.classList.remove("hidden");
    stageEl.classList.add("hidden");
    stageEl.innerHTML = "";

    const accentMap = {
      emerald: { color: "#10b981", glow: "rgba(16, 185, 129, 0.36)", text: "text-emerald-600" },
      sky: { color: "#0284c7", glow: "rgba(2, 132, 199, 0.36)", text: "text-sky-600" },
      violet: { color: "#7c3aed", glow: "rgba(124, 58, 237, 0.36)", text: "text-violet-600" },
      amber: { color: "#f59e0b", glow: "rgba(245, 158, 11, 0.38)", text: "text-amber-600" },
      teal: { color: "#0d9488", glow: "rgba(13, 148, 136, 0.36)", text: "text-teal-600" },
      orange: { color: "#ea580c", glow: "rgba(234, 88, 12, 0.38)", text: "text-orange-600" },
      rose: { color: "#e11d48", glow: "rgba(225, 29, 72, 0.36)", text: "text-rose-600" },
      cyan: { color: "#0891b2", glow: "rgba(8, 145, 178, 0.36)", text: "text-cyan-600" },
    };

    const gridEl = document.getElementById("gamesCatalogGrid");
    if (gridEl) {
      gridEl.innerHTML = GAME_CATALOG.map((g) => {
        const a = accentMap[g.accent] || accentMap.emerald;
        const best = gameScores.bests[g.id];
        return `
          <button type="button" data-game-id="${g.id}" class="game-tile group min-w-0" style="--tile-accent: ${a.color}; --tile-glow: ${a.glow};">
            ${
              best
                ? `<span class="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-500/15 text-amber-600 tabular-nums">&starf; ${best}</span>`
                : ""
            }
            <div class="game-tile-logo shrink-0">
              ${renderGameLogoSvg(g.id)}
            </div>
            <div class="min-w-0 w-full space-y-0.5">
              <div class="word-headword game-tile-title font-extrabold tracking-tight leading-snug">${esc(g.title)}</div>
              <div class="game-tile-tag text-[10px] font-extrabold uppercase tracking-wider ${a.text} opacity-90" data-accent="${g.accent}">${esc(g.tag)}</div>
            </div>
          </button>
        `;
      }).join("");
    }
  }

  function hydrateIconsIn(rootEl) {
    if (!window.lucide || !rootEl) return;
    if (!rootEl.querySelector("[data-lucide]")) return;
    try {
      lucide.createIcons({ root: rootEl });
    } catch (_) {
      lucide.createIcons();
    }
  }

  function bindHeaderGameControls() {
    const groupEl = document.getElementById("headerGameGroup");
    if (!groupEl || groupEl.dataset.bound === "1") return;
    groupEl.dataset.bound = "1";

    const backBtn = document.getElementById("headerGameBackBtn");
    if (backBtn) {
      backBtn.addEventListener("click", () => {
        fx().click();
        if (checkpointContext) {
          const onBack = checkpointContext.onBack;
          stopActiveGame();
          if (typeof onBack === "function") onBack();
        } else {
          renderHub();
        }
      });
    }

    const restartBtn = document.getElementById("headerGameRestartBtn");
    if (restartBtn) {
      restartBtn.addEventListener("click", (e) => {
        fx().click();
        const origin = extractOriginFromEvent(e, e.currentTarget);
        if (checkpointContext) {
          launchCheckpointGame(Object.assign({}, checkpointContext, { origin }));
        } else if (activeGame) {
          launchGame(activeGame, origin);
        }
      });
    }
  }

  function showHeaderGameControls() {
    bindHeaderGameControls();
    const groupEl = document.getElementById("headerGameGroup");
    if (!groupEl) return;
    groupEl.classList.remove("hidden");
    hydrateIconsIn(groupEl);
  }

  function hideHeaderGameControls() {
    const groupEl = document.getElementById("headerGameGroup");
    if (groupEl) groupEl.classList.add("hidden");
  }

  // =========================================================================
  // SHARED GAME SHELL & END-OF-RUN SUMMARY
  // =========================================================================
  function mountGameShell(meta, statsHtml, bodyHtml, poolInfo) {
    const isCheckpoint = Boolean(checkpointContext);
    const stageEl = isCheckpoint
      ? checkpointContext.containerEl
      : document.getElementById("gamesStageWrap");

    if (!isCheckpoint) {
      const hubEl = document.getElementById("gamesHubWrap");
      if (hubEl) hubEl.classList.add("hidden");
    }
    if (!stageEl) return;
    stageEl.classList.remove("hidden");

    stageEl.innerHTML = `
      <div class="max-w-3xl mx-auto space-y-3 sm:space-y-4 fade-in" id="activeGameRoot" data-game="${meta.id}" data-checkpoint="${isCheckpoint ? "1" : "0"}">
        <!-- Unified Compact Game Stats Bar -->
        <div class="surface-card game-panel-card bg-white rounded-2xl border-2 ${isCheckpoint ? "border-emerald-300" : "border-slate-200"} px-3.5 py-2.5 sm:px-5 sm:py-3 flex items-center justify-around sm:justify-evenly gap-3 sm:gap-6" id="gameHudStats">
          ${statsHtml}
        </div>

        <!-- Game Playfield -->
        <div id="gamePlayfield" class="relative">
          ${bodyHtml}
        </div>

        <!-- End Summary Overlay (hidden until win / game over) -->
        <div id="gameResultCard" class="hidden surface-card game-panel-card bg-white rounded-3xl border-2 border-emerald-200 p-6 sm:p-7 text-center space-y-4 fade-in"></div>
      </div>
    `;

    showHeaderGameControls();
    hydrateIconsIn(stageEl);
  }

  function finishGame({ gameId, victory, score, metricLabel, metricValue, xpEarned, subtitle }) {
    cleanupTimers();
    const keepPirateMusic = Boolean(checkpointContext && checkpointContext.keepPirateTheme);
    if (!keepPirateMusic && typeof fx().stopMusic === "function") fx().stopMusic();
    document.body.dataset.gameState = "gameover";

    const isCheckpoint = Boolean(checkpointContext);
    const isReviewFinale = Boolean(checkpointContext && checkpointContext.isReviewFinale);
    const continueBtnText = (checkpointContext && checkpointContext.continueLabel)
      || (isReviewFinale ? "Finish Review →" : "Continue Lesson →");
    const prevBest = gameScores.bests[gameId] || 0;
    const isNewBest = score > prevBest;
    if (isNewBest) gameScores.bests[gameId] = score;
    gameScores.played = (gameScores.played || 0) + 1;
    saveGameScores();

    const xp = Math.max(5, Math.round(xpEarned || Math.min(80, Math.max(10, score / 8))));
    if (host && host.awardGameXp && xp > 0) {
      host.awardGameXp(xp);
    }

    if (victory || score >= 60) {
      fx().fanfare();
      fx().confetti(80);
    } else {
      fx().gameOver();
    }

    const playfield = document.getElementById("gamePlayfield");
    const resultEl = document.getElementById("gameResultCard");
    if (playfield) playfield.classList.add("hidden");
    if (!resultEl) return;

    const headingText = isReviewFinale
      ? (victory ? "Review Challenge Cleared!" : "Review Challenge Complete!")
      : isCheckpoint
        ? (victory ? "Checkpoint Cleared!" : "Checkpoint Complete!")
        : (victory ? "Maayo Kaayo! Victory!" : "Round Complete!");

    resultEl.classList.remove("hidden");
    resultEl.innerHTML = `
      <div class="w-16 h-16 mx-auto rounded-3xl ${victory ? "bg-amber-100 text-amber-500" : "bg-sky-100 text-sky-600"} flex items-center justify-center game-icon-box">
        <i data-lucide="${victory ? "trophy" : "flag"}" class="w-9 h-9"></i>
      </div>
      <div>
        <h2 class="word-headword text-2xl font-black">${headingText}</h2>
        <p class="word-sub text-sm mt-1">${esc(subtitle || "Great vocabulary recall practice!")}</p>
        ${isNewBest ? `<div class="mt-2 text-xs font-extrabold text-amber-600 uppercase tracking-wider">New Personal Best!</div>` : ""}
      </div>
      <div class="grid grid-cols-3 gap-2.5 max-w-md mx-auto py-1">
        <div class="entry-field text-center py-3">
          <div class="font-mono-num text-xl sm:text-2xl font-black text-emerald-600">${score}</div>
          <div class="entry-field-label mt-0.5">Score</div>
        </div>
        <div class="entry-field text-center py-3">
          <div class="font-mono-num text-xl sm:text-2xl font-black text-amber-600">+${xp} XP</div>
          <div class="entry-field-label mt-0.5">Earned</div>
        </div>
        <div class="entry-field text-center py-3">
          <div class="font-mono-num text-xl sm:text-2xl font-black text-sky-600">${esc(String(metricValue))}</div>
          <div class="entry-field-label mt-0.5">${esc(metricLabel)}</div>
        </div>
      </div>
      <div class="flex flex-wrap justify-center gap-2.5 pt-2">
        ${
          isCheckpoint
            ? `
              <button type="button" id="checkpointContinueBtn" class="duo-btn w-full sm:w-auto px-6 py-3 rounded-2xl bg-[#58cc02] hover:bg-[#4ec000] text-white font-extrabold text-sm uppercase border-b-4 border-[#46a302]">
                ${esc(continueBtnText)}
              </button>
              ${
                victory
                  ? ""
                  : `<button type="button" id="gamePlayAgainBtn" class="surface-card game-outline-btn w-full sm:w-auto px-5 py-3 rounded-2xl border-2 border-slate-200 font-extrabold text-sm hover:border-emerald-400">
                      Replay Mini-Game
                    </button>`
              }
            `
            : `
              <button type="button" id="gamePlayAgainBtn" data-start="true" class="duo-btn w-full sm:w-auto px-6 py-3 rounded-2xl bg-[#58cc02] hover:bg-[#4ec000] text-white font-extrabold text-sm uppercase border-b-4 border-[#46a302]">
                Play Again
              </button>
              <button type="button" id="gameReturnHubBtn" class="surface-card game-outline-btn w-full sm:w-auto px-5 py-3 rounded-2xl border-2 border-slate-200 font-extrabold text-sm hover:border-emerald-400">
                All Games
              </button>
            `
        }
      </div>
    `;

    if (isCheckpoint) {
      const ctx = checkpointContext;
      const continueBtn = document.getElementById("checkpointContinueBtn");
      if (continueBtn) {
        continueBtn.addEventListener("click", () => {
          fx().click();
          const cb = ctx && ctx.onComplete;
          stopActiveGame();
          if (cb) {
            cb({ gameId, victory, score, xpEarned: xp, metricLabel, metricValue });
          }
        });
      }
      const replayBtn = document.getElementById("gamePlayAgainBtn");
      if (replayBtn) {
        replayBtn.addEventListener("click", (e) => {
          fx().click();
          const origin = extractOriginFromEvent(e, e.currentTarget);
          launchCheckpointGame(Object.assign({}, ctx, { origin }));
        });
      }
    } else {
      document.getElementById("gamePlayAgainBtn").addEventListener("click", (e) => {
        fx().click();
        const origin = extractOriginFromEvent(e, e.currentTarget);
        launchGame(gameId, origin);
      });
      document.getElementById("gameReturnHubBtn").addEventListener("click", () => {
        fx().click();
        renderHub();
      });
    }
    hydrateIconsIn(resultEl);
  }

  // =========================================================================
  // GAME 1: FALLING WORDS (Real-Time Arcade Recall)
  // =========================================================================
  function startFallingWords(poolInfo) {
    const meta = GAME_CATALOG.find((g) => g.id === "falling_words");
    const pool = poolInfo.playableWords;
    const isCheckpoint = Boolean(poolInfo.isCheckpoint);
    const checkpointTarget = isCheckpoint ? 6 : 0;

    const statsHtml = `
      <div class="text-center"><div class="text-[10px] font-extrabold uppercase word-sub">Score</div><div id="fwScore" class="font-mono-num text-lg font-black text-emerald-600">0</div></div>
      <div class="text-center"><div class="text-[10px] font-extrabold uppercase word-sub">Combo</div><div id="fwCombo" class="font-mono-num text-lg font-black text-amber-500">0×</div></div>
      <div class="text-center"><div class="text-[10px] font-extrabold uppercase word-sub">Lives</div><div id="fwLives" class="font-mono-num text-base font-black text-rose-500">❤️❤️❤️</div></div>
    `;

    const bodyHtml = `
      <div class="space-y-3">
        <div id="fwArena" class="relative h-[300px] sm:h-[340px] rounded-3xl overflow-hidden border-2 border-slate-800 bg-gradient-to-b from-slate-900 via-slate-900 to-slate-950 shadow-inner select-none">
          <!-- Subtle grid lines -->
          <div class="absolute inset-0 opacity-15 pointer-events-none" style="background-image:linear-gradient(to right, rgba(148,163,184,0.25) 1px, transparent 1px),linear-gradient(to bottom, rgba(148,163,184,0.25) 1px, transparent 1px);background-size:48px 48px;"></div>
          <!-- Wave badge -->
          <div id="fwWaveBadge" class="absolute top-3 left-3 text-[11px] font-extrabold uppercase tracking-wider text-sky-300/90 tabular-nums pointer-events-none">${isCheckpoint ? `Checkpoint Goal · 0 / ${checkpointTarget} words` : "Wave 1 · Target lowest word"}</div>
          <!-- Falling words container -->
          <div id="fwWordsLayer" class="absolute inset-0 pointer-events-none"></div>
          <!-- Danger zone line -->
          <div class="absolute bottom-0 left-0 right-0 h-8 bg-gradient-to-t from-rose-600/35 to-transparent border-t-2 border-dashed border-rose-500/70 flex items-center justify-center pointer-events-none">
            <span class="text-[10px] font-extrabold uppercase tracking-widest text-rose-300">Danger Line</span>
          </div>
        </div>

        <div class="surface-card game-panel-card bg-white rounded-2xl border-2 border-slate-200 p-3 sm:p-4 space-y-2.5">
          <div class="flex items-center justify-between gap-2 min-w-0">
            <div id="fwDirPill" class="shrink-0">${renderDirPill("Cebuano", "English")}</div>
            <div id="fwLockedWord" class="font-black text-sm sm:text-base text-emerald-600 min-w-0 flex flex-col items-end text-right">—</div>
          </div>
          <div id="fwChoices" class="grid grid-cols-1 sm:grid-cols-2 gap-2"></div>
        </div>
      </div>
    `;

    mountGameShell(meta, statsHtml, bodyHtml, poolInfo);

    let score = 0;
    let combo = 0;
    let bestCombo = 0;
    let cleared = 0;
    let lives = 3;
    let wave = 1;
    let spawnTimer = 0;
    let nextWordId = 1;
    let lockedId = null;
    let currentChoices = [];
    let entities = [];
    let lastTs = performance.now();
    let ended = false;
    let hitstop = 0;

    const arenaEl = document.getElementById("fwArena");
    const layerEl = document.getElementById("fwWordsLayer");
    const choicesEl = document.getElementById("fwChoices");
    const lockedLabel = document.getElementById("fwLockedWord");
    const dirPillEl = document.getElementById("fwDirPill");
    let cachedArenaH = arenaEl.clientHeight || 320;
    resizeHandler = () => {
      if (arenaEl && arenaEl.isConnected) {
        cachedArenaH = arenaEl.clientHeight || 320;
      }
    };
    window.addEventListener("resize", resizeHandler, { passive: true });

    function updateHud() {
      const sEl = document.getElementById("fwScore");
      const cEl = document.getElementById("fwCombo");
      const lEl = document.getElementById("fwLives");
      const wEl = document.getElementById("fwWaveBadge");
      if (sEl) sEl.textContent = String(score);
      if (cEl) cEl.textContent = `${combo}×`;
      if (lEl) lEl.textContent = "❤️".repeat(Math.max(0, lives)) + "🖤".repeat(Math.max(0, 3 - lives));
      if (wEl) wEl.textContent = isCheckpoint ? `Checkpoint Goal · ${cleared} / ${checkpointTarget} words` : `Wave ${wave} · Cleared ${cleared}`;
    }

    function spawnWord() {
      if (entities.length >= 4) return;
      const activeRanks = new Set(entities.map((e) => e.entry.rank));
      const available = pool.filter((w) => !activeRanks.has(w.rank));
      const entry = (available.length ? available : pool)[Math.floor(Math.random() * (available.length || pool.length))];
      const item = pickRandomDirection(entry, { maxLen: 44 });
      const pillPrompt = compactMeaning(item.promptText, 24);
      const lane = (nextWordId % 3); // 0, 1, 2 spread lanes
      const xPct = lane === 0 ? 22 + Math.random() * 10 : lane === 1 ? 45 + Math.random() * 10 : 68 + Math.random() * 10;
      const speed = 28 + Math.min(48, wave * 5.5) + Math.random() * 8;

      const el = document.createElement("div");
      el.className = "fw-word-pill absolute px-3.5 py-1.5 rounded-2xl border-2 border-slate-600 bg-slate-800/90 text-slate-200 font-bold text-sm shadow whitespace-nowrap max-w-[78%] truncate opacity-85";
      el.style.left = `${xPct}%`;
      el.style.willChange = "transform";
      el.style.transform = `translate3d(-50%, -12px, 0)`;
      el.textContent = pillPrompt;
      layerEl.appendChild(el);

      entities.push({
        id: nextWordId++,
        entry,
        item,
        pillPrompt,
        xPct,
        y: -12,
        speed,
        el,
      });
      fx().whoosh();
      syncLockedTarget(true);
    }

    function syncLockedTarget(forceStyle) {
      if (entities.length === 0) {
        if (lockedId !== null || forceStyle) {
          lockedId = null;
          lockedLabel.textContent = "Incoming...";
          choicesEl.innerHTML = "";
        }
        return;
      }
      // Find lowest (highest y) falling word without mutating DOM unless locked target changed
      let target = entities[0];
      for (let i = 1; i < entities.length; i++) {
        if (entities[i].y > target.y) target = entities[i];
      }
      const changed = target.id !== lockedId;
      if (!changed && !forceStyle) return;
      lockedId = target.id;

      entities.forEach((e) => {
        if (e.id === lockedId) {
          e.el.className = "fw-word-pill absolute px-4 py-2 rounded-2xl border-2 border-emerald-400 bg-emerald-950/95 text-emerald-100 font-black text-base shadow-xl whitespace-nowrap max-w-[82%] truncate z-10";
        } else {
          e.el.className = "fw-word-pill absolute px-3.5 py-1.5 rounded-2xl border-2 border-slate-600 bg-slate-800/90 text-slate-200 font-bold text-sm shadow whitespace-nowrap max-w-[78%] truncate opacity-85";
        }
      });

      if (changed) {
        if (dirPillEl) dirPillEl.innerHTML = renderDirPill(target.item.fromLang, target.item.toLang);
        lockedLabel.innerHTML = renderGameMeaningHtml(target.item.promptText, target.item.promptNotes, {
          lang: target.item.fromLang,
          compact: true,
          textClass: "block truncate",
        });
        const dists = pickChoiceDistractors(target.entry, pool, 3, target.item.toLang, 44);
        currentChoices = shuffle([
          { text: target.item.answerText, notes: target.item.answerNotes, correct: true },
          ...dists.map((d) => ({ text: d.text, notes: d.notes, correct: false })),
        ]);
        const hasMeaningChoices = target.item.toLang !== "Cebuano";
        const btnHeightCls = hasMeaningChoices ? "game-choice-meaning py-2" : "game-choice-word py-2.5";
        choicesEl.innerHTML = currentChoices.map((c, idx) => `
          <button type="button" data-idx="${idx}" class="duo-btn surface-card text-left px-3.5 ${btnHeightCls} rounded-2xl border-2 border-slate-200 border-b-4 hover:border-emerald-400 bg-white font-bold text-xs sm:text-sm flex items-center gap-2.5 min-w-0 transition-colors">
            <span class="w-6 h-6 rounded-lg border border-slate-300 text-[11px] font-black flex items-center justify-center shrink-0 opacity-70">${idx + 1}</span>
            <span class="min-w-0 flex-1">
              ${hasMeaningChoices
                ? renderGameMeaningHtml(c.text, c.notes, { lang: target.item.toLang, compact: true, textClass: "block leading-tight line-clamp-2 break-words" })
                : `<span class="block leading-snug truncate">${esc(c.text)}</span>`
              }
            </span>
          </button>
        `).join("");
      }
    }

    function handleChoice(idx, btnEl) {
      if (ended || lockedId === null) return;
      const choice = currentChoices[idx];
      const targetIdx = entities.findIndex((e) => e.id === lockedId);
      if (!choice || targetIdx === -1) return;
      const target = entities[targetIdx];

      if (choice.correct) {
        combo++;
        if (combo > bestCombo) bestCombo = combo;
        cleared++;
        wave = 1 + Math.floor(cleared / 5);
        const pts = 10 + Math.min(20, combo * 2);
        score += pts;
        hitstop = 0.045;

        const rect = target.el.getBoundingClientRect();
        fx().laser();
        fx().burst(rect.left + rect.width / 2, rect.top + rect.height / 2, combo >= 5 ? "#ffc800" : "#58cc02", 20);
        fx().floatingText(rect.left + rect.width / 2, rect.top, `+${pts}`, combo >= 5 ? "#ffc800" : "#58cc02");
        if (combo === 3 || combo === 5 || combo === 10) fx().comboMilestone(combo);

        target.el.remove();
        entities.splice(targetIdx, 1);
        updateHud();
        if (isCheckpoint && cleared >= checkpointTarget) {
          ended = true;
          addTimeout(() => {
            finishGame({
              gameId: "falling_words",
              victory: true,
              score,
              metricLabel: "Words Caught",
              metricValue: `${cleared}/${checkpointTarget}`,
              xpEarned: Math.min(45, 14 + cleared * 3),
              subtitle: `You caught all ${cleared} falling lesson words (Best combo ${bestCombo}×)!`,
            });
          }, 360);
          return;
        }
        if (entities.length === 0) spawnWord();
        else syncLockedTarget(true);
      } else {
        combo = 0;
        if (btnEl) {
          btnEl.classList.add("fw-choice-wrong");
          fx().shake(btnEl);
        }
        fx().wrong();
        fx().screenFlash("danger");
        // Penalty: word drops faster slightly
        target.y += 28;
        updateHud();
      }
    }

    choicesEl.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-idx]");
      if (!btn) return;
      handleChoice(Number(btn.dataset.idx), btn);
    });

    keydownHandler = (e) => {
      if (["1", "2", "3", "4"].includes(e.key)) {
        const idx = Number(e.key) - 1;
        const btn = choicesEl.querySelector(`button[data-idx="${idx}"]`);
        handleChoice(idx, btn);
      }
    };
    window.addEventListener("keydown", keydownHandler);

    function tick(ts) {
      if (ended || !arenaEl.isConnected) return;
      const rawDt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;

      if (hitstop > 0) {
        hitstop -= rawDt;
        rafId = requestAnimationFrame(tick);
        return;
      }

      const dangerY = cachedArenaH - 42;

      spawnTimer -= rawDt;
      const spawnGap = Math.max(1.85, 3.6 - wave * 0.25);
      if (spawnTimer <= 0 && entities.length < 3) {
        spawnWord();
        spawnTimer = spawnGap;
      }

      let lostLife = false;
      for (let i = entities.length - 1; i >= 0; i--) {
        const ent = entities[i];
        ent.y += ent.speed * rawDt;
        ent.el.style.transform = `translate3d(-50%, ${ent.y.toFixed(1)}px, 0)`;
        if (ent.y >= dangerY) {
          const r = ent.el.getBoundingClientRect();
          fx().burst(r.left + r.width / 2, r.top, "#f43f5e", 16);
          fx().floatingText(r.left + r.width / 2, r.top - 10, `${ent.item.promptText} = ${ent.item.answerText}`, "#f43f5e");
          ent.el.remove();
          entities.splice(i, 1);
          lives--;
          combo = 0;
          lostLife = true;
        }
      }

      if (lostLife) {
        fx().wrong();
        fx().screenFlash("danger");
        fx().shake(arenaEl);
        updateHud();
        if (lives <= 0) {
          ended = true;
          addTimeout(() => {
            finishGame({
              gameId: "falling_words",
              victory: isCheckpoint ? cleared >= Math.ceil(checkpointTarget * 0.5) : cleared >= 15,
              score,
              metricLabel: "Words Caught",
              metricValue: isCheckpoint ? `${cleared}/${checkpointTarget}` : cleared,
              xpEarned: Math.min(75, 10 + cleared * 3),
              subtitle: `You caught ${cleared} falling Cebuano words (Best combo ${bestCombo}×, Wave ${wave}).`,
            });
          }, 420);
          return;
        }
        if (entities.length === 0) spawnWord();
        else syncLockedTarget(true);
      } else if (entities.length > 0) {
        syncLockedTarget(false);
      }

      rafId = requestAnimationFrame(tick);
    }

    updateHud();
    spawnWord();
    spawnTimer = 2.8;
    lastTs = performance.now();
    rafId = requestAnimationFrame(tick);
  }

  // =========================================================================
  // GAME 2: CEBUANO CROSSWORD (Intersecting Meaning Puzzle)
  // =========================================================================
  function generateCrossword(pool, maxWords = 7) {
    const candidates = shuffle(pool.filter((w) => {
      const l = normLetters(w.word);
      return l.length >= 2 && l.length <= 10;
    }));
    const unique = [];
    const seen = new Set();
    for (const entry of candidates) {
      const letters = normLetters(entry.word);
      if (!seen.has(letters)) {
        seen.add(letters);
        unique.push({ entry, letters });
      }
    }
    unique.sort((a, b) => {
      const sc = (n) => (n >= 4 && n <= 8 ? 0 : n === 3 ? 1 : 2);
      return sc(a.letters.length) - sc(b.letters.length);
    });
    if (!unique.length) return { rows: 0, cols: 0, grid: [], cellNumbers: [], placements: [] };

    const BOARD = 15;

    function runAttempt(ordered) {
      const board = Array.from({ length: BOARD }, () => Array(BOARD).fill(null));
      const placed = [];
      let totalHits = 0;

      function canPlace(letters, row, col, dir) {
        const dr = dir === "down" ? 1 : 0;
        const dc = dir === "across" ? 1 : 0;
        const endR = row + dr * (letters.length - 1);
        const endC = col + dc * (letters.length - 1);
        if (row < 0 || col < 0 || endR >= BOARD || endC >= BOARD) return -1;
        if (row - dr >= 0 && col - dc >= 0 && board[row - dr][col - dc] !== null) return -1;
        if (endR + dr < BOARD && endC + dc < BOARD && board[endR + dr][endC + dc] !== null) return -1;

        let hits = 0;
        for (let i = 0; i < letters.length; i++) {
          const r = row + dr * i;
          const c = col + dc * i;
          const cur = board[r][c];
          if (cur !== null) {
            if (cur !== letters[i]) return -1;
            hits++;
          } else if (dir === "across") {
            if (r > 0 && board[r - 1][c] !== null) return -1;
            if (r < BOARD - 1 && board[r + 1][c] !== null) return -1;
          } else {
            if (c > 0 && board[r][c - 1] !== null) return -1;
            if (c < BOARD - 1 && board[r][c + 1] !== null) return -1;
          }
        }
        return hits;
      }

      function commit(cand, row, col, dir) {
        const dr = dir === "down" ? 1 : 0;
        const dc = dir === "across" ? 1 : 0;
        for (let i = 0; i < cand.letters.length; i++) {
          board[row + dr * i][col + dc * i] = cand.letters[i];
        }
        placed.push({ ...cand, row, col, dir });
      }

      const first = ordered[0];
      commit(first, Math.floor(BOARD / 2), Math.max(0, Math.floor((BOARD - first.letters.length) / 2)), "across");
      const rest = ordered.slice(1);

      for (let pass = 0; pass < 4 && placed.length < maxWords; pass++) {
        let addedThisPass = false;
        for (let i = 0; i < rest.length && placed.length < maxWords; i++) {
          const cand = rest[i];
          if (!cand) continue;
          let best = null;
          for (const ex of placed) {
            const tryDir = ex.dir === "across" ? "down" : "across";
            for (let ei = 0; ei < ex.letters.length; ei++) {
              for (let ci = 0; ci < cand.letters.length; ci++) {
                if (ex.letters[ei] !== cand.letters[ci]) continue;
                const hitR = ex.row + (ex.dir === "down" ? ei : 0);
                const hitC = ex.col + (ex.dir === "across" ? ei : 0);
                const sR = hitR - (tryDir === "down" ? ci : 0);
                const sC = hitC - (tryDir === "across" ? ci : 0);
                const hits = canPlace(cand.letters, sR, sC, tryDir);
                if (hits >= 1 && (!best || hits > best.hits)) {
                  best = { row: sR, col: sC, dir: tryDir, hits };
                }
              }
            }
          }
          if (best) {
            commit(cand, best.row, best.col, best.dir);
            totalHits += best.hits;
            rest[i] = null;
            addedThisPass = true;
          }
        }
        if (!addedThisPass) break;
      }

      return { board, placed, score: placed.length * 10 + totalHits * 3 };
    }

    let bestAttempt = null;
    const attempts = Math.min(12, Math.max(6, unique.length));
    for (let a = 0; a < attempts; a++) {
      const seedIdx = a % Math.min(unique.length, 8);
      const seed = unique[seedIdx];
      const others = shuffle(unique.filter((_, idx) => idx !== seedIdx));
      const res = runAttempt([seed, ...others]);
      if (!bestAttempt || res.score > bestAttempt.score) {
        bestAttempt = res;
      }
      if (bestAttempt.placed.length >= maxWords) break;
    }

    const { board, placed } = bestAttempt;

    let minR = BOARD, maxR = 0, minC = BOARD, maxC = 0;
    for (let r = 0; r < BOARD; r++) {
      for (let c = 0; c < BOARD; c++) {
        if (board[r][c] !== null) {
          if (r < minR) minR = r;
          if (r > maxR) maxR = r;
          if (c < minC) minC = c;
          if (c > maxC) maxC = c;
        }
      }
    }
    const rows = maxR - minR + 1;
    const cols = maxC - minC + 1;
    const grid = Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => board[minR + r][minC + c]));
    const cellNumbers = Array.from({ length: rows }, () => Array(cols).fill(null));

    const shifted = placed
      .map((p) => ({ ...p, row: p.row - minR, col: p.col - minC }))
      .sort((a, b) => (a.row !== b.row ? a.row - b.row : a.col - b.col));

    let num = 1;
    const posMap = new Map();
    const placements = shifted.map((p, idx) => {
      const key = `${p.row},${p.col}`;
      let n = posMap.get(key);
      if (!n) {
        n = num++;
        posMap.set(key, n);
        cellNumbers[p.row][p.col] = n;
      }
      const item = pickRandomDirection(p.entry, { allowedModes: ["en_ceb", "tl_ceb"] });
      return {
        id: `${n}_${p.dir}`,
        number: n,
        word: p.entry.word,
        answer: p.letters,
        clue: item.promptText,
        clueNotes: item.promptNotes,
        lang: item.fromLang,
        posLabel: p.entry.posTags[0]?.label || "Word",
        row: p.row,
        col: p.col,
        dir: p.dir,
      };
    });

    return { rows, cols, grid, cellNumbers, placements };
  }

  function startCrossword(poolInfo) {
    const meta = GAME_CATALOG.find((g) => g.id === "crossword");
    const isCheckpoint = Boolean(poolInfo.isCheckpoint);
    const cw = generateCrossword(poolInfo.playableWords, isCheckpoint ? 4 : 7);

    const statsHtml = `
      <div class="text-center"><div class="text-[10px] font-extrabold uppercase word-sub">Solved</div><div id="cwSolved" class="font-mono-num text-lg font-black text-emerald-600">0 / ${cw.placements.length}</div></div>
      <div class="text-center"><div class="text-[10px] font-extrabold uppercase word-sub">Hints</div><div id="cwHints" class="font-mono-num text-lg font-black text-amber-500">0</div></div>
    `;

    const bodyHtml = `
      <div class="space-y-3">
        <!-- Active Clue Banner -->
        <div id="cwActiveClue" class="surface-card game-panel-card cw-active-banner bg-sky-50 border-2 border-sky-200 rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
          <div class="min-w-0 space-y-1">
            <div id="cwActiveMeta" class="cw-active-meta flex items-center flex-wrap gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-sky-700">Select a clue</div>
            <div id="cwActiveText" class="word-headword text-sm sm:text-base font-bold">—</div>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <button type="button" id="cwHintBtn" class="game-hint-btn px-3 py-2 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-800 text-xs font-extrabold min-h-[40px] flex items-center gap-1">
              <i data-lucide="lightbulb" class="w-3.5 h-3.5"></i><span>Hint</span>
            </button>
          </div>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
          <!-- Grid -->
          <div class="lg:col-span-7 surface-card game-panel-card bg-white rounded-3xl border-2 border-slate-200 p-3 sm:p-4 flex flex-col items-center gap-3 overflow-x-auto">
            <div id="cwGrid" class="grid gap-1" style="grid-template-columns: repeat(${cw.cols}, minmax(0, 1fr));"></div>
            <!-- Compact Mobile Letter Keyboard -->
            <div id="cwKeyboard" class="cw-kb-divider w-full flex flex-wrap justify-center gap-1 pt-2 border-t border-slate-100"></div>
          </div>

          <!-- Clues List -->
          <div class="lg:col-span-5 surface-card game-panel-card bg-white rounded-3xl border-2 border-slate-200 p-4 space-y-3 max-h-[420px] overflow-y-auto">
            <div>
              <div class="text-xs font-extrabold uppercase tracking-wider text-emerald-600 mb-1.5">Across</div>
              <div id="cwAcrossList" class="space-y-1.5"></div>
            </div>
            <div>
              <div class="text-xs font-extrabold uppercase tracking-wider text-sky-600 mb-1.5">Down</div>
              <div id="cwDownList" class="space-y-1.5"></div>
            </div>
          </div>
        </div>
      </div>
    `;

    mountGameShell(meta, statsHtml, bodyHtml, poolInfo);

    const userGrid = Array.from({ length: cw.rows }, () => Array(cw.cols).fill(""));
    const solvedIds = new Set();
    let activePlacement = cw.placements[0] || null;
    let activeCell = activePlacement ? { r: activePlacement.row, c: activePlacement.col } : { r: 0, c: 0 };
    let hintsUsed = 0;

    const gridEl = document.getElementById("cwGrid");
    const kbEl = document.getElementById("cwKeyboard");
    const acrossEl = document.getElementById("cwAcrossList");
    const downEl = document.getElementById("cwDownList");

    function getCellsOf(p) {
      const out = [];
      for (let i = 0; i < p.answer.length; i++) {
        out.push({ r: p.row + (p.dir === "down" ? i : 0), c: p.col + (p.dir === "across" ? i : 0) });
      }
      return out;
    }

    function renderAll() {
      const activeSet = new Set(activePlacement ? getCellsOf(activePlacement).map((x) => `${x.r},${x.c}`) : []);
      const solvedCellSet = new Set();
      cw.placements.forEach((p) => {
        if (solvedIds.has(p.id)) {
          getCellsOf(p).forEach((x) => solvedCellSet.add(`${x.r},${x.c}`));
        }
      });

      const cellPx = cw.cols > 10 ? "w-7 h-7 sm:w-9 sm:h-9 text-sm" : "w-8 h-8 sm:w-10 sm:h-10 text-base";
      let html = "";
      for (let r = 0; r < cw.rows; r++) {
        for (let c = 0; c < cw.cols; c++) {
          const sol = cw.grid[r][c];
          if (sol === null) {
            html += `<div class="${cellPx} rounded-lg bg-slate-100/40 cw-void"></div>`;
          } else {
            const key = `${r},${c}`;
            const isFocus = activeCell.r === r && activeCell.c === c;
            const isWord = activeSet.has(key);
            const isSolved = solvedCellSet.has(key);
            const num = cw.cellNumbers[r][c];
            const val = userGrid[r][c];
            const cls = isFocus
              ? "cw-cell-focus border-sky-500 bg-sky-100 text-sky-950 ring-2 ring-sky-400/50"
              : isSolved
              ? "cw-cell-solved border-emerald-400 bg-emerald-50 text-emerald-800"
              : isWord
              ? "cw-cell-word border-sky-300 bg-sky-50/70 text-slate-900"
              : "cw-cell-idle border-slate-300 bg-white text-slate-800";
            html += `
              <button type="button" data-r="${r}" data-c="${c}" class="cw-cell relative ${cellPx} rounded-lg border-2 font-black uppercase flex items-center justify-center transition-colors ${cls}">
                ${num ? `<span class="absolute top-0.5 left-1 text-[9px] font-extrabold opacity-65 leading-none">${num}</span>` : ""}
                <span>${esc(val)}</span>
              </button>
            `;
          }
        }
      }
      gridEl.innerHTML = html;

      if (activePlacement) {
        document.getElementById("cwActiveMeta").innerHTML = `${renderDirPill(activePlacement.lang, "Cebuano", { compact: true })}<span>${activePlacement.number} ${activePlacement.dir.toUpperCase()} · ${activePlacement.answer.length}L</span>`;
        document.getElementById("cwActiveText").innerHTML = renderGameMeaningHtml(activePlacement.clue, activePlacement.clueNotes, {
          lang: activePlacement.lang,
          compact: true,
        });
      }

      const renderClueList = (dir) =>
        cw.placements
          .filter((p) => p.dir === dir)
          .map((p) => {
            const isAct = activePlacement && activePlacement.id === p.id;
            const done = solvedIds.has(p.id);
            return `
              <button type="button" data-pid="${p.id}" class="cw-clue w-full text-left px-3 py-2 rounded-xl border text-xs transition-colors space-y-1 ${
                done
                  ? "cw-clue-solved border-emerald-300 bg-emerald-50 text-emerald-800 line-through opacity-80"
                  : isAct
                  ? "cw-clue-active border-sky-400 bg-sky-50 text-sky-900 font-bold"
                  : "cw-clue-idle border-slate-200 hover:border-sky-300 word-body"
              }">
                <div class="flex items-center justify-between gap-2">
                  ${renderDirPill(p.lang, "Cebuano", { compact: true })}
                  <span class="text-[10px] font-extrabold opacity-60 tabular-nums">${p.answer.length}L</span>
                </div>
                <div><span class="font-black mr-1">${p.number}.</span>${esc(p.clue)}</div>
                ${renderGameNotesPillsHtml(p.clueNotes, { lang: p.lang, compact: true })}
              </button>
            `;
          })
          .join("");

      acrossEl.innerHTML = renderClueList("across") || `<div class="text-xs word-sub">None</div>`;
      downEl.innerHTML = renderClueList("down") || `<div class="text-xs word-sub">None</div>`;
      document.getElementById("cwSolved").textContent = `${solvedIds.size} / ${cw.placements.length}`;
      document.getElementById("cwHints").textContent = String(hintsUsed);
    }

    function checkCompletedWords() {
      let newlySolved = 0;
      cw.placements.forEach((p) => {
        if (solvedIds.has(p.id)) return;
        const cells = getCellsOf(p);
        const typed = cells.map(({ r, c }) => userGrid[r][c]).join("");
        if (typed === p.answer) {
          solvedIds.add(p.id);
          newlySolved++;
        }
      });

      if (newlySolved > 0) {
        fx().splash();
        fx().burst(gridEl, "#58cc02", 24);
        fx().floatingText(gridEl, "Word Solved!", "#58cc02");
      }

      if (solvedIds.size >= cw.placements.length && cw.placements.length > 0) {
        renderAll();
        const score = Math.max(40, cw.placements.length * 25 - hintsUsed * 5);
        addTimeout(() => {
          finishGame({
            gameId: "crossword",
            victory: true,
            score,
            metricLabel: "Words Solved",
            metricValue: `${cw.placements.length}/${cw.placements.length}`,
            xpEarned: Math.max(25, cw.placements.length * 8),
            subtitle: `You completed the Cebuano Crossword with ${hintsUsed} hint${hintsUsed === 1 ? "" : "s"}!`,
          });
        }, 550);
      }
    }

    function enterLetter(ch) {
      if (!activePlacement) return;
      userGrid[activeCell.r][activeCell.c] = ch.toUpperCase();
      fx().click();

      // Advance to next cell in active word
      const cells = getCellsOf(activePlacement);
      const curIdx = cells.findIndex((x) => x.r === activeCell.r && x.c === activeCell.c);
      if (curIdx >= 0 && curIdx + 1 < cells.length) {
        activeCell = cells[curIdx + 1];
      }
      checkCompletedWords();
      renderAll();
    }

    function backspaceLetter() {
      if (!activePlacement) return;
      const cells = getCellsOf(activePlacement);
      const curIdx = cells.findIndex((x) => x.r === activeCell.r && x.c === activeCell.c);
      if (userGrid[activeCell.r][activeCell.c]) {
        userGrid[activeCell.r][activeCell.c] = "";
      } else if (curIdx > 0) {
        activeCell = cells[curIdx - 1];
        userGrid[activeCell.r][activeCell.c] = "";
      }
      fx().click();
      renderAll();
    }

    // On-screen keyboard
    const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
    kbEl.innerHTML =
      LETTERS.map(
        (ch) => `<button type="button" data-key="${ch}" class="w-8 h-9 sm:w-9 sm:h-9 rounded-lg border border-slate-300 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-400 font-extrabold text-xs cw-kb-key">${ch}</button>`
      ).join("") +
      `<button type="button" data-key="BACK" class="cw-kb-back px-2.5 h-9 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-extrabold text-xs">⌫</button>`;

    kbEl.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-key]");
      if (!btn) return;
      if (btn.dataset.key === "BACK") backspaceLetter();
      else enterLetter(btn.dataset.key);
    });

    gridEl.addEventListener("click", (e) => {
      const btn = e.target.closest("button.cw-cell");
      if (!btn) return;
      const r = Number(btn.dataset.r);
      const c = Number(btn.dataset.c);
      const matching = cw.placements.filter((p) => getCellsOf(p).some((x) => x.r === r && x.c === c));
      if (matching.length > 1 && activeCell.r === r && activeCell.c === c) {
        activePlacement = matching.find((p) => p.id !== activePlacement?.id) || matching[0];
      } else if (matching.length && (!activePlacement || !matching.some((p) => p.id === activePlacement.id))) {
        activePlacement = matching[0];
      }
      activeCell = { r, c };
      fx().click();
      renderAll();
    });

    const handleClueClick = (e) => {
      const btn = e.target.closest("button.cw-clue");
      if (!btn) return;
      const p = cw.placements.find((x) => x.id === btn.dataset.pid);
      if (!p) return;
      activePlacement = p;
      const firstEmpty = getCellsOf(p).find(({ r, c }) => !userGrid[r][c]);
      activeCell = firstEmpty || { r: p.row, c: p.col };
      fx().click();
      renderAll();
    };
    acrossEl.addEventListener("click", handleClueClick);
    downEl.addEventListener("click", handleClueClick);

    document.getElementById("cwHintBtn").addEventListener("click", () => {
      if (!activePlacement) return;
      const cells = getCellsOf(activePlacement);
      const target = cells.find(({ r, c }, idx) => userGrid[r][c] !== activePlacement.answer[idx]);
      if (!target) return;
      const idx = cells.indexOf(target);
      userGrid[target.r][target.c] = activePlacement.answer[idx];
      activeCell = cells[Math.min(cells.length - 1, idx + 1)];
      hintsUsed++;
      fx().pop(3);
      checkCompletedWords();
      renderAll();
    });

    keydownHandler = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^[a-zA-Z]$/.test(e.key)) {
        e.preventDefault();
        enterLetter(e.key);
      } else if (e.key === "Backspace") {
        e.preventDefault();
        backspaceLetter();
      }
    };
    window.addEventListener("keydown", keydownHandler);
    renderAll();
  }

  // =========================================================================
  // GAME 3: WORD SEARCH (Meaning-Clue Recall Grid)
  // =========================================================================
  function generateWordSearch(pool, maxWords = 6, size = 9) {
    const candidates = shuffle(pool.filter((w) => {
      const l = normLetters(w.word);
      return l.length >= 2 && l.length <= size;
    }));
    const unique = [];
    const seen = new Set();
    for (const entry of candidates) {
      const letters = normLetters(entry.word);
      if (!seen.has(letters)) {
        seen.add(letters);
        unique.push({ entry, letters });
      }
    }

    const grid = Array.from({ length: size }, () => Array(size).fill(null));
    const placements = [];
    const dirs = [{ dr: 0, dc: 1 }, { dr: 1, dc: 0 }];

    for (const cand of unique) {
      if (placements.length >= maxWords) break;
      const len = cand.letters.length;
      const dirOrder = shuffle(dirs);
      let placed = false;
      for (let attempt = 0; attempt < 40 && !placed; attempt++) {
        const d = dirOrder[attempt % 2];
        const maxR = d.dr ? size - len : size - 1;
        const maxC = d.dc ? size - len : size - 1;
        const r0 = Math.floor(Math.random() * (maxR + 1));
        const c0 = Math.floor(Math.random() * (maxC + 1));
        let ok = true;
        for (let i = 0; i < len; i++) {
          const ch = grid[r0 + d.dr * i][c0 + d.dc * i];
          if (ch !== null && ch !== cand.letters[i]) { ok = false; break; }
        }
        if (!ok) continue;
        const cells = [];
        for (let i = 0; i < len; i++) {
          const r = r0 + d.dr * i, c = c0 + d.dc * i;
          grid[r][c] = cand.letters[i];
          cells.push({ r, c });
        }
        const item = pickRandomDirection(cand.entry, { allowedModes: ["en_ceb", "tl_ceb"] });
        placements.push({
          rank: cand.entry.rank,
          word: cand.entry.word,
          answer: cand.letters,
          clue: item.promptText,
          clueNotes: item.promptNotes,
          lang: item.fromLang,
          posLabel: cand.entry.posTags[0]?.label || "Word",
          cells,
        });
        placed = true;
      }
    }

    const alpha = "AAAGGGNNNSSIIIKKUUUMMTTLLBBPPDDYYOORHWE";
    const filled = grid.map((row) => row.map((c) => c || alpha[Math.floor(Math.random() * alpha.length)]));
    return { size, grid: filled, placements };
  }

  function startWordSearch(poolInfo) {
    const meta = GAME_CATALOG.find((g) => g.id === "word_search");
    const isCheckpoint = Boolean(poolInfo.isCheckpoint);
    const ws = generateWordSearch(poolInfo.playableWords, isCheckpoint ? 4 : 6, isCheckpoint ? 8 : 9);

    const statsHtml = `
      <div class="text-center"><div class="text-[10px] font-extrabold uppercase word-sub">Found</div><div id="wsFound" class="font-mono-num text-lg font-black text-emerald-600">0 / ${ws.placements.length}</div></div>
      <div class="text-center"><div class="text-[10px] font-extrabold uppercase word-sub">Hints</div><div id="wsHints" class="font-mono-num text-lg font-black text-amber-500">0</div></div>
    `;

    const bodyHtml = `
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
        <div class="lg:col-span-7 surface-card game-panel-card bg-white rounded-3xl border-2 border-slate-200 p-3.5 sm:p-4 space-y-3">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-bold word-sub">Tap first letter, then last letter of a word</span>
            <button type="button" id="wsHintBtn" class="game-hint-btn px-3 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-800 text-xs font-extrabold flex items-center gap-1 min-h-[36px]">
              <i data-lucide="lightbulb" class="w-3.5 h-3.5"></i><span>Hint</span>
            </button>
          </div>
          <div id="wsGrid" class="grid gap-1 max-w-[396px] mx-auto select-none" style="grid-template-columns: repeat(${ws.size}, minmax(0, 1fr));"></div>
        </div>
        <div class="lg:col-span-5 surface-card game-panel-card bg-white rounded-3xl border-2 border-slate-200 p-4 space-y-2.5">
          <div class="ws-heading text-xs font-extrabold uppercase tracking-wider text-violet-600">Find the Cebuano Words</div>
          <div id="wsClues" class="space-y-2"></div>
        </div>
      </div>
    `;

    mountGameShell(meta, statsHtml, bodyHtml, poolInfo);

    const foundRanks = new Set();
    const foundCellsByRank = new Map();
    let startCell = null;
    let hintedKey = null;
    let hintsUsed = 0;

    const gridEl = document.getElementById("wsGrid");
    const cluesEl = document.getElementById("wsClues");

    function renderAll() {
      const foundCells = new Set();
      ws.placements.forEach((p) => {
        if (foundRanks.has(p.rank)) {
          const markedCells = foundCellsByRank.get(p.rank) || p.cells;
          markedCells.forEach(({ r, c }) => foundCells.add(`${r},${c}`));
        }
      });

      let html = "";
      for (let r = 0; r < ws.size; r++) {
        for (let c = 0; c < ws.size; c++) {
          const key = `${r},${c}`;
          const isStart = startCell && startCell.r === r && startCell.c === c;
          const isFound = foundCells.has(key);
          const isHint = hintedKey === key;
          const cls = isStart
            ? "ws-tile-start border-sky-500 bg-sky-500 text-white scale-105"
            : isHint
            ? "ws-tile-hint border-amber-400 bg-amber-100 text-amber-900 animate-pulse"
            : isFound
            ? "ws-tile-found border-emerald-400 bg-emerald-100 text-emerald-900"
            : "border-slate-200 bg-slate-50 hover:border-violet-400 text-slate-800 ws-tile-idle";
          html += `<button type="button" data-r="${r}" data-c="${c}" class="aspect-square rounded-xl border-2 font-black text-sm sm:text-base flex items-center justify-center transition-[transform,border-color,background-color] ${cls}">${ws.grid[r][c]}</button>`;
        }
      }
      gridEl.innerHTML = html;

      cluesEl.innerHTML = ws.placements.map((p) => {
        const done = foundRanks.has(p.rank);
        return `
          <div class="px-3 py-2.5 rounded-xl border-2 text-xs transition-colors space-y-1 ${
            done ? "ws-clue-done border-emerald-300 bg-emerald-50 text-emerald-900" : "ws-clue-idle border-slate-200 word-body"
          }">
            <div class="flex items-center justify-between gap-2">
              ${renderDirPill(p.lang, "Cebuano", { compact: true })}
              <span class="text-[10px] font-extrabold uppercase opacity-65 shrink-0 tabular-nums">${p.answer.length}L</span>
            </div>
            <div class="font-bold leading-snug">${esc(p.clue)}</div>
            ${renderGameNotesPillsHtml(p.clueNotes, { lang: p.lang, compact: true })}
            ${done ? `<div class="mt-0.5 font-black text-emerald-700 ws-clue-word text-sm">✓ ${esc(p.word)}</div>` : ""}
          </div>
        `;
      }).join("");

      document.getElementById("wsFound").textContent = `${foundRanks.size} / ${ws.placements.length}`;
      document.getElementById("wsHints").textContent = String(hintsUsed);
    }

    gridEl.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-r]");
      if (!btn) return;
      const r = Number(btn.dataset.r);
      const c = Number(btn.dataset.c);

      if (!startCell) {
        startCell = { r, c };
        hintedKey = null;
        fx().pop(1);
        renderAll();
        return;
      }

      if (startCell.r === r && startCell.c === c) {
        startCell = null;
        fx().click();
        renderAll();
        return;
      }

      // Check straight line between startCell and (r, c)
      const dr = r === startCell.r ? 0 : r > startCell.r ? 1 : -1;
      const dc = c === startCell.c ? 0 : c > startCell.c ? 1 : -1;
      const validLine = (dr === 0 || dc === 0);
      if (!validLine) {
        startCell = { r, c };
        fx().click();
        renderAll();
        return;
      }

      const len = Math.max(Math.abs(r - startCell.r), Math.abs(c - startCell.c)) + 1;
      let picked = "";
      const pickedCells = [];
      for (let i = 0; i < len; i++) {
        const cr = startCell.r + dr * i;
        const cc = startCell.c + dc * i;
        pickedCells.push({ r: cr, c: cc });
        picked += ws.grid[cr][cc];
      }
      const reversed = picked.split("").reverse().join("");
      const match = ws.placements.find(
        (p) => !foundRanks.has(p.rank) && (p.answer === picked || p.answer === reversed)
      );

      if (match) {
        foundRanks.add(match.rank);
        foundCellsByRank.set(match.rank, pickedCells);
        startCell = null;
        hintedKey = null;
        fx().splash();
        fx().burst(btn, "#58cc02", 20);
        fx().floatingText(btn, match.word, "#58cc02");
        renderAll();
        if (foundRanks.size >= ws.placements.length) {
          const score = Math.max(40, ws.placements.length * 25 - hintsUsed * 5);
          addTimeout(() => {
            finishGame({
              gameId: "word_search",
              victory: true,
              score,
              metricLabel: "Words Found",
              metricValue: `${ws.placements.length}/${ws.placements.length}`,
              xpEarned: Math.max(25, ws.placements.length * 7),
              subtitle: `You found all ${ws.placements.length} hidden Cebuano words from their meanings!`,
            });
          }, 500);
        }
      } else {
        fx().wrong();
        fx().shake(gridEl);
        startCell = null;
        renderAll();
      }
    });

    document.getElementById("wsHintBtn").addEventListener("click", () => {
      const next = ws.placements.find((p) => !foundRanks.has(p.rank));
      if (!next) return;
      hintedKey = `${next.cells[0].r},${next.cells[0].c}`;
      hintsUsed++;
      fx().pop(4);
      renderAll();
    });

    renderAll();
  }

  // =========================================================================
  // GAME 4: MEMORY FLIP (Spatial Word ↔ Meaning Pairs)
  // =========================================================================
  function startMemoryFlip(poolInfo) {
    const meta = GAME_CATALOG.find((g) => g.id === "memory_flip");
    const isCheckpoint = Boolean(poolInfo.isCheckpoint);
    const pairCount = isCheckpoint
      ? Math.min(4, poolInfo.playableWords.length)
      : (poolInfo.playableWords.length >= 10 ? 8 : 6);
    const chosen = shuffle(poolInfo.playableWords).slice(0, pairCount);

    const deck = shuffle(
      chosen.flatMap((entry) => {
        const item = pickRandomDirection(entry, { allowedModes: ["ceb_en", "ceb_tl"] });
        return [
          { uid: `c_${entry.rank}`, rank: entry.rank, kind: "ceb", label: entry.word, notes: [], sub: "Cebuano", partnerLang: item.toLang },
          { uid: `m_${entry.rank}`, rank: entry.rank, kind: "mean", label: item.answerText, notes: item.answerNotes, sub: item.toLang, partnerLang: "Cebuano" },
        ];
      })
    );

    const statsHtml = `
      <div class="text-center"><div class="text-[10px] font-extrabold uppercase word-sub">Pairs</div><div id="mfPairs" class="font-mono-num text-lg font-black text-emerald-600">0 / ${pairCount}</div></div>
      <div class="text-center"><div class="text-[10px] font-extrabold uppercase word-sub">Moves</div><div id="mfMoves" class="font-mono-num text-lg font-black text-sky-600">0</div></div>
      <div class="text-center"><div class="text-[10px] font-extrabold uppercase word-sub">Streak</div><div id="mfStreak" class="font-mono-num text-lg font-black text-amber-500">0×</div></div>
    `;

    const bodyHtml = `
      <div class="space-y-2.5">
        <div id="mfDirWrap" class="flex justify-center">${renderDirPill("Cebuano", "EN · TL", { bidir: true })}</div>
        <div id="mfGrid" class="grid grid-cols-4 gap-2 sm:gap-3"></div>
      </div>
    `;

    mountGameShell(meta, statsHtml, bodyHtml, poolInfo);

    const matchedRanks = new Set();
    let flipped = [];
    let locked = false;
    let moves = 0;
    let streak = 0;
    let bestStreak = 0;
    let score = 0;

    const gridEl = document.getElementById("mfGrid");
    const dirWrapEl = document.getElementById("mfDirWrap");

    function renderGrid() {
      if (dirWrapEl) {
        if (flipped.length === 1) {
          const c = deck[flipped[0]];
          dirWrapEl.innerHTML = renderDirPill(c.sub, c.partnerLang);
        } else {
          dirWrapEl.innerHTML = renderDirPill("Cebuano", "EN · TL", { bidir: true });
        }
      }
      gridEl.innerHTML = deck.map((card, idx) => {
        const isMatched = matchedRanks.has(card.rank);
        const isUp = isMatched || flipped.includes(idx);
        const hasNotes = card.kind === "mean" && Array.isArray(card.notes) && card.notes.length > 0;
        const frontStyle = card.kind === "ceb"
          ? "mf-card-ceb border-emerald-400 bg-emerald-50 text-emerald-950"
          : card.sub === "Tagalog"
          ? "mf-card-tl border-violet-400 bg-violet-50 text-violet-950"
          : "mf-card-mean border-sky-400 bg-sky-50 text-sky-950";
        return `
          <button type="button" data-idx="${idx}" ${isMatched ? "disabled" : ""} class="mf-card relative min-h-[5.75rem] sm:min-h-[7rem] w-full min-w-0 rounded-2xl border-2 p-1.5 sm:p-2 flex flex-col items-center justify-center text-center transition-[transform,border-color,background-color,opacity] duration-200 ${
            isMatched
              ? "mf-card-matched border-emerald-300 bg-emerald-50/60 opacity-55 scale-[0.97]"
              : isUp
              ? `${frontStyle} shadow-md`
              : "surface-card mf-card-back border-slate-200 border-b-4 hover:border-amber-400 bg-white"
          }">
            ${
              isUp
                ? `<span class="text-[8px] sm:text-[9px] font-extrabold uppercase tracking-wider opacity-65 shrink-0">${esc(card.sub)}</span>
                   <span class="font-extrabold ${card.kind === "ceb" ? "text-xs sm:text-lg" : "text-[11px] sm:text-[13px] leading-tight"} mt-0.5 w-full break-words ${hasNotes ? "line-clamp-2" : "line-clamp-3"}">${esc(card.label)}</span>
                   ${hasNotes ? `<span class="w-full max-w-full shrink-0">${renderGameNotesPillsHtml(card.notes, { lang: card.sub, compact: true, centered: true })}</span>` : ""}`
                : `<span class="mf-q-badge w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-amber-50 text-amber-500 flex items-center justify-center font-black text-base sm:text-lg">?</span>`
            }
          </button>
        `;
      }).join("");

      document.getElementById("mfPairs").textContent = `${matchedRanks.size} / ${pairCount}`;
      document.getElementById("mfMoves").textContent = String(moves);
      document.getElementById("mfStreak").textContent = `${streak}×`;
    }

    gridEl.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-idx]");
      if (!btn || locked) return;
      const idx = Number(btn.dataset.idx);
      if (flipped.includes(idx) || matchedRanks.has(deck[idx].rank)) return;

      flipped.push(idx);
      fx().pop(flipped.length);
      renderGrid();

      if (flipped.length === 2) {
        moves++;
        const [a, b] = flipped;
        const cA = deck[a], cB = deck[b];
        if (cA.rank === cB.rank && cA.kind !== cB.kind) {
          matchedRanks.add(cA.rank);
          streak++;
          if (streak > bestStreak) bestStreak = streak;
          const pts = 20 + streak * 5;
          score += pts;
          flipped = [];
          fx().correct(streak);
          fx().burst(btn, "#58cc02", 18);
          fx().floatingText(btn, `+${pts}`, "#58cc02");
          renderGrid();

          if (matchedRanks.size >= pairCount) {
            const efficiencyBonus = Math.max(0, (pairCount * 2 - moves) * 5);
            const finalScore = score + efficiencyBonus;
            addTimeout(() => {
              finishGame({
                gameId: "memory_flip",
                victory: true,
                score: finalScore,
                metricLabel: "Moves",
                metricValue: moves,
                xpEarned: Math.min(60, 20 + pairCount * 4),
                subtitle: `Matched all ${pairCount} Cebuano pairs in ${moves} moves (Best streak ${bestStreak}×)!`,
              });
            }, 480);
          }
        } else {
          streak = 0;
          locked = true;
          fx().wrong();
          addTimeout(() => {
            flipped = [];
            locked = false;
            renderGrid();
          }, 760);
        }
      }
    });

    renderGrid();
  }

  // =========================================================================
  // GAME 5: WORD SCRAMBLE (Letter-Tile Spelling Recall)
  // =========================================================================
  function startScramble(poolInfo) {
    const meta = GAME_CATALOG.find((g) => g.id === "scramble");
    const isCheckpoint = Boolean(poolInfo.isCheckpoint);
    const roundLimit = isCheckpoint ? 4 : 10;
    const candidates = shuffle(poolInfo.playableWords.filter((w) => normLetters(w.word).length >= 3));
    const selectedEntries = (candidates.length >= roundLimit ? candidates : shuffle(poolInfo.playableWords)).slice(0, roundLimit);

    const rounds = selectedEntries.map((entry) => {
      const options = [];
      const cebLetters = normLetters(entry.word);
      const enNotes = Array.isArray(entry.enNotes) ? entry.enNotes : (Array.isArray(entry.enSafeNotes) ? entry.enSafeNotes : []);
      const tlNotes = Array.isArray(entry.tlNotes) ? entry.tlNotes : (Array.isArray(entry.tlSafeNotes) ? entry.tlSafeNotes : []);
      if (cebLetters.length >= 2) {
        options.push({
          fromLang: "English",
          toLang: "Cebuano",
          promptText: compactMeaning(entry.enClean),
          promptNotes: enNotes,
          answerDisplay: entry.word,
          answerLetters: cebLetters,
        });
        if (hasDistinctTagalog(entry)) {
          options.push({
            fromLang: "Tagalog",
            toLang: "Cebuano",
            promptText: compactMeaning(entry.tlClean),
            promptNotes: tlNotes,
            answerDisplay: entry.word,
            answerLetters: cebLetters,
          });
        }
      }
      const singleEn = extractSingleWordTranslation(entry.enClean, entry.word);
      if (singleEn) {
        options.push({
          fromLang: "Cebuano",
          toLang: "English",
          promptText: entry.word,
          promptNotes: [],
          answerDisplay: singleEn.display,
          answerLetters: singleEn.letters,
        });
      }
      if (hasDistinctTagalog(entry)) {
        const singleTl = extractSingleWordTranslation(entry.tlClean, entry.word);
        if (singleTl) {
          options.push({
            fromLang: "Cebuano",
            toLang: "Tagalog",
            promptText: entry.word,
            promptNotes: [],
            answerDisplay: singleTl.display,
            answerLetters: singleTl.letters,
          });
        }
      }
      return options[Math.floor(Math.random() * options.length)] || {
        fromLang: "English",
        toLang: "Cebuano",
        promptText: compactMeaning(entry.enClean),
        promptNotes: enNotes,
        answerDisplay: entry.word,
        answerLetters: cebLetters || "CEB",
      };
    });

    const statsHtml = `
      <div class="text-center"><div class="text-[10px] font-extrabold uppercase word-sub">Round</div><div id="scRound" class="font-mono-num text-lg font-black text-sky-600">1 / ${rounds.length}</div></div>
      <div class="text-center"><div class="text-[10px] font-extrabold uppercase word-sub">Score</div><div id="scScore" class="font-mono-num text-lg font-black text-emerald-600">0</div></div>
      <div class="text-center"><div class="text-[10px] font-extrabold uppercase word-sub">Streak</div><div id="scStreak" class="font-mono-num text-lg font-black text-amber-500">0×</div></div>
    `;

    const bodyHtml = `
      <div id="scCard" class="surface-card game-panel-card bg-white rounded-3xl border-2 border-slate-200 p-5 sm:p-7 space-y-5 text-center">
        <div class="space-y-2">
          <div id="scMeta" class="flex justify-center"></div>
          <div id="scClue" class="word-headword text-xl sm:text-2xl font-black"></div>
          <div class="text-[11px] word-sub">Drag letters or tap two tiles to swap</div>
        </div>

        <!-- Rearrangeable Letter Tiles -->
        <div id="scTiles" class="relative flex flex-wrap justify-center gap-2 py-2 min-h-[60px]"></div>

        <div class="flex flex-wrap justify-center gap-2 pt-1">
          <button type="button" id="scHintBtn" class="game-hint-btn px-4 py-2.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-800 text-xs font-extrabold min-h-[42px]">Hint Letter</button>
          <button type="button" id="scSkipBtn" class="game-outline-btn px-4 py-2.5 rounded-xl border-2 border-slate-200 text-xs font-bold word-sub hover:border-rose-300 min-h-[42px]">Skip</button>
        </div>
      </div>
    `;

    mountGameShell(meta, statsHtml, bodyHtml, poolInfo);

    let rIdx = 0, score = 0, streak = 0, solved = 0;
    let answer = "", tiles = [], selectedId = null, locked = false, solvedRound = false;
    let btnById = new Map();
    let drag = null;

    const cardEl = document.getElementById("scCard");
    const tilesEl = document.getElementById("scTiles");

    function updateTileClasses() {
      tiles.forEach((t) => {
        const btn = btnById.get(t.id);
        if (!btn) return;
        const isDragging = drag && drag.didDrag && drag.tileId === t.id;
        const isSelected = !isDragging && selectedId === t.id;
        btn.className = `sc-tile duo-btn w-11 h-12 sm:w-12 sm:h-12 rounded-2xl border-2 font-black text-lg flex items-center justify-center transition-[border-color,background-color,box-shadow,color] ${
          solvedRound
            ? "sc-tile-solved border-emerald-500 border-b-4 bg-emerald-50 text-emerald-800"
            : t.hinted
            ? "sc-tile-hinted border-emerald-400 border-b-4 bg-emerald-50 text-emerald-800"
            : isDragging
            ? "sc-tile-dragging border-teal-600 border-b-4 bg-teal-50 text-teal-900"
            : isSelected
            ? "sc-tile-selected border-teal-500 border-b-4 bg-teal-50 text-teal-900"
            : "surface-card border-slate-300 border-b-4 bg-white hover:border-teal-400"
        }`;
        btn.setAttribute("aria-pressed", isSelected ? "true" : "false");
      });
    }

    function flipReorderDom(excludeId = null) {
      const firstRects = new Map();
      tiles.forEach((t) => {
        if (t.id === excludeId) return;
        const btn = btnById.get(t.id);
        if (btn) firstRects.set(t.id, btn.getBoundingClientRect());
      });

      tiles.forEach((t) => {
        const btn = btnById.get(t.id);
        if (btn) tilesEl.appendChild(btn);
      });

      const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reduced) return;

      tiles.forEach((t) => {
        if (t.id === excludeId) return;
        const btn = btnById.get(t.id);
        const oldR = firstRects.get(t.id);
        if (!btn || !oldR) return;
        const newR = btn.getBoundingClientRect();
        const dx = oldR.left - newR.left;
        const dy = oldR.top - newR.top;
        if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return;
        btn.style.transition = "none";
        btn.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
        btn.getBoundingClientRect();
        btn.style.transition = "transform 180ms cubic-bezier(0.22, 1, 0.36, 1)";
        btn.style.transform = "translate3d(0, 0, 0)";
        const clearAnim = () => {
          btn.style.transition = "";
          btn.style.transform = "";
          btn.removeEventListener("transitionend", clearAnim);
        };
        btn.addEventListener("transitionend", clearAnim);
      });
    }

    function checkSolved() {
      if (locked || solvedRound) return false;
      const attempt = tiles.map((t) => t.ch).join("");
      if (attempt === answer) {
        locked = true;
        solvedRound = true;
        selectedId = null;
        streak++;
        solved++;
        const pts = 15 + streak * 3;
        score += pts;
        document.getElementById("scScore").textContent = String(score);
        document.getElementById("scStreak").textContent = `${streak}×`;
        updateTileClasses();
        fx().correct(streak);
        fx().burst(tilesEl, "#14b8a6", 20);
        fx().floatingText(tilesEl, `+${pts} · ${rounds[rIdx].answerDisplay}`, "#14b8a6");
        addTimeout(() => { rIdx++; loadRound(); }, 650);
        return true;
      }
      return false;
    }

    function swapTileIndices(i, j) {
      if (i === j || i < 0 || j < 0 || i >= tiles.length || j >= tiles.length) return;
      if (tiles[i].hinted || tiles[j].hinted) return;
      const tmp = tiles[i];
      tiles[i] = tiles[j];
      tiles[j] = tmp;
      flipReorderDom();
      updateTileClasses();
      fx().pop(2);
      checkSolved();
    }

    function handleTileTap(tileId) {
      if (locked || solvedRound) return;
      const idx = tiles.findIndex((t) => t.id === tileId);
      if (idx === -1 || tiles[idx].hinted) return;

      if (selectedId === null) {
        selectedId = tileId;
        fx().pop(1);
        updateTileClasses();
      } else if (selectedId === tileId) {
        selectedId = null;
        fx().click();
        updateTileClasses();
      } else {
        const prevIdx = tiles.findIndex((t) => t.id === selectedId);
        selectedId = null;
        if (prevIdx !== -1 && !tiles[prevIdx].hinted) {
          swapTileIndices(prevIdx, idx);
        } else {
          updateTileClasses();
        }
      }
    }

    function buildTilesDom() {
      tilesEl.innerHTML = "";
      btnById = new Map();
      tiles.forEach((t) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.dataset.tileId = String(t.id);
        btn.textContent = t.ch;
        btnById.set(t.id, btn);
        tilesEl.appendChild(btn);
      });
      updateTileClasses();
    }

    function loadRound() {
      if (rIdx >= rounds.length) {
        finishGame({
          gameId: "scramble",
          victory: solved >= Math.ceil(rounds.length * 0.6),
          score,
          metricLabel: "Unscrambled",
          metricValue: `${solved}/${rounds.length}`,
          xpEarned: Math.max(15, solved * 5),
          subtitle: `You unscrambled ${solved} of ${rounds.length} words!`,
        });
        return;
      }
      locked = false;
      solvedRound = false;
      selectedId = null;
      drag = null;
      const round = rounds[rIdx];
      answer = round.answerLetters;
      let letters = shuffle(answer.split(""));
      if (new Set(letters).size > 1 && letters.join("") === answer) {
        letters = [...letters.slice(1), letters[0]];
      }
      tiles = letters.map((ch, i) => ({ id: i, ch, hinted: false }));

      document.getElementById("scRound").textContent = `${rIdx + 1} / ${rounds.length}`;
      document.getElementById("scScore").textContent = String(score);
      document.getElementById("scStreak").textContent = `${streak}×`;
      document.getElementById("scMeta").innerHTML = renderDirPill(round.fromLang, round.toLang);
      document.getElementById("scClue").innerHTML = renderGameMeaningHtml(round.promptText, round.promptNotes, {
        lang: round.fromLang,
        centered: true,
      });
      buildTilesDom();
    }

    tilesEl.addEventListener("pointerdown", (e) => {
      if (locked || solvedRound || (e.button !== undefined && e.button !== 0)) return;
      const btn = e.target.closest("button[data-tile-id]");
      if (!btn) return;
      const tileId = Number(btn.dataset.tileId);
      const tile = tiles.find((t) => t.id === tileId);
      if (!tile || tile.hinted) return;

      const rect = btn.getBoundingClientRect();
      const slotCenterX = rect.left + rect.width / 2;
      const slotCenterY = rect.top + rect.height / 2;
      drag = {
        tileId,
        btn,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        grabOffsetX: e.clientX - slotCenterX,
        grabOffsetY: e.clientY - slotCenterY,
        slotCenterX,
        slotCenterY,
        didDrag: false,
      };
      try { btn.setPointerCapture(e.pointerId); } catch (_) {}
    });

    tilesEl.addEventListener("pointermove", (e) => {
      if (!drag || e.pointerId !== drag.pointerId || locked || solvedRound) return;
      const dist = Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY);
      if (!drag.didDrag) {
        if (dist <= 7) return;
        drag.didDrag = true;
        selectedId = null;
        drag.btn.style.transition = "none";
        updateTileClasses();
      }

      const tx = (e.clientX - drag.grabOffsetX) - drag.slotCenterX;
      const ty = (e.clientY - drag.grabOffsetY) - drag.slotCenterY;
      drag.btn.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(1.08)`;

      // Check if dragged pointer entered another unlocked tile's slot
      const curIdx = tiles.findIndex((t) => t.id === drag.tileId);
      let targetIdx = -1;
      let bestDist = Infinity;
      for (let i = 0; i < tiles.length; i++) {
        if (i === curIdx || tiles[i].hinted) continue;
        const otherBtn = btnById.get(tiles[i].id);
        if (!otherBtn) continue;
        const r = otherBtn.getBoundingClientRect();
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        const d = Math.hypot(e.clientX - cx, e.clientY - cy);
        const threshold = Math.max(r.width, r.height) * 0.62;
        if (d < threshold && d < bestDist) {
          bestDist = d;
          targetIdx = i;
        }
      }

      if (targetIdx !== -1 && curIdx !== -1) {
        // Slide dragged tile among unlocked slots while keeping hinted tiles pinned in place
        const unlockedIndices = [];
        for (let k = 0; k < tiles.length; k++) {
          if (!tiles[k].hinted) unlockedIndices.push(k);
        }
        const uFrom = unlockedIndices.indexOf(curIdx);
        const uTo = unlockedIndices.indexOf(targetIdx);
        if (uFrom !== -1 && uTo !== -1 && uFrom !== uTo) {
          const unlockedTiles = unlockedIndices.map((k) => tiles[k]);
          const [moved] = unlockedTiles.splice(uFrom, 1);
          unlockedTiles.splice(uTo, 0, moved);
          unlockedIndices.forEach((k, i) => { tiles[k] = unlockedTiles[i]; });

          flipReorderDom(drag.tileId);

          // Re-measure dragged button's new layout slot so it stays locked under the pointer
          drag.btn.style.transform = "";
          const newR = drag.btn.getBoundingClientRect();
          drag.slotCenterX = newR.left + newR.width / 2;
          drag.slotCenterY = newR.top + newR.height / 2;
          const ntx = (e.clientX - drag.grabOffsetX) - drag.slotCenterX;
          const nty = (e.clientY - drag.grabOffsetY) - drag.slotCenterY;
          drag.btn.style.transform = `translate3d(${ntx.toFixed(1)}px, ${nty.toFixed(1)}px, 0) scale(1.08)`;
          fx().click();
        }
      }
    });

    function finishPointer(e) {
      if (!drag || e.pointerId !== drag.pointerId) return;
      const finished = drag;
      drag = null;
      try { finished.btn.releasePointerCapture(e.pointerId); } catch (_) {}

      if (finished.didDrag) {
        finished.btn.style.transition = "transform 160ms cubic-bezier(0.22, 1, 0.36, 1)";
        finished.btn.style.transform = "translate3d(0, 0, 0)";
        const clearDone = () => {
          finished.btn.style.transition = "";
          finished.btn.style.transform = "";
          finished.btn.removeEventListener("transitionend", clearDone);
        };
        finished.btn.addEventListener("transitionend", clearDone);
        updateTileClasses();
        fx().pop(2);
        checkSolved();
      } else {
        handleTileTap(finished.tileId);
      }
    }

    tilesEl.addEventListener("pointerup", finishPointer);
    tilesEl.addEventListener("pointercancel", finishPointer);

    document.getElementById("scHintBtn").addEventListener("click", () => {
      if (locked || solvedRound) return;
      selectedId = null;
      // Find first position not yet matching answer (or not hinted yet)
      let targetPos = -1;
      for (let i = 0; i < answer.length; i++) {
        if (!tiles[i].hinted && tiles[i].ch !== answer[i]) {
          targetPos = i;
          break;
        }
      }
      if (targetPos === -1) {
        for (let i = 0; i < answer.length; i++) {
          if (!tiles[i].hinted) { targetPos = i; break; }
        }
      }
      if (targetPos === -1) return;

      const needCh = answer[targetPos];
      if (tiles[targetPos].ch === needCh) {
        tiles[targetPos].hinted = true;
        updateTileClasses();
        fx().pop(4);
        checkSolved();
        return;
      }

      // Prefer an unlocked tile whose letter matches needCh and isn't already in a correct spot
      let srcIdx = -1;
      for (let j = 0; j < tiles.length; j++) {
        if (j !== targetPos && !tiles[j].hinted && tiles[j].ch === needCh && tiles[j].ch !== answer[j]) {
          srcIdx = j;
          break;
        }
      }
      if (srcIdx === -1) {
        for (let j = 0; j < tiles.length; j++) {
          if (j !== targetPos && !tiles[j].hinted && tiles[j].ch === needCh) {
            srcIdx = j;
            break;
          }
        }
      }
      if (srcIdx === -1) return;

      const tmp = tiles[targetPos];
      tiles[targetPos] = tiles[srcIdx];
      tiles[srcIdx] = tmp;
      tiles[targetPos].hinted = true;
      flipReorderDom();
      updateTileClasses();
      fx().pop(4);
      checkSolved();
    });

    document.getElementById("scSkipBtn").addEventListener("click", () => {
      if (locked) return;
      streak = 0;
      fx().wrong();
      fx().floatingText(cardEl, `Answer: ${rounds[rIdx].answerDisplay}`, "#f43f5e");
      rIdx++;
      loadRound();
    });

    keydownHandler = (e) => {
      if (locked || solvedRound || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "Escape" && selectedId !== null) {
        selectedId = null;
        updateTileClasses();
      } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        if (selectedId === null) {
          const first = tiles.find((t) => !t.hinted);
          if (first) { selectedId = first.id; updateTileClasses(); }
          return;
        }
        const curIdx = tiles.findIndex((t) => t.id === selectedId);
        if (curIdx === -1) return;
        const step = e.key === "ArrowLeft" ? -1 : 1;
        let nextIdx = curIdx + step;
        while (nextIdx >= 0 && nextIdx < tiles.length && tiles[nextIdx].hinted) nextIdx += step;
        if (nextIdx >= 0 && nextIdx < tiles.length) {
          e.preventDefault();
          swapTileIndices(curIdx, nextIdx);
        }
      }
    };
    window.addEventListener("keydown", keydownHandler);
    loadRound();
  }

  // =========================================================================
  // GAME 6: 60s SPEED BLITZ (Rapid-Fire Bilingual Recall + Fever Mode)
  // =========================================================================
  function startSpeedBlitz(poolInfo) {
    const meta = GAME_CATALOG.find((g) => g.id === "speed_blitz");
    const pool = poolInfo.playableWords;
    const isCheckpoint = Boolean(poolInfo.isCheckpoint);
    const totalSeconds = isCheckpoint ? 25 : 60;

    const statsHtml = `
      <div class="text-center"><div class="text-[10px] font-extrabold uppercase word-sub">Time</div><div id="sbTime" class="font-mono-num text-lg font-black text-rose-500">${totalSeconds}s</div></div>
      <div class="text-center"><div class="text-[10px] font-extrabold uppercase word-sub">Score</div><div id="sbScore" class="font-mono-num text-lg font-black text-emerald-600">0</div></div>
      <div class="text-center"><div class="text-[10px] font-extrabold uppercase word-sub">Streak</div><div id="sbStreak" class="font-mono-num text-lg font-black text-amber-500">0×</div></div>
    `;

    const bodyHtml = `
      <div id="sbCard" class="surface-card game-panel-card bg-white rounded-3xl border-2 border-slate-200 p-5 sm:p-7 space-y-4 transition-colors">
        <div class="game-progress-track h-2.5 bg-slate-200 rounded-full overflow-hidden">
          <div id="sbBar" class="h-full w-full bg-orange-500 rounded-full origin-left transition-transform duration-300" style="transform: scaleX(1)"></div>
        </div>
        <div class="flex items-center justify-between gap-2 text-xs">
          <div id="sbDir"></div>
          <span id="sbFever" class="hidden font-black uppercase tracking-wider text-amber-500">🔥 2× FEVER MODE</span>
        </div>
        <div id="sbPrompt" class="word-headword text-2xl sm:text-3xl font-black py-1 break-words"></div>
        <div id="sbChoices" class="grid grid-cols-1 sm:grid-cols-2 gap-2.5"></div>
      </div>
    `;

    mountGameShell(meta, statsHtml, bodyHtml, poolInfo);

    let timeLeft = totalSeconds, score = 0, streak = 0, bestStreak = 0, correctCount = 0;
    let currentChoices = [];
    let ended = false;

    const cardEl = document.getElementById("sbCard");
    const choicesEl = document.getElementById("sbChoices");

    function nextQuestion() {
      if (ended) return;
      const entry = pool[Math.floor(Math.random() * pool.length)];
      const q = pickRandomDirection(entry);

      document.getElementById("sbDir").innerHTML = renderDirPill(q.fromLang, q.toLang);
      document.getElementById("sbPrompt").innerHTML = renderGameMeaningHtml(q.promptText, q.promptNotes, {
        lang: q.fromLang,
      });

      const dists = pickChoiceDistractors(entry, pool, 3, q.toLang);
      currentChoices = shuffle([
        { label: q.answerText, notes: q.answerNotes, correct: true },
        ...dists.map((d) => ({ label: d.text, notes: d.notes, correct: false })),
      ]);

      const hasMeaningChoices = q.toLang !== "Cebuano";
      const btnHeightCls = hasMeaningChoices ? "game-choice-meaning py-2" : "game-choice-word py-3";
      choicesEl.innerHTML = currentChoices.map((c, idx) => `
        <button type="button" data-idx="${idx}" class="duo-btn surface-card text-left px-4 ${btnHeightCls} rounded-2xl border-2 border-slate-200 border-b-4 hover:border-orange-400 bg-white font-bold text-sm flex items-center gap-2.5 min-w-0">
          <span class="w-6 h-6 rounded-lg border border-slate-300 text-[11px] font-black flex items-center justify-center shrink-0 opacity-70">${idx + 1}</span>
          <span class="min-w-0 flex-1">
            ${hasMeaningChoices
              ? renderGameMeaningHtml(c.label, c.notes, { lang: q.toLang, compact: true, textClass: "block leading-tight line-clamp-2 break-words" })
              : `<span class="block leading-snug truncate">${esc(c.label)}</span>`
            }
          </span>
        </button>
      `).join("");
    }

    function answer(idx, btnEl) {
      if (ended || !currentChoices[idx]) return;
      const ok = currentChoices[idx].correct;
      if (ok) {
        streak++;
        correctCount++;
        if (streak > bestStreak) bestStreak = streak;
        const mult = streak >= 5 ? 2 : 1;
        const pts = 10 * mult;
        score += pts;
        fx().correct(streak);
        fx().burst(btnEl || cardEl, mult === 2 ? "#ffc800" : "#58cc02", 14);
        fx().floatingText(btnEl || cardEl, `+${pts}`, mult === 2 ? "#ffc800" : "#58cc02");
        if (streak === 5 || streak === 10) fx().comboMilestone(streak);
      } else {
        streak = 0;
        fx().wrong();
        fx().shake(cardEl);
        fx().screenFlash("danger");
      }
      document.getElementById("sbScore").textContent = String(score);
      document.getElementById("sbStreak").textContent = `${streak}×`;
      document.getElementById("sbFever").classList.toggle("hidden", streak < 5);
      cardEl.classList.toggle("border-amber-400", streak >= 5);
      nextQuestion();
    }

    choicesEl.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-idx]");
      if (btn) answer(Number(btn.dataset.idx), btn);
    });

    keydownHandler = (e) => {
      if (["1", "2", "3", "4"].includes(e.key)) {
        const idx = Number(e.key) - 1;
        answer(idx, choicesEl.querySelector(`button[data-idx="${idx}"]`));
      }
    };
    window.addEventListener("keydown", keydownHandler);

    intervalId = setInterval(() => {
      timeLeft--;
      const tEl = document.getElementById("sbTime");
      const bEl = document.getElementById("sbBar");
      if (tEl) tEl.textContent = `${timeLeft}s`;
      if (bEl) bEl.style.transform = `scaleX(${Math.max(0, timeLeft / totalSeconds).toFixed(4)})`;
      if (timeLeft <= 10 && timeLeft > 0) fx().tick(timeLeft <= 5);
      if (timeLeft <= 0) {
        ended = true;
        finishGame({
          gameId: "speed_blitz",
          victory: isCheckpoint ? correctCount >= 6 : correctCount >= 12,
          score,
          metricLabel: "Correct",
          metricValue: correctCount,
          xpEarned: Math.min(80, 10 + correctCount * 2),
          subtitle: `You answered ${correctCount} recall questions in ${totalSeconds} seconds (Best streak ${bestStreak}×)!`,
        });
      }
    }, 1000);

    nextQuestion();
  }

  // =========================================================================
  // GAME 7: TRUE OR FALSE FLASH (Reflex Verification)
  // =========================================================================
  function startTrueFalse(poolInfo) {
    const meta = GAME_CATALOG.find((g) => g.id === "true_false");
    const pool = poolInfo.playableWords;
    const isCheckpoint = Boolean(poolInfo.isCheckpoint);
    const checkpointTarget = isCheckpoint ? 6 : 0;

    const statsHtml = `
      <div class="text-center"><div class="text-[10px] font-extrabold uppercase word-sub">Score</div><div id="tfScore" class="font-mono-num text-lg font-black text-emerald-600">0</div></div>
      <div class="text-center"><div class="text-[10px] font-extrabold uppercase word-sub">${isCheckpoint ? "Goal" : "Streak"}</div><div id="tfStreak" class="font-mono-num text-lg font-black text-amber-500">${isCheckpoint ? `0 / ${checkpointTarget}` : "0×"}</div></div>
      <div class="text-center"><div class="text-[10px] font-extrabold uppercase word-sub">Lives</div><div id="tfLives" class="font-mono-num text-base font-black text-rose-500">❤️❤️❤️</div></div>
    `;

    const bodyHtml = `
      <div id="tfCard" class="surface-card game-panel-card bg-white rounded-3xl border-2 border-slate-200 p-6 sm:p-8 text-center space-y-5">
        <div class="game-progress-track h-2.5 bg-slate-200 rounded-full overflow-hidden">
          <div id="tfTimerBar" class="h-full w-full bg-rose-500 rounded-full origin-left" style="transform: scaleX(1); will-change: transform;"></div>
        </div>
        <div class="space-y-2 py-2">
          <div id="tfPos" class="flex justify-center"></div>
          <div id="tfWord" class="word-headword text-2xl sm:text-4xl font-black break-words"></div>
          <div class="text-xs font-bold uppercase tracking-widest word-sub pt-1">means</div>
          <div id="tfMeaning" class="word-body text-lg sm:text-xl font-bold px-4 py-3 rounded-2xl bg-slate-50 border border-slate-200 tf-meaning-box"></div>
        </div>
        <div id="tfFeedback" class="text-xs font-extrabold min-h-[20px]"></div>
        <div class="grid grid-cols-2 gap-3 max-w-md mx-auto">
          <button type="button" id="tfTrueBtn" class="duo-btn py-4 rounded-2xl bg-[#58cc02] hover:bg-[#4ec000] text-white font-black text-base uppercase border-b-4 border-[#46a302]">
            ✓ True
          </button>
          <button type="button" id="tfFalseBtn" class="duo-btn py-4 rounded-2xl bg-rose-500 hover:bg-rose-600 text-white font-black text-base uppercase border-b-4 border-rose-700">
            ✕ False
          </button>
        </div>
      </div>
    `;

    mountGameShell(meta, statsHtml, bodyHtml, poolInfo);

    let score = 0, streak = 0, bestStreak = 0, correctCount = 0, lives = 3, ended = false, paused = false;
    let curQ = null;
    let cardTime = 5.0, cardRemaining = 5.0, lastTs = performance.now();

    const cardEl = document.getElementById("tfCard");
    const barEl = document.getElementById("tfTimerBar");
    const fbEl = document.getElementById("tfFeedback");

    function updateHud() {
      document.getElementById("tfScore").textContent = String(score);
      document.getElementById("tfStreak").textContent = isCheckpoint ? `${correctCount} / ${checkpointTarget}` : `${streak}×`;
      document.getElementById("tfLives").textContent = "❤️".repeat(Math.max(0, lives)) + "🖤".repeat(Math.max(0, 3 - lives));
    }

    function nextCard() {
      if (ended) return;
      paused = false;
      fbEl.textContent = "";
      const entry = pool[Math.floor(Math.random() * pool.length)];
      const q = pickRandomDirection(entry);
      const wantTrue = pool.length < 2 || Math.random() < 0.5;
      let shown = q.answerText;
      let shownNotes = q.answerNotes;
      let isTrue = true;
      if (!wantTrue) {
        const d = pickChoiceDistractors(entry, pool, 1, q.toLang)[0];
        if (d) { shown = d.text; shownNotes = d.notes; isTrue = false; }
      }
      curQ = { entry, promptText: q.promptText, actual: q.answerText, shown, isTrue, fromLang: q.fromLang, toLang: q.toLang };
      cardTime = Math.max(2.9, 5.2 - Math.min(2.2, streak * 0.16));
      cardRemaining = cardTime;

      document.getElementById("tfPos").innerHTML = renderDirPill(q.fromLang, q.toLang);
      document.getElementById("tfWord").innerHTML = renderGameMeaningHtml(q.promptText, q.promptNotes, {
        lang: q.fromLang,
        centered: true,
      });
      document.getElementById("tfMeaning").innerHTML = renderGameMeaningHtml(shown, shownNotes, {
        lang: q.toLang,
        centered: true,
      });
      barEl.style.transform = "scaleX(1)";
    }

    function submit(guessTrue, btnEl) {
      if (ended || paused || !curQ) return;
      paused = true;
      const ok = guessTrue === curQ.isTrue;
      if (ok) {
        streak++;
        correctCount++;
        if (streak > bestStreak) bestStreak = streak;
        const pts = 10 + Math.min(15, streak * 2);
        score += pts;
        fx().correct(streak);
        fx().burst(btnEl || cardEl, "#58cc02", 16);
        fx().floatingText(btnEl || cardEl, `+${pts}`, "#58cc02");
        fbEl.className = "text-xs font-extrabold min-h-[20px] text-emerald-600";
        fbEl.textContent = curQ.isTrue ? "Correct!" : `Correct! Actual: ${curQ.actual}`;
        updateHud();
        if (isCheckpoint && correctCount >= checkpointTarget) {
          ended = true;
          addTimeout(() => {
            finishGame({
              gameId: "true_false",
              victory: true,
              score,
              metricLabel: "Verified",
              metricValue: `${correctCount}/${checkpointTarget}`,
              xpEarned: Math.min(45, 14 + correctCount * 3),
              subtitle: `You verified all ${correctCount} flash cards (Best streak ${bestStreak}×)!`,
            });
          }, 480);
          return;
        }
        addTimeout(nextCard, 480);
      } else {
        lives--;
        streak = 0;
        fx().wrong();
        fx().shake(cardEl);
        fx().screenFlash("danger");
        fbEl.className = "text-xs font-extrabold min-h-[20px] text-rose-600";
        fbEl.textContent = `${curQ.promptText} = ${curQ.actual}`;
        updateHud();
        if (lives <= 0) {
          ended = true;
          addTimeout(() => {
            finishGame({
              gameId: "true_false",
              victory: score >= 120,
              score,
              metricLabel: "Best Streak",
              metricValue: `${bestStreak}×`,
              xpEarned: Math.min(65, 10 + Math.floor(score / 6)),
              subtitle: `You hit a ${bestStreak}× verification streak!`,
            });
          }, 700);
        } else {
          addTimeout(nextCard, 1100);
        }
      }
    }

    document.getElementById("tfTrueBtn").addEventListener("click", (e) => submit(true, e.currentTarget));
    document.getElementById("tfFalseBtn").addEventListener("click", (e) => submit(false, e.currentTarget));

    keydownHandler = (e) => {
      if (e.key === "t" || e.key === "T" || e.key === "ArrowLeft") submit(true, document.getElementById("tfTrueBtn"));
      if (e.key === "f" || e.key === "F" || e.key === "ArrowRight") submit(false, document.getElementById("tfFalseBtn"));
    };
    window.addEventListener("keydown", keydownHandler);

    function tick(ts) {
      if (ended || !barEl.isConnected) return;
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      if (!paused && curQ) {
        cardRemaining -= dt;
        barEl.style.transform = `scaleX(${Math.max(0, cardRemaining / cardTime).toFixed(4)})`;
        if (cardRemaining <= 0) {
          submit(!curQ.isTrue, cardEl); // Force timeout miss
        }
      }
      rafId = requestAnimationFrame(tick);
    }

    updateHud();
    nextCard();
    lastTs = performance.now();
    rafId = requestAnimationFrame(tick);
  }

  // =========================================================================
  // GAME 8: SENTENCE BUILDER (Contextual Word-Chip Recall)
  // =========================================================================
  function startSentenceBuilder(poolInfo) {
    const meta = GAME_CATALOG.find((g) => g.id === "sentence_builder");
    const isCheckpoint = Boolean(poolInfo.isCheckpoint);
    const maxRounds = isCheckpoint ? 3 : 8;
    const rounds = [];
    for (const entry of shuffle(poolInfo.playableWords)) {
      const valid = (entry.sentences || []).filter((s) => s && s.ceb && (s.en || s.tl || s.translation));
      if (valid.length) {
        const s = valid[Math.floor(Math.random() * valid.length)];
        const ceb = String(s.ceb || "").trim();
        const en = String(s.en || (s.translationLang === "English" ? s.translation : "") || "").trim();
        const tl = String(s.tl || (s.translationLang === "Tagalog" ? s.translation : "") || "").trim();
        const opts = [];
        const addOpt = (fromLang, toLang, promptText, targetText) => {
          if (!promptText || !targetText) return;
          const tokens = targetText.split(/\s+/).filter(Boolean);
          if (tokens.length < 3 || tokens.length > 12) return;
          opts.push({ fromLang, toLang, promptText, tokens });
        };
        addOpt("English", "Cebuano", en, ceb);
        addOpt("Tagalog", "Cebuano", tl, ceb);
        addOpt("Cebuano", "English", ceb, en);
        addOpt("Cebuano", "Tagalog", ceb, tl);
        if (opts.length) {
          const chosen = opts[Math.floor(Math.random() * opts.length)];
          let shuf = shuffle(chosen.tokens);
          if (chosen.tokens.length >= 2 && shuf.join(" ") === chosen.tokens.join(" ")) {
            shuf = [...chosen.tokens.slice(1), chosen.tokens[0]];
          }
          rounds.push({ entry, ...chosen, shuf });
        }
      }
      if (rounds.length >= maxRounds) break;
    }

    const statsHtml = `
      <div class="text-center"><div class="text-[10px] font-extrabold uppercase word-sub">Sentence</div><div id="sntRound" class="font-mono-num text-lg font-black text-cyan-600">1 / ${rounds.length}</div></div>
      <div class="text-center"><div class="text-[10px] font-extrabold uppercase word-sub">Score</div><div id="sntScore" class="font-mono-num text-lg font-black text-emerald-600">0</div></div>
    `;

    const bodyHtml = `
      <div id="sntCard" class="surface-card game-panel-card bg-white rounded-3xl border-2 border-slate-200 p-5 sm:p-7 space-y-5">
        <div class="space-y-2">
          <div id="sntMeta"></div>
          <div id="sntPrompt" class="word-headword text-lg sm:text-xl font-black leading-snug"></div>
        </div>

        <!-- Answer Drop Zone -->
        <div id="sntAnswer" class="min-h-[68px] p-3 rounded-2xl border-2 border-dashed border-cyan-300 bg-cyan-50/40 flex flex-wrap gap-2 items-center transition-colors snt-drop-zone"></div>

        <div id="sntStatus" class="hidden text-xs font-extrabold"></div>

        <!-- Word Chips Bank -->
        <div id="sntBank" class="flex flex-wrap gap-2"></div>

        <div class="flex flex-wrap items-center gap-2 pt-1">
          <button type="button" id="sntNextBtn" class="hidden duo-btn px-5 py-3 rounded-2xl bg-[#58cc02] hover:bg-[#4ec000] text-white font-extrabold text-xs uppercase border-b-4 border-[#46a302]">Next →</button>
          <button type="button" id="sntHintBtn" class="game-hint-btn px-4 py-3 rounded-2xl bg-amber-100 hover:bg-amber-200 text-amber-800 font-extrabold text-xs">Next Word Hint</button>
          <button type="button" id="sntClearBtn" class="game-outline-btn px-4 py-3 rounded-2xl border-2 border-slate-200 font-bold text-xs">Clear</button>
        </div>
      </div>
    `;

    mountGameShell(meta, statsHtml, bodyHtml, poolInfo);

    if (!rounds.length) {
      finishGame({
        gameId: "sentence_builder",
        victory: false,
        score: 0,
        metricLabel: "Sentences",
        metricValue: 0,
        xpEarned: 5,
        subtitle: "Study a few more words with sample sentences to unlock Sentence Builder!",
      });
      return;
    }

    let rIdx = 0, score = 0, solved = 0, locked = false;
    let bank = [], placed = [];
    const ansEl = document.getElementById("sntAnswer");
    const bankEl = document.getElementById("sntBank");
    const cardEl = document.getElementById("sntCard");
    const statusEl = document.getElementById("sntStatus");
    const nextBtn = document.getElementById("sntNextBtn");
    const hintBtn = document.getElementById("sntHintBtn");
    const clearBtn = document.getElementById("sntClearBtn");

    function clearStatus() {
      ansEl.classList.remove("snt-drop-correct", "snt-drop-wrong");
      if (statusEl) {
        statusEl.className = "hidden text-xs font-extrabold";
        statusEl.textContent = "";
      }
      if (nextBtn) nextBtn.classList.add("hidden");
      if (hintBtn) hintBtn.classList.remove("hidden");
      if (clearBtn) clearBtn.classList.remove("hidden");
    }

    function loadRound() {
      if (rIdx >= rounds.length) {
        finishGame({
          gameId: "sentence_builder",
          victory: solved >= Math.ceil(rounds.length * 0.6),
          score,
          metricLabel: "Built",
          metricValue: `${solved}/${rounds.length}`,
          xpEarned: Math.max(20, solved * 7),
          subtitle: `You built ${solved} of ${rounds.length} sentences!`,
        });
        return;
      }
      locked = false;
      const r = rounds[rIdx];
      bank = r.shuf.map((tok, i) => ({ id: i, tok, used: false }));
      placed = [];
      clearStatus();
      document.getElementById("sntRound").textContent = `${rIdx + 1} / ${rounds.length}`;
      document.getElementById("sntScore").textContent = String(score);
      document.getElementById("sntMeta").innerHTML = renderDirPill(r.fromLang, r.toLang);
      document.getElementById("sntPrompt").textContent = r.promptText;
      renderChips();
    }

    function renderChips() {
      ansEl.innerHTML = placed.length
        ? placed.map((t, i) => `<button type="button" data-placed-idx="${i}" class="snt-placed-chip px-3.5 py-2 rounded-xl border-2 border-cyan-500 bg-white text-cyan-900 font-extrabold text-sm shadow-sm hover:scale-95 transition-transform">${esc(t.tok)}</button>`).join("")
        : `<span class="text-xs word-sub">Tap word chips below in order...</span>`;

      bankEl.innerHTML = bank.map((t) => `
        <button type="button" data-bank-id="${t.id}" ${t.used ? "disabled" : ""} class="duo-btn px-3.5 py-2.5 rounded-xl border-2 font-bold text-sm transition-colors ${
          t.used ? "snt-used-chip border-slate-200 bg-slate-100 opacity-30" : "surface-card border-slate-300 border-b-4 bg-white hover:border-cyan-400"
        }">${esc(t.tok)}</button>
      `).join("");
    }

    function evaluateSentenceIfComplete() {
      if (locked) return;
      const r = rounds[rIdx];
      if (!r || placed.length < r.tokens.length) {
        clearStatus();
        return;
      }
      const expected = r.tokens.join(" ");
      const built = placed.map((t) => t.tok).join(" ");
      if (built === expected) {
        locked = true;
        solved++;
        score += 25;
        document.getElementById("sntScore").textContent = String(score);
        ansEl.classList.remove("snt-drop-wrong");
        ansEl.classList.add("snt-drop-correct");
        if (statusEl) {
          statusEl.className = "text-xs font-extrabold text-emerald-600";
          statusEl.textContent = "✓ Correct!";
        }
        if (nextBtn) {
          nextBtn.textContent = rIdx + 1 >= rounds.length ? "Finish →" : "Next →";
          nextBtn.classList.remove("hidden");
        }
        if (hintBtn) hintBtn.classList.add("hidden");
        if (clearBtn) clearBtn.classList.add("hidden");
        fx().correct(2);
        fx().burst(ansEl, "#22c55e", 22);
        fx().floatingText(ansEl, "+25 · Maayo!", "#22c55e");
      } else {
        ansEl.classList.remove("snt-drop-correct");
        ansEl.classList.add("snt-drop-wrong");
        if (statusEl) {
          statusEl.className = "text-xs font-extrabold text-rose-500";
          statusEl.textContent = "Check word order — tap a word above to remove it";
        }
        fx().wrong();
        fx().shake(ansEl);
        fx().floatingText(cardEl, "Check word order!", "#f43f5e");
      }
    }

    function proceedNext() {
      if (!locked) return;
      fx().click();
      rIdx++;
      loadRound();
    }

    if (nextBtn) {
      nextBtn.addEventListener("click", proceedNext);
    }

    keydownHandler = (e) => {
      if (locked && e.key === "Enter") {
        e.preventDefault();
        proceedNext();
      }
    };
    window.addEventListener("keydown", keydownHandler);

    bankEl.addEventListener("click", (e) => {
      if (locked) return;
      const btn = e.target.closest("button[data-bank-id]");
      if (!btn) return;
      const t = bank.find((x) => x.id === Number(btn.dataset.bankId) && !x.used);
      if (!t) return;
      t.used = true;
      placed.push(t);
      fx().pop(placed.length % 8);
      renderChips();
      evaluateSentenceIfComplete();
    });

    ansEl.addEventListener("click", (e) => {
      if (locked) return;
      const btn = e.target.closest("button[data-placed-idx]");
      if (!btn) return;
      const rem = placed.splice(Number(btn.dataset.placedIdx), 1)[0];
      if (rem) rem.used = false;
      clearStatus();
      fx().click();
      renderChips();
    });

    document.getElementById("sntClearBtn").addEventListener("click", () => {
      if (locked) return;
      placed.forEach((t) => { t.used = false; });
      placed = [];
      clearStatus();
      fx().click();
      renderChips();
    });

    document.getElementById("sntHintBtn").addEventListener("click", () => {
      if (locked) return;
      const expected = rounds[rIdx].tokens;
      let ok = 0;
      while (ok < placed.length && placed[ok].tok === expected[ok]) ok++;
      while (placed.length > ok) { placed.pop().used = false; }
      clearStatus();
      if (ok < expected.length) {
        const nextTok = expected[ok];
        const t = bank.find((x) => !x.used && x.tok === nextTok);
        if (t) {
          t.used = true;
          placed.push(t);
          fx().pop(3);
          renderChips();
          evaluateSentenceIfComplete();
        }
      }
    });

    loadRound();
  }

  // =========================================================================
  // GAME DISPATCHER & INIT
  // =========================================================================
  function dispatchGame(gameId, poolInfo, origin) {
    cleanupTimers();
    activeGame = gameId;
    setActiveState(true);
    const keepPirate = Boolean(checkpointContext && checkpointContext.keepPirateTheme);
    document.body.classList.toggle("pirate-game-active", keepPirate);
    if (keepPirate) {
      deactivateGameTheme();
      fx().whoosh();
      if (typeof fx().startMusic === "function") fx().startMusic("pirate_raid");
    } else {
      activateGameTheme(gameId, origin);
      fx().whoosh();
      if (typeof fx().startMusic === "function") fx().startMusic(gameId);
    }

    switch (gameId) {
      case "falling_words": startFallingWords(poolInfo); break;
      case "crossword": startCrossword(poolInfo); break;
      case "word_search": startWordSearch(poolInfo); break;
      case "memory_flip": startMemoryFlip(poolInfo); break;
      case "scramble": startScramble(poolInfo); break;
      case "speed_blitz": startSpeedBlitz(poolInfo); break;
      case "true_false": startTrueFalse(poolInfo); break;
      case "sentence_builder": startSentenceBuilder(poolInfo); break;
      default:
        deactivateGameTheme();
        if (!checkpointContext) renderHub();
        break;
    }
    window.scrollTo(0, 0);
  }

  function launchGame(gameId, origin) {
    checkpointContext = null;
    const poolInfo = getStudiedPool();
    dispatchGame(gameId, poolInfo, origin);
  }

  function launchCheckpointGame({ gameId, containerEl, lessonWords, checkpointNumber = 1, lessonNum = 1, onComplete, onBack, origin, isReviewFinale = false, keepPirateTheme = false, subtitleLabel = "", continueLabel = "" }) {
    checkpointContext = { gameId, containerEl, lessonWords, checkpointNumber, lessonNum, onComplete, onBack, isReviewFinale, keepPirateTheme, subtitleLabel, continueLabel };
    const poolInfo = buildCheckpointPoolInfo(lessonWords, lessonNum, checkpointNumber);
    dispatchGame(gameId, poolInfo, origin);
  }

  function init(config) {
    host = config;
    bindGlobalTapTracker();
    bindHeaderGameControls();
    const gridEl = document.getElementById("gamesCatalogGrid");
    if (gridEl && !gridEl.dataset.bound) {
      gridEl.dataset.bound = "1";
      gridEl.addEventListener("click", (e) => {
        const card = e.target.closest("button[data-game-id]");
        if (!card) return;
        fx().click();
        const origin = extractOriginFromEvent(e, card);
        launchGame(card.dataset.gameId, origin);
      });
    }
  }

  function stopActiveGame() {
    cleanupTimers();
    const keepPirate = Boolean(checkpointContext && checkpointContext.keepPirateTheme);
    if (activeGame && !keepPirate && typeof fx().stopMusic === "function") fx().stopMusic();
    activeGame = null;
    checkpointContext = null;
    document.body.classList.remove("pirate-game-active");
    setActiveState(false);
    hideHeaderGameControls();
    deactivateGameTheme();
  }

  window.SugboGames = {
    init,
    renderHub,
    launchGame,
    launchCheckpointGame,
    stopActiveGame,
    deactivateGameTheme,
    renderGameLogoSvg,
    getCatalog: () => GAME_CATALOG,
    getGameMeta,
    getEligibleCheckpointGames,
  };
})();
