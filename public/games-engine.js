/* ============================================================================
 * SugboLingo Recall Arcade — 10 Vocabulary Recall Mini-Games (window.SugboGames)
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
      id: "hangman",
      title: "Parol Word Rescue",
      tag: "Letter Recall",
      accent: "indigo",
      icon: "sparkles",
      desc: "Guess the Cebuano word letter-by-letter from its definition before the 6 lantern stars dim.",
    },
    {
      id: "sentence_builder",
      title: "Sentence Builder",
      tag: "Context",
      accent: "cyan",
      icon: "align-left",
      desc: "Arrange scrambled Cebuano words into real sample sentences using the translation clue.",
    },
    {
      id: "type_rush",
      title: "Type Rush 60s",
      tag: "Active Recall",
      accent: "lime",
      icon: "keyboard",
      desc: "Type as many Cebuano words as you can in 60 seconds with diacritic & typo-grace checking.",
    },
  ];

  let host = null; // { getVocab, getState, parseWordEntry, evaluateTypedAnswer, awardGameXp, onActiveChange, escapeHtml }
  let langPref = "mixed"; // "mixed" | "english" | "tagalog"
  let activeGame = null;
  let checkpointContext = null; // { gameId, containerEl, lessonWords, checkpointNumber, lessonNum, onComplete }
  let keydownHandler = null;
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
    const firstSense = (String(text || "").split(/\s*;\s*/)[0] || String(text || "")).trim();
    if (firstSense.length <= maxLen) return firstSense;
    const firstTwo = firstSense.split(/\s*,\s*/).slice(0, 2).join(", ");
    if (firstTwo.length <= maxLen) return firstTwo;
    return firstSense.slice(0, maxLen - 1).trimEnd() + "…";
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
  // BESPOKE ARCADE SVG LOGOS (10 UNIQUE VIBRANT GAME EMBLEMS)
  // =========================================================================
  function renderGameLogoSvg(gameId) {
    const gloss = `<path d="M12,18 Q40,6 68,18 L68,28 Q40,18 12,28 Z" fill="rgba(255,255,255,0.22)"/>`;
    const rim = `<rect x="2" y="2" width="76" height="76" rx="20" fill="none" stroke="rgba(255,255,255,0.34)" stroke-width="2"/>`;

    switch (gameId) {
      case "falling_words":
        return `
          <svg viewBox="0 0 80 80" class="w-full h-full block" aria-hidden="true">
            <defs>
              <linearGradient id="gl_fw_bg" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#34d399"/>
                <stop offset="52%" stop-color="#059669"/>
                <stop offset="100%" stop-color="#065f46"/>
              </linearGradient>
              <linearGradient id="gl_fw_bar" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stop-color="#fde047"/>
                <stop offset="100%" stop-color="#f59e0b"/>
              </linearGradient>
            </defs>
            <rect width="80" height="80" rx="22" fill="url(#gl_fw_bg)"/>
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
            <rect x="13" y="59" width="54" height="9" rx="4.5" fill="url(#gl_fw_bar)" stroke="#ffffff" stroke-width="1.6"/>
            <path d="M22,63.5 H58" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" opacity="0.65"/>
            ${rim}
          </svg>
        `;

      case "crossword":
        return `
          <svg viewBox="0 0 80 80" class="w-full h-full block" aria-hidden="true">
            <defs>
              <linearGradient id="gl_cw_bg" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#38bdf8"/>
                <stop offset="55%" stop-color="#0284c7"/>
                <stop offset="100%" stop-color="#1e3a8a"/>
              </linearGradient>
            </defs>
            <rect width="80" height="80" rx="22" fill="url(#gl_cw_bg)"/>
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
              <linearGradient id="gl_ws_bg" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#a78bfa"/>
                <stop offset="52%" stop-color="#7c3aed"/>
                <stop offset="100%" stop-color="#4c1d95"/>
              </linearGradient>
            </defs>
            <rect width="80" height="80" rx="22" fill="url(#gl_ws_bg)"/>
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
              <linearGradient id="gl_mf_bg" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#fbbf24"/>
                <stop offset="52%" stop-color="#f59e0b"/>
                <stop offset="100%" stop-color="#b45309"/>
              </linearGradient>
            </defs>
            <rect width="80" height="80" rx="22" fill="url(#gl_mf_bg)"/>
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
              <linearGradient id="gl_sc_bg" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#2dd4bf"/>
                <stop offset="52%" stop-color="#0d9488"/>
                <stop offset="100%" stop-color="#115e59"/>
              </linearGradient>
            </defs>
            <rect width="80" height="80" rx="22" fill="url(#gl_sc_bg)"/>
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
              <linearGradient id="gl_sb_bg" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#fb923c"/>
                <stop offset="50%" stop-color="#ea580c"/>
                <stop offset="100%" stop-color="#9a3412"/>
              </linearGradient>
              <linearGradient id="gl_sb_bolt" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#fef9c3"/>
                <stop offset="100%" stop-color="#facc15"/>
              </linearGradient>
            </defs>
            <rect width="80" height="80" rx="22" fill="url(#gl_sb_bg)"/>
            ${gloss}
            <!-- Racing stopwatch shell -->
            <rect x="34" y="10" width="12" height="5" rx="2.5" fill="#fed7aa"/>
            <circle cx="40" cy="43" r="24" fill="rgba(15,23,42,0.34)" stroke="#ffedd5" stroke-width="3.2"/>
            <circle cx="40" cy="43" r="18.5" fill="none" stroke="rgba(254,215,170,0.45)" stroke-width="2" stroke-dasharray="3 4.2"/>
            <!-- Massive electrifying lightning bolt -->
            <polygon points="44,17 25,45 38,45 33,67 56,37 43,37" fill="url(#gl_sb_bolt)" stroke="#7c2d12" stroke-width="2" stroke-linejoin="round"/>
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
              <clipPath id="gl_tf_clip">
                <rect width="80" height="80" rx="22"/>
              </clipPath>
              <linearGradient id="gl_tf_yes" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#4ade80"/>
                <stop offset="100%" stop-color="#15803d"/>
              </linearGradient>
              <linearGradient id="gl_tf_no" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#fb7185"/>
                <stop offset="100%" stop-color="#be123c"/>
              </linearGradient>
            </defs>
            <g clip-path="url(#gl_tf_clip)">
              <!-- Split Emerald / Crimson duotone -->
              <polygon points="0,0 80,0 0,80" fill="url(#gl_tf_yes)"/>
              <polygon points="80,0 80,80 0,80" fill="url(#gl_tf_no)"/>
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

      case "hangman":
        return `
          <svg viewBox="0 0 80 80" class="w-full h-full block" aria-hidden="true">
            <defs>
              <linearGradient id="gl_hm_bg" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#6366f1"/>
                <stop offset="55%" stop-color="#4338ca"/>
                <stop offset="100%" stop-color="#1e1b4b"/>
              </linearGradient>
              <radialGradient id="gl_hm_glow" cx="50%" cy="44%" r="44%">
                <stop offset="0%" stop-color="#fef08a" stop-opacity="0.72"/>
                <stop offset="100%" stop-color="#fef08a" stop-opacity="0"/>
              </radialGradient>
            </defs>
            <rect width="80" height="80" rx="22" fill="url(#gl_hm_bg)"/>
            ${gloss}
            <circle cx="40" cy="36" r="30" fill="url(#gl_hm_glow)"/>
            <!-- Filipino Parol lantern ring & flowing tassels -->
            <circle cx="40" cy="36" r="22" fill="none" stroke="#fde047" stroke-width="2.4" opacity="0.9"/>
            <path d="M31,55 L26,71 L33,67 Z" fill="#f43f5e"/>
            <path d="M49,55 L54,71 L47,67 Z" fill="#38bdf8"/>
            <path d="M40,56 L40,72" stroke="#fde047" stroke-width="3" stroke-linecap="round"/>
            <!-- Radiant 5-point Parol star -->
            <polygon points="40,12 46.2,27.2 62.5,28.5 50,39.2 53.8,55 40,46.2 26.2,55 30,39.2 17.5,28.5 33.8,27.2"
                     fill="#facc15" stroke="#ffffff" stroke-width="1.8" stroke-linejoin="round"/>
            <polygon points="40,22 43.2,30.5 52,31.2 45.2,36.8 47.4,45.5 40,40.6 32.6,45.5 34.8,36.8 28,31.2 36.8,30.5"
                     fill="#fef9c3"/>
            <!-- Twinkling sky dots -->
            <circle cx="15" cy="18" r="2" fill="#e0e7ff"/>
            <circle cx="65" cy="17" r="1.8" fill="#fef08a"/>
            ${rim}
          </svg>
        `;

      case "sentence_builder":
        return `
          <svg viewBox="0 0 80 80" class="w-full h-full block" aria-hidden="true">
            <defs>
              <linearGradient id="gl_snb_bg" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#22d3ee"/>
                <stop offset="55%" stop-color="#0284c7"/>
                <stop offset="100%" stop-color="#0c4a6e"/>
              </linearGradient>
            </defs>
            <rect width="80" height="80" rx="22" fill="url(#gl_snb_bg)"/>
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

      case "type_rush":
      default:
        return `
          <svg viewBox="0 0 80 80" class="w-full h-full block" aria-hidden="true">
            <defs>
              <linearGradient id="gl_tr_bg" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#a3e635"/>
                <stop offset="52%" stop-color="#65a30d"/>
                <stop offset="100%" stop-color="#365314"/>
              </linearGradient>
            </defs>
            <rect width="80" height="80" rx="22" fill="url(#gl_tr_bg)"/>
            ${gloss}
            <!-- Kinetic speed lines -->
            <line x1="12" y1="18" x2="36" y2="18" stroke="#ecfccb" stroke-width="3" stroke-linecap="round" opacity="0.8"/>
            <line x1="22" y1="25" x2="54" y2="25" stroke="#fef08a" stroke-width="2.6" stroke-linecap="round" opacity="0.85"/>
            <!-- 3D mechanical keycaps -->
            <g font-family="Plus Jakarta Sans,sans-serif" font-weight="900" text-anchor="middle">
              <!-- Key S -->
              <rect x="11" y="32" width="21" height="21" rx="6" fill="#3f6212"/>
              <rect x="11" y="29" width="21" height="20" rx="6" fill="#ffffff" stroke="#365314" stroke-width="1.3"/>
              <text x="21.5" y="43.2" fill="#365314" font-size="12.5">S</text>
              <!-- Key G -->
              <rect x="35" y="32" width="21" height="21" rx="6" fill="#3f6212"/>
              <rect x="35" y="29" width="21" height="20" rx="6" fill="#fef08a" stroke="#a16207" stroke-width="1.3"/>
              <text x="45.5" y="43.2" fill="#713f12" font-size="12.5">G</text>
              <!-- Space / Enter bar -->
              <rect x="18" y="56" width="49" height="12" rx="5" fill="#1a2e05"/>
              <rect x="18" y="53.5" width="49" height="11.5" rx="5" fill="#ecfccb" stroke="#365314" stroke-width="1.3"/>
              <path d="M46,59.5 H36 M39,56.8 L36,59.5 L39,62.2" fill="none" stroke="#365314" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
            </g>
            <!-- Turbo spark -->
            <polygon points="65,14 60,25 65,25 62,34 71,22 66,22" fill="#fde047" stroke="#365314" stroke-width="1" stroke-linejoin="round"/>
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
      indigo: { color: "#4f46e5", glow: "rgba(79, 70, 229, 0.38)", text: "text-indigo-500" },
      cyan: { color: "#0891b2", glow: "rgba(8, 145, 178, 0.36)", text: "text-cyan-600" },
      lime: { color: "#65a30d", glow: "rgba(101, 163, 13, 0.36)", text: "text-lime-600" },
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
              <div class="text-[10px] font-extrabold uppercase tracking-wider ${a.text} opacity-90">${esc(g.tag)}</div>
            </div>
          </button>
        `;
      }).join("");
    }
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

    const subtitleText = isCheckpoint
      ? `Lesson ${checkpointContext.lessonNum} · Checkpoint #${checkpointContext.checkpointNumber}`
      : `${poolInfo.usedStarterFallback ? "Starter Preview Pool" : `Your ${poolInfo.studiedCount} Studied Words`}`;

    stageEl.innerHTML = `
      <div class="max-w-3xl mx-auto space-y-3 sm:space-y-4 fade-in" id="activeGameRoot" data-game="${meta.id}" data-checkpoint="${isCheckpoint ? "1" : "0"}">
        <!-- Unified Game HUD Bar -->
        <div class="surface-card bg-white rounded-2xl border-2 ${isCheckpoint ? "border-emerald-300" : "border-slate-200"} px-3.5 py-2.5 sm:px-4 sm:py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 sm:gap-3">
          <div class="flex items-center gap-2.5 min-w-0 flex-1">
            ${
              isCheckpoint
                ? `<div class="w-10 h-10 rounded-xl shrink-0 overflow-hidden shadow-sm" aria-hidden="true">
                    ${renderGameLogoSvg(meta.id)}
                  </div>`
                : `<button type="button" id="gameBackBtn" aria-label="Back to Games" class="p-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-600 min-w-[40px] min-h-[40px] flex items-center justify-center shrink-0 game-hud-btn">
                    <i data-lucide="arrow-left" class="w-4 h-4"></i>
                  </button>`
            }
            <div class="min-w-0 flex-1">
              <div class="word-headword font-black text-sm sm:text-base leading-tight truncate">${esc(meta.title)}</div>
              <div class="text-[11px] word-sub truncate">${esc(subtitleText)}</div>
            </div>
          </div>

          <div class="flex items-center gap-3 sm:gap-4 shrink-0" id="gameHudStats">
            ${statsHtml}
          </div>

          <div class="flex items-center gap-1.5 shrink-0">
            <button type="button" id="gameRestartBtn" aria-label="Restart Game" title="Restart" class="p-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-600 min-w-[40px] min-h-[40px] flex items-center justify-center game-hud-btn">
              <i data-lucide="rotate-ccw" class="w-4 h-4"></i>
            </button>
          </div>
        </div>

        <!-- Game Playfield -->
        <div id="gamePlayfield" class="relative">
          ${bodyHtml}
        </div>

        <!-- End Summary Overlay (hidden until win / game over) -->
        <div id="gameResultCard" class="hidden surface-card bg-white rounded-3xl border-2 border-emerald-200 p-6 sm:p-7 text-center space-y-4 fade-in"></div>
      </div>
    `;

    const backBtn = document.getElementById("gameBackBtn");
    if (backBtn) {
      backBtn.addEventListener("click", () => {
        fx().click();
        renderHub();
      });
    }

    document.getElementById("gameRestartBtn").addEventListener("click", (e) => {
      fx().click();
      const origin = extractOriginFromEvent(e, e.currentTarget);
      if (checkpointContext) {
        launchCheckpointGame(Object.assign({}, checkpointContext, { origin }));
      } else {
        launchGame(meta.id, origin);
      }
    });
    if (window.lucide) lucide.createIcons();
  }

  function finishGame({ gameId, victory, score, metricLabel, metricValue, xpEarned, subtitle }) {
    cleanupTimers();
    if (typeof fx().stopMusic === "function") fx().stopMusic();
    document.body.dataset.gameState = "gameover";

    const isCheckpoint = Boolean(checkpointContext);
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

    const headingText = isCheckpoint
      ? (victory ? "Checkpoint Cleared!" : "Checkpoint Complete!")
      : (victory ? "Maayo Kaayo! Victory!" : "Round Complete!");

    resultEl.classList.remove("hidden");
    resultEl.innerHTML = `
      <div class="w-16 h-16 mx-auto rounded-3xl ${victory ? "bg-amber-100 text-amber-500" : "bg-sky-100 text-sky-600"} flex items-center justify-center">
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
                Continue Lesson &rarr;
              </button>
              <button type="button" id="gamePlayAgainBtn" class="surface-card w-full sm:w-auto px-5 py-3 rounded-2xl border-2 border-slate-200 font-extrabold text-sm hover:border-emerald-400">
                Replay Mini-Game
              </button>
            `
            : `
              <button type="button" id="gamePlayAgainBtn" data-start="true" class="duo-btn w-full sm:w-auto px-6 py-3 rounded-2xl bg-[#58cc02] hover:bg-[#4ec000] text-white font-extrabold text-sm uppercase border-b-4 border-[#46a302]">
                Play Again
              </button>
              <button type="button" id="gameReturnHubBtn" class="surface-card w-full sm:w-auto px-5 py-3 rounded-2xl border-2 border-slate-200 font-extrabold text-sm hover:border-emerald-400">
                All 10 Games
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
      document.getElementById("gamePlayAgainBtn").addEventListener("click", (e) => {
        fx().click();
        const origin = extractOriginFromEvent(e, e.currentTarget);
        launchCheckpointGame(Object.assign({}, ctx, { origin }));
      });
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
    if (window.lucide) lucide.createIcons();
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

        <div class="surface-card bg-white rounded-2xl border-2 border-slate-200 p-3 sm:p-4 space-y-2.5">
          <div class="flex items-center justify-between gap-2 text-xs">
            <span class="font-extrabold uppercase tracking-wider word-sub">Choose meaning for locked word:</span>
            <span id="fwLockedWord" class="font-black text-sm text-emerald-600">—</span>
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
      const meaning = pickMeaning(entry, nextWordId);
      const lane = (nextWordId % 3); // 0, 1, 2 spread lanes
      const xPct = lane === 0 ? 18 + Math.random() * 14 : lane === 1 ? 44 + Math.random() * 12 : 68 + Math.random() * 14;
      const speed = 28 + Math.min(48, wave * 5.5) + Math.random() * 8;

      const el = document.createElement("div");
      el.className = "fw-word-pill absolute px-3.5 py-2 rounded-2xl border-2 font-extrabold text-sm sm:text-base shadow-lg transition-colors whitespace-nowrap";
      el.style.left = `${xPct}%`;
      el.style.transform = `translate(-50%, 0px)`;
      el.textContent = entry.word;
      layerEl.appendChild(el);

      entities.push({
        id: nextWordId++,
        entry,
        meaning,
        xPct,
        y: -12,
        speed,
        el,
      });
      fx().whoosh();
      syncLockedTarget();
    }

    function syncLockedTarget() {
      if (entities.length === 0) {
        lockedId = null;
        lockedLabel.textContent = "Incoming...";
        choicesEl.innerHTML = "";
        return;
      }
      // Lock onto lowest (highest y) falling word
      entities.sort((a, b) => b.y - a.y);
      const target = entities[0];
      const changed = target.id !== lockedId;
      lockedId = target.id;

      entities.forEach((e, idx) => {
        if (idx === 0) {
          e.el.className = "fw-word-pill absolute px-4 py-2 rounded-2xl border-2 border-emerald-400 bg-emerald-950/95 text-emerald-100 font-black text-base shadow-xl whitespace-nowrap z-10";
        } else {
          e.el.className = "fw-word-pill absolute px-3.5 py-1.5 rounded-2xl border-2 border-slate-600 bg-slate-800/90 text-slate-200 font-bold text-sm shadow whitespace-nowrap opacity-85";
        }
      });

      if (changed) {
        lockedLabel.textContent = `${target.entry.word} (${target.meaning.lang})`;
        const dists = pickDistractors(target.entry, pool, 3, target.meaning.lang, target.id);
        currentChoices = shuffle([
          { text: target.meaning.text, correct: true },
          ...dists.map((d) => ({ text: d.text, correct: false })),
        ]);
        choicesEl.innerHTML = currentChoices.map((c, idx) => `
          <button type="button" data-idx="${idx}" class="duo-btn surface-card text-left px-3.5 py-3 rounded-2xl border-2 border-slate-200 border-b-4 hover:border-emerald-400 bg-white font-bold text-xs sm:text-sm flex items-center gap-2.5 min-h-[48px] transition">
            <span class="w-6 h-6 rounded-lg border border-slate-300 text-[11px] font-black flex items-center justify-center shrink-0 opacity-70">${idx + 1}</span>
            <span class="leading-snug">${esc(c.text)}</span>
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
        else syncLockedTarget();
      } else {
        combo = 0;
        if (btnEl) {
          btnEl.classList.add("border-rose-400", "bg-rose-50", "text-rose-700");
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
      if (ended) return;
      const rawDt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;

      if (hitstop > 0) {
        hitstop -= rawDt;
        rafId = requestAnimationFrame(tick);
        return;
      }

      const arenaH = arenaEl.clientHeight || 320;
      const dangerY = arenaH - 42;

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
        ent.el.style.transform = `translate(-50%, ${Math.round(ent.y)}px)`;
        if (ent.y >= dangerY) {
          const r = ent.el.getBoundingClientRect();
          fx().burst(r.left + r.width / 2, r.top, "#f43f5e", 16);
          fx().floatingText(r.left + r.width / 2, r.top - 10, `${ent.entry.word} = ${ent.meaning.text}`, "#f43f5e");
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
        else syncLockedTarget();
      } else if (entities.length > 0) {
        syncLockedTarget();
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
      const m = pickMeaning(p.entry, idx);
      return {
        id: `${n}_${p.dir}`,
        number: n,
        word: p.entry.word,
        answer: p.letters,
        clue: `${m.text}`,
        lang: m.lang,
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
        <div id="cwActiveClue" class="surface-card bg-sky-50 border-2 border-sky-200 rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
          <div class="min-w-0">
            <div id="cwActiveMeta" class="text-[11px] font-extrabold uppercase tracking-wider text-sky-700">Select a clue</div>
            <div id="cwActiveText" class="word-headword text-sm sm:text-base font-bold mt-0.5">—</div>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <button type="button" id="cwHintBtn" class="px-3 py-2 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-800 text-xs font-extrabold min-h-[40px] flex items-center gap-1">
              <i data-lucide="lightbulb" class="w-3.5 h-3.5"></i><span>Hint</span>
            </button>
          </div>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
          <!-- Grid -->
          <div class="lg:col-span-7 surface-card bg-white rounded-3xl border-2 border-slate-200 p-3 sm:p-4 flex flex-col items-center gap-3 overflow-x-auto">
            <div id="cwGrid" class="grid gap-1" style="grid-template-columns: repeat(${cw.cols}, minmax(0, 1fr));"></div>
            <!-- Compact Mobile Letter Keyboard -->
            <div id="cwKeyboard" class="w-full flex flex-wrap justify-center gap-1 pt-2 border-t border-slate-100"></div>
          </div>

          <!-- Clues List -->
          <div class="lg:col-span-5 surface-card bg-white rounded-3xl border-2 border-slate-200 p-4 space-y-3 max-h-[420px] overflow-y-auto">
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
              ? "border-sky-500 bg-sky-100 text-sky-950 ring-2 ring-sky-400/50"
              : isSolved
              ? "border-emerald-400 bg-emerald-50 text-emerald-800"
              : isWord
              ? "border-sky-300 bg-sky-50/70 text-slate-900"
              : "border-slate-300 bg-white text-slate-800";
            html += `
              <button type="button" data-r="${r}" data-c="${c}" class="cw-cell relative ${cellPx} rounded-lg border-2 font-black uppercase flex items-center justify-center transition ${cls}">
                ${num ? `<span class="absolute top-0.5 left-1 text-[9px] font-extrabold opacity-65 leading-none">${num}</span>` : ""}
                <span>${esc(val)}</span>
              </button>
            `;
          }
        }
      }
      gridEl.innerHTML = html;

      if (activePlacement) {
        document.getElementById("cwActiveMeta").textContent = `${activePlacement.number} ${activePlacement.dir.toUpperCase()} · ${activePlacement.posLabel} · ${activePlacement.lang} · ${activePlacement.answer.length} letters`;
        document.getElementById("cwActiveText").textContent = activePlacement.clue;
      }

      const renderClueList = (dir) =>
        cw.placements
          .filter((p) => p.dir === dir)
          .map((p) => {
            const isAct = activePlacement && activePlacement.id === p.id;
            const done = solvedIds.has(p.id);
            return `
              <button type="button" data-pid="${p.id}" class="cw-clue w-full text-left px-3 py-2 rounded-xl border text-xs transition ${
                done
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800 line-through opacity-80"
                  : isAct
                  ? "border-sky-400 bg-sky-50 text-sky-900 font-bold"
                  : "border-slate-200 hover:border-sky-300 word-body"
              }">
                <span class="font-black mr-1">${p.number}.</span>${esc(p.clue)} <span class="opacity-60">(${p.answer.length})</span>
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
      `<button type="button" data-key="BACK" class="px-2.5 h-9 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-extrabold text-xs">⌫</button>`;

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
        const m = pickMeaning(cand.entry, placements.length);
        placements.push({
          rank: cand.entry.rank,
          word: cand.entry.word,
          answer: cand.letters,
          clue: m.text,
          lang: m.lang,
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
        <div class="lg:col-span-7 surface-card bg-white rounded-3xl border-2 border-slate-200 p-3.5 sm:p-4 space-y-3">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-bold word-sub">Tap first letter, then last letter of a word</span>
            <button type="button" id="wsHintBtn" class="px-3 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-800 text-xs font-extrabold flex items-center gap-1 min-h-[36px]">
              <i data-lucide="lightbulb" class="w-3.5 h-3.5"></i><span>Hint</span>
            </button>
          </div>
          <div id="wsGrid" class="grid gap-1 max-w-[396px] mx-auto select-none" style="grid-template-columns: repeat(${ws.size}, minmax(0, 1fr));"></div>
        </div>
        <div class="lg:col-span-5 surface-card bg-white rounded-3xl border-2 border-slate-200 p-4 space-y-2.5">
          <div class="text-xs font-extrabold uppercase tracking-wider text-violet-600">Recall &amp; Find These Meanings</div>
          <div id="wsClues" class="space-y-2"></div>
        </div>
      </div>
    `;

    mountGameShell(meta, statsHtml, bodyHtml, poolInfo);

    const foundRanks = new Set();
    let startCell = null;
    let hintedKey = null;
    let hintsUsed = 0;

    const gridEl = document.getElementById("wsGrid");
    const cluesEl = document.getElementById("wsClues");

    function renderAll() {
      const foundCells = new Set();
      ws.placements.forEach((p) => {
        if (foundRanks.has(p.rank)) p.cells.forEach(({ r, c }) => foundCells.add(`${r},${c}`));
      });

      let html = "";
      for (let r = 0; r < ws.size; r++) {
        for (let c = 0; c < ws.size; c++) {
          const key = `${r},${c}`;
          const isStart = startCell && startCell.r === r && startCell.c === c;
          const isFound = foundCells.has(key);
          const isHint = hintedKey === key;
          const cls = isStart
            ? "border-sky-500 bg-sky-500 text-white scale-105"
            : isHint
            ? "border-amber-400 bg-amber-100 text-amber-900 animate-pulse"
            : isFound
            ? "border-emerald-400 bg-emerald-100 text-emerald-900"
            : "border-slate-200 bg-slate-50 hover:border-violet-400 text-slate-800 ws-tile-idle";
          html += `<button type="button" data-r="${r}" data-c="${c}" class="aspect-square rounded-xl border-2 font-black text-sm sm:text-base flex items-center justify-center transition ${cls}">${ws.grid[r][c]}</button>`;
        }
      }
      gridEl.innerHTML = html;

      cluesEl.innerHTML = ws.placements.map((p) => {
        const done = foundRanks.has(p.rank);
        return `
          <div class="px-3 py-2.5 rounded-xl border-2 text-xs transition ${
            done ? "border-emerald-300 bg-emerald-50 text-emerald-900" : "border-slate-200 word-body"
          }">
            <div class="flex items-center justify-between gap-2">
              <span class="font-bold">${esc(p.clue)}</span>
              <span class="text-[10px] font-extrabold uppercase opacity-65 shrink-0">${p.lang} · ${p.answer.length}L</span>
            </div>
            ${done ? `<div class="mt-1 font-black text-emerald-700 text-sm">✓ ${esc(p.word)}</div>` : ""}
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
      for (let i = 0; i < len; i++) {
        picked += ws.grid[startCell.r + dr * i][startCell.c + dc * i];
      }
      const reversed = picked.split("").reverse().join("");
      const match = ws.placements.find(
        (p) => !foundRanks.has(p.rank) && (p.answer === picked || p.answer === reversed)
      );

      if (match) {
        foundRanks.add(match.rank);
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
      chosen.flatMap((entry, idx) => {
        const m = pickMeaning(entry, idx);
        return [
          { uid: `c_${entry.rank}`, rank: entry.rank, kind: "ceb", label: entry.word, sub: "Cebuano" },
          { uid: `m_${entry.rank}`, rank: entry.rank, kind: "mean", label: m.text, sub: m.lang },
        ];
      })
    );

    const statsHtml = `
      <div class="text-center"><div class="text-[10px] font-extrabold uppercase word-sub">Pairs</div><div id="mfPairs" class="font-mono-num text-lg font-black text-emerald-600">0 / ${pairCount}</div></div>
      <div class="text-center"><div class="text-[10px] font-extrabold uppercase word-sub">Moves</div><div id="mfMoves" class="font-mono-num text-lg font-black text-sky-600">0</div></div>
      <div class="text-center"><div class="text-[10px] font-extrabold uppercase word-sub">Streak</div><div id="mfStreak" class="font-mono-num text-lg font-black text-amber-500">0×</div></div>
    `;

    const bodyHtml = `
      <div id="mfGrid" class="grid grid-cols-3 sm:grid-cols-4 gap-2.5 sm:gap-3"></div>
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

    function renderGrid() {
      gridEl.innerHTML = deck.map((card, idx) => {
        const isMatched = matchedRanks.has(card.rank);
        const isUp = isMatched || flipped.includes(idx);
        const frontStyle = card.kind === "ceb"
          ? "border-emerald-400 bg-emerald-50 text-emerald-950"
          : "border-sky-400 bg-sky-50 text-sky-950";
        return `
          <button type="button" data-idx="${idx}" ${isMatched ? "disabled" : ""} class="mf-card relative h-24 sm:h-28 rounded-2xl border-2 p-2.5 flex flex-col items-center justify-center text-center transition-all duration-200 ${
            isMatched
              ? "border-emerald-300 bg-emerald-50/60 opacity-55 scale-[0.97]"
              : isUp
              ? `${frontStyle} shadow-md`
              : "surface-card border-slate-200 border-b-4 hover:border-amber-400 bg-white"
          }">
            ${
              isUp
                ? `<span class="text-[9px] font-extrabold uppercase tracking-wider opacity-60">${esc(card.sub)}</span>
                   <span class="font-extrabold ${card.kind === "ceb" ? "text-base sm:text-lg" : "text-xs sm:text-sm leading-snug"} mt-0.5 break-words line-clamp-3">${esc(card.label)}</span>`
                : `<span class="w-9 h-9 rounded-xl bg-amber-50 text-amber-500 flex items-center justify-center font-black text-lg">?</span>`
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
    const rounds = (candidates.length >= roundLimit ? candidates : shuffle(poolInfo.playableWords)).slice(0, roundLimit);

    const statsHtml = `
      <div class="text-center"><div class="text-[10px] font-extrabold uppercase word-sub">Round</div><div id="scRound" class="font-mono-num text-lg font-black text-sky-600">1 / ${rounds.length}</div></div>
      <div class="text-center"><div class="text-[10px] font-extrabold uppercase word-sub">Score</div><div id="scScore" class="font-mono-num text-lg font-black text-emerald-600">0</div></div>
      <div class="text-center"><div class="text-[10px] font-extrabold uppercase word-sub">Streak</div><div id="scStreak" class="font-mono-num text-lg font-black text-amber-500">0×</div></div>
    `;

    const bodyHtml = `
      <div id="scCard" class="surface-card bg-white rounded-3xl border-2 border-slate-200 p-5 sm:p-7 space-y-5 text-center">
        <div class="space-y-1">
          <div id="scMeta" class="text-xs font-extrabold uppercase tracking-wider text-teal-600">Meaning Clue</div>
          <div id="scClue" class="word-headword text-xl sm:text-2xl font-black"></div>
          <div id="scAltClue" class="text-xs word-sub"></div>
        </div>

        <!-- Answer Slots -->
        <div id="scSlots" class="flex flex-wrap justify-center gap-2 min-h-[54px]"></div>

        <!-- Letter Tiles Bank -->
        <div id="scBank" class="flex flex-wrap justify-center gap-2 pt-2"></div>

        <div class="flex flex-wrap justify-center gap-2 pt-2">
          <button type="button" id="scClearBtn" class="px-4 py-2.5 rounded-xl border-2 border-slate-200 text-xs font-extrabold hover:border-slate-400 min-h-[42px]">Clear</button>
          <button type="button" id="scHintBtn" class="px-4 py-2.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-800 text-xs font-extrabold min-h-[42px]">Hint Letter</button>
          <button type="button" id="scSkipBtn" class="px-4 py-2.5 rounded-xl border-2 border-slate-200 text-xs font-bold word-sub hover:border-rose-300 min-h-[42px]">Skip</button>
        </div>
      </div>
    `;

    mountGameShell(meta, statsHtml, bodyHtml, poolInfo);

    let rIdx = 0, score = 0, streak = 0, solved = 0;
    let answer = "", bank = [], placed = [], locked = false;

    const cardEl = document.getElementById("scCard");
    const slotsEl = document.getElementById("scSlots");
    const bankEl = document.getElementById("scBank");

    function loadRound() {
      if (rIdx >= rounds.length) {
        finishGame({
          gameId: "scramble",
          victory: solved >= Math.ceil(rounds.length * 0.6),
          score,
          metricLabel: "Unscrambled",
          metricValue: `${solved}/${rounds.length}`,
          xpEarned: Math.max(15, solved * 5),
          subtitle: `You unscrambled ${solved} of ${rounds.length} studied Cebuano words!`,
        });
        return;
      }
      locked = false;
      const entry = rounds[rIdx];
      answer = normLetters(entry.word);
      const m = pickMeaning(entry, rIdx);
      let letters = shuffle(answer.split(""));
      if (new Set(letters).size > 1 && letters.join("") === answer) {
        letters = [...letters.slice(1), letters[0]];
      }
      bank = letters.map((ch, i) => ({ id: i, ch, used: false }));
      placed = [];

      document.getElementById("scRound").textContent = `${rIdx + 1} / ${rounds.length}`;
      document.getElementById("scScore").textContent = String(score);
      document.getElementById("scStreak").textContent = `${streak}×`;
      document.getElementById("scMeta").textContent = `${m.lang} Meaning · ${entry.posTags[0]?.label || "Word"}`;
      document.getElementById("scClue").textContent = m.text;
      document.getElementById("scAltClue").textContent =
        m.lang === "English" && !entry.tlIsEnglishFallback && entry.tlClean ? `Tagalog: ${compactMeaning(entry.tlClean)}` : "";
      renderTiles();
    }

    function renderTiles() {
      slotsEl.innerHTML = Array.from({ length: answer.length }, (_, i) => {
        const tile = placed[i];
        return tile
          ? `<button type="button" data-slot="${i}" class="w-11 h-12 sm:w-12 sm:h-13 rounded-2xl border-2 border-teal-500 border-b-4 bg-teal-50 text-teal-900 font-black text-lg flex items-center justify-center transition hover:scale-95">${tile.ch}</button>`
          : `<div class="w-11 h-12 sm:w-12 sm:h-13 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 sc-empty-slot"></div>`;
      }).join("");

      bankEl.innerHTML = bank.map((t) => `
        <button type="button" data-bank-id="${t.id}" ${t.used ? "disabled" : ""} class="duo-btn w-11 h-12 sm:w-12 sm:h-13 rounded-2xl border-2 font-black text-lg flex items-center justify-center transition ${
          t.used
            ? "border-slate-200 bg-slate-100 opacity-25"
            : "surface-card border-slate-300 border-b-4 bg-white hover:border-teal-400"
        }">${t.ch}</button>
      `).join("");
    }

    function checkSolved() {
      if (placed.length < answer.length) return;
      const attempt = placed.map((t) => t.ch).join("");
      if (attempt === answer) {
        locked = true;
        streak++;
        solved++;
        const pts = 15 + streak * 3;
        score += pts;
        fx().correct(streak);
        fx().burst(slotsEl, "#14b8a6", 20);
        fx().floatingText(slotsEl, `+${pts} · ${rounds[rIdx].word}`, "#14b8a6");
        addTimeout(() => { rIdx++; loadRound(); }, 550);
      } else {
        streak = 0;
        fx().wrong();
        fx().shake(slotsEl);
        document.getElementById("scStreak").textContent = "0×";
      }
    }

    function pickBankTile(tileId) {
      if (locked) return;
      const t = bank.find((x) => x.id === tileId && !x.used);
      if (!t || placed.length >= answer.length) return;
      t.used = true;
      placed.push(t);
      fx().pop(placed.length);
      renderTiles();
      checkSolved();
    }

    bankEl.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-bank-id]");
      if (btn) pickBankTile(Number(btn.dataset.bankId));
    });

    slotsEl.addEventListener("click", (e) => {
      if (locked) return;
      const btn = e.target.closest("button[data-slot]");
      if (!btn) return;
      const idx = Number(btn.dataset.slot);
      const removed = placed.splice(idx, 1)[0];
      if (removed) removed.used = false;
      fx().click();
      renderTiles();
    });

    document.getElementById("scClearBtn").addEventListener("click", () => {
      if (locked) return;
      placed.forEach((t) => { t.used = false; });
      placed = [];
      fx().click();
      renderTiles();
    });

    document.getElementById("scHintBtn").addEventListener("click", () => {
      if (locked || placed.length >= answer.length) return;
      // Clear any wrong prefix first
      let okLen = 0;
      while (okLen < placed.length && placed[okLen].ch === answer[okLen]) okLen++;
      while (placed.length > okLen) {
        const rem = placed.pop();
        rem.used = false;
      }
      const needCh = answer[okLen];
      const t = bank.find((x) => !x.used && x.ch === needCh);
      if (t) pickBankTile(t.id);
    });

    document.getElementById("scSkipBtn").addEventListener("click", () => {
      if (locked) return;
      streak = 0;
      fx().wrong();
      fx().floatingText(cardEl, `Answer: ${rounds[rIdx].word}`, "#f43f5e");
      rIdx++;
      loadRound();
    });

    keydownHandler = (e) => {
      if (locked || e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^[a-zA-Z]$/.test(e.key)) {
        const ch = e.key.toUpperCase();
        const t = bank.find((x) => !x.used && x.ch === ch);
        if (t) { e.preventDefault(); pickBankTile(t.id); }
      } else if (e.key === "Backspace" && placed.length > 0) {
        e.preventDefault();
        const rem = placed.pop();
        rem.used = false;
        fx().click();
        renderTiles();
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
      <div id="sbCard" class="surface-card bg-white rounded-3xl border-2 border-slate-200 p-5 sm:p-7 space-y-4 transition-colors">
        <div class="h-2.5 bg-slate-200 rounded-full overflow-hidden">
          <div id="sbBar" class="h-full bg-orange-500 rounded-full transition-all duration-300" style="width:100%"></div>
        </div>
        <div class="flex items-center justify-between text-xs">
          <span id="sbDir" class="font-extrabold uppercase tracking-wider text-orange-600">Cebuano → Meaning</span>
          <span id="sbFever" class="hidden font-black uppercase tracking-wider text-amber-500">🔥 2× FEVER MODE</span>
        </div>
        <div id="sbPrompt" class="word-headword text-2xl sm:text-3xl font-black py-1 break-words"></div>
        <div id="sbChoices" class="grid grid-cols-1 sm:grid-cols-2 gap-2.5"></div>
      </div>
    `;

    mountGameShell(meta, statsHtml, bodyHtml, poolInfo);

    let timeLeft = totalSeconds, score = 0, streak = 0, bestStreak = 0, correctCount = 0, qNum = 0;
    let currentChoices = [];
    let ended = false;

    const cardEl = document.getElementById("sbCard");
    const choicesEl = document.getElementById("sbChoices");

    function nextQuestion() {
      if (ended) return;
      const entry = pool[Math.floor(Math.random() * pool.length)];
      const m = pickMeaning(entry, qNum++);
      const reverse = qNum % 2 === 0;

      document.getElementById("sbDir").textContent = reverse ? `${m.lang} → Cebuano` : `Cebuano → ${m.lang}`;
      document.getElementById("sbPrompt").textContent = reverse ? m.text : entry.word;

      const dists = pickDistractors(entry, pool, 3, m.lang, qNum);
      currentChoices = shuffle([
        { label: reverse ? entry.word : m.text, correct: true },
        ...dists.map((d) => ({ label: reverse ? d.entry.word : d.text, correct: false })),
      ]);

      choicesEl.innerHTML = currentChoices.map((c, idx) => `
        <button type="button" data-idx="${idx}" class="duo-btn surface-card text-left px-4 py-3.5 rounded-2xl border-2 border-slate-200 border-b-4 hover:border-orange-400 bg-white font-bold text-sm flex items-center gap-2.5 min-h-[52px]">
          <span class="w-6 h-6 rounded-lg border border-slate-300 text-[11px] font-black flex items-center justify-center shrink-0 opacity-70">${idx + 1}</span>
          <span class="leading-snug">${esc(c.label)}</span>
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
      if (bEl) bEl.style.width = `${Math.max(0, (timeLeft / totalSeconds) * 100)}%`;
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
      <div id="tfCard" class="surface-card bg-white rounded-3xl border-2 border-slate-200 p-6 sm:p-8 text-center space-y-5">
        <div class="h-2.5 bg-slate-200 rounded-full overflow-hidden">
          <div id="tfTimerBar" class="h-full bg-rose-500 rounded-full" style="width:100%"></div>
        </div>
        <div class="space-y-2 py-2">
          <div id="tfPos" class="text-xs font-extrabold uppercase tracking-wider text-rose-600">Word Verification</div>
          <div id="tfWord" class="word-headword text-3xl sm:text-4xl font-black"></div>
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
        <div class="text-[11px] word-sub">Shortcuts: T / ← for True · F / → for False</div>
      </div>
    `;

    mountGameShell(meta, statsHtml, bodyHtml, poolInfo);

    let score = 0, streak = 0, bestStreak = 0, correctCount = 0, lives = 3, qIdx = 0, ended = false, paused = false;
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
      const m = pickMeaning(entry, qIdx++);
      const wantTrue = pool.length < 2 || Math.random() < 0.5;
      let shown = m.text;
      let isTrue = true;
      if (!wantTrue) {
        const d = pickDistractors(entry, pool, 1, m.lang, qIdx)[0];
        if (d) { shown = d.text; isTrue = false; }
      }
      curQ = { entry, actual: m.text, shown, isTrue, lang: m.lang };
      cardTime = Math.max(2.9, 5.2 - Math.min(2.2, streak * 0.16));
      cardRemaining = cardTime;

      document.getElementById("tfPos").textContent = `${entry.posTags[0]?.label || "Word"} · ${m.lang}`;
      document.getElementById("tfWord").textContent = entry.word;
      document.getElementById("tfMeaning").textContent = shown;
      barEl.style.width = "100%";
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
        fbEl.textContent = curQ.isTrue ? "Correct!" : `Correct! Actual meaning: ${curQ.actual}`;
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
        fbEl.textContent = `${curQ.entry.word} = ${curQ.actual}`;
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
      if (ended) return;
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      if (!paused && curQ) {
        cardRemaining -= dt;
        barEl.style.width = `${Math.max(0, (cardRemaining / cardTime) * 100)}%`;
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
  // GAME 8: PAROL WORD RESCUE (Cultural Hangman Letter-by-Letter Recall)
  // =========================================================================
  function startHangman(poolInfo) {
    const meta = GAME_CATALOG.find((g) => g.id === "hangman");
    const isCheckpoint = Boolean(poolInfo.isCheckpoint);
    const roundLimit = isCheckpoint ? 3 : 8;
    const candidates = shuffle(poolInfo.playableWords.filter((w) => normLetters(w.word).length >= 3));
    const rounds = (candidates.length >= roundLimit ? candidates : shuffle(poolInfo.playableWords)).slice(0, roundLimit);

    const statsHtml = `
      <div class="text-center"><div class="text-[10px] font-extrabold uppercase word-sub">Word</div><div id="hmRound" class="font-mono-num text-lg font-black text-indigo-600">1 / ${rounds.length}</div></div>
      <div class="text-center"><div class="text-[10px] font-extrabold uppercase word-sub">Score</div><div id="hmScore" class="font-mono-num text-lg font-black text-emerald-600">0</div></div>
      <div class="text-center"><div class="text-[10px] font-extrabold uppercase word-sub">Stars</div><div id="hmStars" class="font-mono-num text-lg font-black text-amber-500">6 / 6</div></div>
    `;

    const bodyHtml = `
      <div id="hmCard" class="surface-card bg-white rounded-3xl border-2 border-slate-200 p-5 sm:p-6 space-y-5 text-center">
        <!-- Custom SVG Parol Lantern Star Meter -->
        <div class="flex flex-col items-center gap-2">
          <div id="hmLantern" class="flex items-center justify-center gap-2"></div>
          <div id="hmClueMeta" class="text-xs font-extrabold uppercase tracking-wider text-indigo-600">Definition Clue</div>
          <div id="hmClue" class="word-headword text-xl sm:text-2xl font-black"></div>
          <div id="hmAltClue" class="text-xs word-sub"></div>
        </div>

        <!-- Masked Cebuano Word Slots -->
        <div id="hmWordSlots" class="flex flex-wrap justify-center gap-2 py-1"></div>

        <!-- A-Z Keyboard -->
        <div id="hmKeyboard" class="flex flex-wrap justify-center gap-1.5 max-w-lg mx-auto"></div>
      </div>
    `;

    mountGameShell(meta, statsHtml, bodyHtml, poolInfo);

    let rIdx = 0, score = 0, rescued = 0, misses = 0, locked = false;
    let answer = "", guessed = new Set();

    const lanternEl = document.getElementById("hmLantern");
    const slotsEl = document.getElementById("hmWordSlots");
    const kbEl = document.getElementById("hmKeyboard");
    const cardEl = document.getElementById("hmCard");

    function renderLantern() {
      const lit = Math.max(0, 6 - misses);
      let svg = "";
      for (let i = 0; i < 6; i++) {
        const on = i < lit;
        svg += `<svg viewBox="0 0 24 24" class="w-7 h-7 transition-all duration-200 ${on ? "text-amber-400 scale-100" : "text-slate-300 scale-90 opacity-45"}"><path fill="currentColor" stroke="${on ? "#d97706" : "#94a3b8"}" stroke-width="1.5" d="M12 2.5l2.7 5.6 6.2.9-4.5 4.4 1.1 6.2L12 16.7 6.5 19.6l1.1-6.2-4.5-4.4 6.2-.9z"/></svg>`;
      }
      lanternEl.innerHTML = svg;
      document.getElementById("hmStars").textContent = `${lit} / 6`;
    }

    function renderWordAndKeys() {
      slotsEl.innerHTML = answer.split("").map((ch) => {
        const show = guessed.has(ch) || misses >= 6;
        return `<div class="w-10 h-12 sm:w-11 sm:h-13 rounded-2xl border-2 flex items-center justify-center font-black text-xl ${
          show
            ? misses >= 6 && !guessed.has(ch)
              ? "border-rose-300 bg-rose-50 text-rose-600"
              : "border-indigo-400 bg-indigo-50 text-indigo-900"
            : "border-slate-300 bg-slate-50 hm-blank"
        }">${show ? ch : ""}</div>`;
      }).join("");

      kbEl.innerHTML = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").map((ch) => {
        const tried = guessed.has(ch);
        const inWord = answer.includes(ch);
        const cls = !tried
          ? "surface-card border-slate-300 border-b-4 bg-white hover:border-indigo-400"
          : inWord
          ? "border-emerald-400 bg-emerald-100 text-emerald-800 opacity-75"
          : "border-slate-200 bg-slate-100 text-slate-400 opacity-45";
        return `<button type="button" data-ch="${ch}" ${tried ? "disabled" : ""} class="w-9 h-10 sm:w-10 sm:h-11 rounded-xl border-2 font-extrabold text-sm transition ${cls}">${ch}</button>`;
      }).join("");
    }

    function loadRound() {
      if (rIdx >= rounds.length) {
        finishGame({
          gameId: "hangman",
          victory: rescued >= Math.ceil(rounds.length * 0.6),
          score,
          metricLabel: "Rescued",
          metricValue: `${rescued}/${rounds.length}`,
          xpEarned: Math.max(15, rescued * 6),
          subtitle: `You rescued ${rescued} of ${rounds.length} Cebuano lantern words!`,
        });
        return;
      }
      locked = false;
      misses = 0;
      guessed = new Set();
      const entry = rounds[rIdx];
      answer = normLetters(entry.word);
      const m = pickMeaning(entry, rIdx);

      document.getElementById("hmRound").textContent = `${rIdx + 1} / ${rounds.length}`;
      document.getElementById("hmScore").textContent = String(score);
      document.getElementById("hmClueMeta").textContent = `${m.lang} Meaning · ${entry.posTags[0]?.label || "Word"}`;
      document.getElementById("hmClue").textContent = m.text;
      document.getElementById("hmAltClue").textContent =
        m.lang === "English" && !entry.tlIsEnglishFallback && entry.tlClean ? `Tagalog: ${compactMeaning(entry.tlClean)}` : "";
      renderLantern();
      renderWordAndKeys();
    }

    function guess(ch, btnEl) {
      if (locked || guessed.has(ch)) return;
      guessed.add(ch);
      if (answer.includes(ch)) {
        fx().pop(Math.min(7, guessed.size));
        const allRevealed = answer.split("").every((c) => guessed.has(c));
        renderWordAndKeys();
        if (allRevealed) {
          locked = true;
          rescued++;
          const pts = 20 + (6 - misses) * 3;
          score += pts;
          fx().correct(2);
          fx().burst(slotsEl, "#6366f1", 22);
          fx().floatingText(slotsEl, `+${pts} · ${rounds[rIdx].word}`, "#6366f1");
          addTimeout(() => { rIdx++; loadRound(); }, 700);
        }
      } else {
        misses++;
        fx().wrong();
        fx().shake(cardEl);
        renderLantern();
        renderWordAndKeys();
        if (misses >= 6) {
          locked = true;
          fx().screenFlash("danger");
          fx().floatingText(slotsEl, `Answer: ${rounds[rIdx].word}`, "#f43f5e");
          addTimeout(() => { rIdx++; loadRound(); }, 1150);
        }
      }
    }

    kbEl.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-ch]");
      if (btn) guess(btn.dataset.ch, btn);
    });

    keydownHandler = (e) => {
      if (!locked && !e.ctrlKey && !e.metaKey && !e.altKey && /^[a-zA-Z]$/.test(e.key)) {
        guess(e.key.toUpperCase());
      }
    };
    window.addEventListener("keydown", keydownHandler);
    loadRound();
  }

  // =========================================================================
  // GAME 9: SENTENCE BUILDER (Contextual Word-Chip Recall)
  // =========================================================================
  function startSentenceBuilder(poolInfo) {
    const meta = GAME_CATALOG.find((g) => g.id === "sentence_builder");
    const isCheckpoint = Boolean(poolInfo.isCheckpoint);
    const maxRounds = isCheckpoint ? 3 : 8;
    const rounds = [];
    for (const entry of shuffle(poolInfo.playableWords)) {
      const valid = (entry.sentences || []).filter((s) => {
        if (!s || !s.ceb || !s.translation) return false;
        const len = s.ceb.trim().split(/\s+/).length;
        return len >= 3 && len <= 11;
      });
      if (valid.length) {
        const s = valid[Math.floor(Math.random() * valid.length)];
        const tokens = s.ceb.trim().split(/\s+/);
        let shuf = shuffle(tokens);
        if (tokens.length >= 2 && shuf.join(" ") === tokens.join(" ")) shuf = [...tokens.slice(1), tokens[0]];
        rounds.push({ entry, sentence: s, tokens, shuf });
      }
      if (rounds.length >= maxRounds) break;
    }

    const statsHtml = `
      <div class="text-center"><div class="text-[10px] font-extrabold uppercase word-sub">Sentence</div><div id="sntRound" class="font-mono-num text-lg font-black text-cyan-600">1 / ${rounds.length}</div></div>
      <div class="text-center"><div class="text-[10px] font-extrabold uppercase word-sub">Score</div><div id="sntScore" class="font-mono-num text-lg font-black text-emerald-600">0</div></div>
    `;

    const bodyHtml = `
      <div id="sntCard" class="surface-card bg-white rounded-3xl border-2 border-slate-200 p-5 sm:p-7 space-y-5">
        <div class="space-y-1.5">
          <div id="sntMeta" class="text-xs font-extrabold uppercase tracking-wider text-cyan-600">Translate into Cebuano</div>
          <div id="sntPrompt" class="word-headword text-lg sm:text-xl font-black leading-snug"></div>
          <div id="sntFocus" class="text-xs word-sub"></div>
        </div>

        <!-- Answer Drop Zone -->
        <div id="sntAnswer" class="min-h-[68px] p-3 rounded-2xl border-2 border-dashed border-cyan-300 bg-cyan-50/40 flex flex-wrap gap-2 items-center snt-drop-zone"></div>

        <!-- Word Chips Bank -->
        <div id="sntBank" class="flex flex-wrap gap-2"></div>

        <div class="flex flex-wrap items-center gap-2 pt-1">
          <button type="button" id="sntCheckBtn" class="duo-btn px-5 py-3 rounded-2xl bg-[#58cc02] hover:bg-[#4ec000] text-white font-extrabold text-xs uppercase border-b-4 border-[#46a302]">Check Sentence</button>
          <button type="button" id="sntHintBtn" class="px-4 py-3 rounded-2xl bg-amber-100 hover:bg-amber-200 text-amber-800 font-extrabold text-xs">Next Word Hint</button>
          <button type="button" id="sntClearBtn" class="px-4 py-3 rounded-2xl border-2 border-slate-200 font-bold text-xs">Clear</button>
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

    function loadRound() {
      if (rIdx >= rounds.length) {
        finishGame({
          gameId: "sentence_builder",
          victory: solved >= Math.ceil(rounds.length * 0.6),
          score,
          metricLabel: "Built",
          metricValue: `${solved}/${rounds.length}`,
          xpEarned: Math.max(20, solved * 7),
          subtitle: `You built ${solved} of ${rounds.length} authentic Cebuano sentences!`,
        });
        return;
      }
      locked = false;
      const r = rounds[rIdx];
      bank = r.shuf.map((tok, i) => ({ id: i, tok, used: false }));
      placed = [];
      document.getElementById("sntRound").textContent = `${rIdx + 1} / ${rounds.length}`;
      document.getElementById("sntScore").textContent = String(score);
      const sntMetaEl = document.getElementById("sntMeta");
      const sntPromptEl = document.getElementById("sntPrompt");
      if (r.sentence.en && r.sentence.tl) {
        sntMetaEl.textContent = "English & Tagalog → Cebuano";
        sntPromptEl.innerHTML = `<div class="space-y-1.5"><div><span class="text-[10px] font-extrabold uppercase tracking-wider text-emerald-600 mr-2">EN</span><span>${esc(r.sentence.en)}</span></div><div class="text-sm font-semibold opacity-85"><span class="text-[10px] font-extrabold uppercase tracking-wider text-sky-600 mr-2">TL</span><span>${esc(r.sentence.tl)}</span></div></div>`;
      } else {
        sntMetaEl.textContent = `${r.sentence.translationLang || "Translation"} → Cebuano`;
        sntPromptEl.textContent = r.sentence.translation;
      }
      document.getElementById("sntFocus").textContent = `Studied word featured: "${r.entry.word}" (${compactMeaning(r.entry.enClean)})`;
      renderChips();
    }

    function renderChips() {
      ansEl.innerHTML = placed.length
        ? placed.map((t, i) => `<button type="button" data-placed-idx="${i}" class="px-3.5 py-2 rounded-xl border-2 border-cyan-500 bg-white text-cyan-900 font-extrabold text-sm shadow-sm hover:scale-95 transition">${esc(t.tok)}</button>`).join("")
        : `<span class="text-xs word-sub">Tap word chips below in order...</span>`;

      bankEl.innerHTML = bank.map((t) => `
        <button type="button" data-bank-id="${t.id}" ${t.used ? "disabled" : ""} class="duo-btn px-3.5 py-2.5 rounded-xl border-2 font-bold text-sm transition ${
          t.used ? "border-slate-200 bg-slate-100 opacity-25" : "surface-card border-slate-300 border-b-4 bg-white hover:border-cyan-400"
        }">${esc(t.tok)}</button>
      `).join("");
    }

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
    });

    ansEl.addEventListener("click", (e) => {
      if (locked) return;
      const btn = e.target.closest("button[data-placed-idx]");
      if (!btn) return;
      const rem = placed.splice(Number(btn.dataset.placedIdx), 1)[0];
      if (rem) rem.used = false;
      fx().click();
      renderChips();
    });

    document.getElementById("sntClearBtn").addEventListener("click", () => {
      if (locked) return;
      placed.forEach((t) => { t.used = false; });
      placed = [];
      fx().click();
      renderChips();
    });

    document.getElementById("sntHintBtn").addEventListener("click", () => {
      if (locked) return;
      const expected = rounds[rIdx].tokens;
      let ok = 0;
      while (ok < placed.length && placed[ok].tok === expected[ok]) ok++;
      while (placed.length > ok) { placed.pop().used = false; }
      if (ok < expected.length) {
        const nextTok = expected[ok];
        const t = bank.find((x) => !x.used && x.tok === nextTok);
        if (t) {
          t.used = true;
          placed.push(t);
          fx().pop(3);
          renderChips();
        }
      }
    });

    document.getElementById("sntCheckBtn").addEventListener("click", () => {
      if (locked) return;
      const expected = rounds[rIdx].tokens.join(" ");
      const built = placed.map((t) => t.tok).join(" ");
      if (built === expected) {
        locked = true;
        solved++;
        score += 25;
        fx().correct(2);
        fx().burst(ansEl, "#06b6d4", 22);
        fx().floatingText(ansEl, "+25 · Maayo!", "#06b6d4");
        addTimeout(() => { rIdx++; loadRound(); }, 650);
      } else {
        fx().wrong();
        fx().shake(ansEl);
        fx().floatingText(cardEl, "Check word order!", "#f43f5e");
      }
    });

    loadRound();
  }

  // =========================================================================
  // GAME 10: TYPE RUSH 60s (Active Recall Typing Sprint)
  // =========================================================================
  function startTypeRush(poolInfo) {
    const meta = GAME_CATALOG.find((g) => g.id === "type_rush");
    const pool = poolInfo.playableWords;
    const isCheckpoint = Boolean(poolInfo.isCheckpoint);
    const totalSeconds = isCheckpoint ? 25 : 60;

    const statsHtml = `
      <div class="text-center"><div class="text-[10px] font-extrabold uppercase word-sub">Time</div><div id="trTime" class="font-mono-num text-lg font-black text-rose-500">${totalSeconds}s</div></div>
      <div class="text-center"><div class="text-[10px] font-extrabold uppercase word-sub">Score</div><div id="trScore" class="font-mono-num text-lg font-black text-emerald-600">0</div></div>
      <div class="text-center"><div class="text-[10px] font-extrabold uppercase word-sub">Streak</div><div id="trStreak" class="font-mono-num text-lg font-black text-amber-500">0×</div></div>
    `;

    const bodyHtml = `
      <div id="trCard" class="surface-card bg-white rounded-3xl border-2 border-slate-200 p-5 sm:p-7 space-y-4">
        <div class="h-2.5 bg-slate-200 rounded-full overflow-hidden">
          <div id="trBar" class="h-full bg-lime-500 rounded-full transition-all duration-300" style="width:100%"></div>
        </div>
        <div class="space-y-1">
          <div id="trMeta" class="text-xs font-extrabold uppercase tracking-wider text-lime-700">Type the Cebuano Word</div>
          <div id="trPrompt" class="word-headword text-2xl sm:text-3xl font-black"></div>
          <div id="trPattern" class="font-mono-num text-sm font-bold tracking-widest word-sub pt-1"></div>
        </div>
        <div class="flex flex-col sm:flex-row gap-2">
          <input id="trInput" type="text" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="Type Cebuano word & press Enter..."
            class="input-field flex-1 px-4 py-3.5 rounded-2xl border-2 border-slate-300 focus:border-[#58cc02] focus:outline-none text-base font-bold" />
          <button type="button" id="trSubmitBtn" class="duo-btn px-6 py-3.5 rounded-2xl bg-[#58cc02] hover:bg-[#4ec000] text-white font-extrabold text-sm uppercase border-b-4 border-[#46a302]">
            Submit
          </button>
        </div>
        <div class="flex items-center justify-between gap-2">
          <div id="trFeedback" class="text-xs font-extrabold min-h-[18px]"></div>
          <div class="flex items-center gap-2">
            <button type="button" id="trHintBtn" class="px-3 py-2 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-800 text-xs font-extrabold">Hint</button>
            <button type="button" id="trSkipBtn" class="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold word-sub hover:border-rose-300">Skip</button>
          </div>
        </div>
      </div>
    `;

    mountGameShell(meta, statsHtml, bodyHtml, poolInfo);

    let timeLeft = totalSeconds, score = 0, streak = 0, bestStreak = 0, typedCount = 0, qNum = 0, hintLevel = 0, ended = false;
    let curEntry = null;

    const inputEl = document.getElementById("trInput");
    const fbEl = document.getElementById("trFeedback");
    const cardEl = document.getElementById("trCard");

    function renderPattern() {
      if (!curEntry) return;
      const chars = Array.from(curEntry.word);
      const mask = chars.map((ch, i) => (ch === " " || ch === "-" ? ch : i < hintLevel ? ch : "_")).join(" ");
      document.getElementById("trPattern").textContent = `${mask} (${chars.length})`;
    }

    function nextWord() {
      if (ended) return;
      curEntry = pool[Math.floor(Math.random() * pool.length)];
      const m = pickMeaning(curEntry, qNum++);
      hintLevel = 0;
      document.getElementById("trMeta").textContent = `${m.lang} → Cebuano · ${curEntry.posTags[0]?.label || "Word"}`;
      document.getElementById("trPrompt").textContent = m.text;
      renderPattern();
      inputEl.value = "";
      inputEl.focus();
    }

    function checkTyped() {
      if (ended || !curEntry) return;
      const val = inputEl.value.trim();
      if (!val) return;
      const evalRes = host && host.evaluateTypedAnswer
        ? host.evaluateTypedAnswer(val, curEntry.word)
        : { isCorrect: normLetters(val) === normLetters(curEntry.word), isNearMiss: false };

      if (evalRes.isCorrect) {
        streak++;
        typedCount++;
        if (streak > bestStreak) bestStreak = streak;
        const pts = Math.max(8, 15 + streak * 2 - hintLevel * 3);
        score += pts;
        fx().correct(streak);
        fx().burst(inputEl, "#84cc16", 18);
        fx().floatingText(inputEl, `+${pts}`, "#65a30d");
        fbEl.className = "text-xs font-extrabold min-h-[18px] text-emerald-600";
        fbEl.textContent = evalRes.isNearMiss ? `Close! "${curEntry.word}"` : `✓ ${curEntry.word}`;
        document.getElementById("trScore").textContent = String(score);
        document.getElementById("trStreak").textContent = `${streak}×`;
        nextWord();
      } else {
        streak = 0;
        fx().wrong();
        fx().shake(inputEl);
        fbEl.className = "text-xs font-extrabold min-h-[18px] text-rose-600";
        fbEl.textContent = "Not quite — try again or tap Hint!";
        document.getElementById("trStreak").textContent = "0×";
      }
    }

    document.getElementById("trSubmitBtn").addEventListener("click", checkTyped);
    inputEl.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); checkTyped(); }
    });
    document.getElementById("trHintBtn").addEventListener("click", () => {
      if (!curEntry) return;
      hintLevel = Math.min(Math.max(1, curEntry.word.length - 1), hintLevel + 1);
      fx().pop(2);
      renderPattern();
      inputEl.focus();
    });
    document.getElementById("trSkipBtn").addEventListener("click", () => {
      if (!curEntry) return;
      streak = 0;
      fx().wrong();
      fbEl.className = "text-xs font-extrabold min-h-[18px] text-amber-600";
      fbEl.textContent = `Skipped — Answer: ${curEntry.word}`;
      document.getElementById("trStreak").textContent = "0×";
      nextWord();
    });

    intervalId = setInterval(() => {
      timeLeft--;
      const tEl = document.getElementById("trTime");
      const bEl = document.getElementById("trBar");
      if (tEl) tEl.textContent = `${timeLeft}s`;
      if (bEl) bEl.style.width = `${Math.max(0, (timeLeft / totalSeconds) * 100)}%`;
      if (timeLeft <= 10 && timeLeft > 0) fx().tick(timeLeft <= 5);
      if (timeLeft <= 0) {
        ended = true;
        finishGame({
          gameId: "type_rush",
          victory: isCheckpoint ? typedCount >= 4 : typedCount >= 8,
          score,
          metricLabel: "Words Typed",
          metricValue: typedCount,
          xpEarned: Math.min(80, 12 + typedCount * 3),
          subtitle: `You typed ${typedCount} Cebuano words from memory in ${totalSeconds} seconds!`,
        });
      }
    }, 1000);

    nextWord();
  }

  // =========================================================================
  // GAME DISPATCHER & INIT
  // =========================================================================
  function dispatchGame(gameId, poolInfo, origin) {
    cleanupTimers();
    activeGame = gameId;
    setActiveState(true);
    activateGameTheme(gameId, origin);
    fx().whoosh();
    if (typeof fx().startMusic === "function") fx().startMusic(gameId);

    switch (gameId) {
      case "falling_words": startFallingWords(poolInfo); break;
      case "crossword": startCrossword(poolInfo); break;
      case "word_search": startWordSearch(poolInfo); break;
      case "memory_flip": startMemoryFlip(poolInfo); break;
      case "scramble": startScramble(poolInfo); break;
      case "speed_blitz": startSpeedBlitz(poolInfo); break;
      case "true_false": startTrueFalse(poolInfo); break;
      case "hangman": startHangman(poolInfo); break;
      case "sentence_builder": startSentenceBuilder(poolInfo); break;
      case "type_rush": startTypeRush(poolInfo); break;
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

  function launchCheckpointGame({ gameId, containerEl, lessonWords, checkpointNumber = 1, lessonNum = 1, onComplete, origin }) {
    checkpointContext = { gameId, containerEl, lessonWords, checkpointNumber, lessonNum, onComplete };
    const poolInfo = buildCheckpointPoolInfo(lessonWords, lessonNum, checkpointNumber);
    dispatchGame(gameId, poolInfo, origin);
  }

  function init(config) {
    host = config;
    bindGlobalTapTracker();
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
    if (activeGame && typeof fx().stopMusic === "function") fx().stopMusic();
    activeGame = null;
    checkpointContext = null;
    setActiveState(false);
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
