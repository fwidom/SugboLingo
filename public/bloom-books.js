/* ============================================================================
 * SugboLingo Native Interactive Cebuano Books Reader (window.SugboBooks)
 * - Curated catalog of 415 Creative Commons Cebuano books from SIL Bloom
 *   Library (#1-#415, sorted by word count) plus 289 verified Public-Domain
 *   Cebuano literary readings (#416-#704, unpaginated, book-grouped &
 *   sequential, ending with Ang Biblia 1917, complete Noli Me Tángere, and
 *   complete El Filibusterismo).
 * - Loads /bloom-books.bin via native DecompressionStream("gzip").
 * - Single-Page Continuous Reader with:
 *     * All story sections & illustrations flowing on one seamless scrollable page
 *     * Talking Book sentence-level MP3 audio read-aloud + live highlighting
 *       (automatically pauses SugboLingo BGM while narrating)
 *     * Contextual pop-up word definitions grounded in story context & Wolff (1972)
 *       via window.SugboSentenceGloss (preferWolff: true, NO dictionary redirect)
 *     * Full Creative Commons TASL & Public Domain citations and source links
 * - Lesson Final Reading Mapping:
 *     * Lessons 1..204 (1-1 to 21-4): pairs of books #1..#408 (2 books/lesson)
 *     * Lessons 205..500 (21-5 to 50-10): single books #409..#704 (1 book/lesson)
 * ============================================================================ */
(function () {
  "use strict";

  const ARCHIVE_URL = "/bloom-books.bin?v=8";
  const PROGRESS_STORAGE_KEY = "sugbolingo_books_progress_v1";
  const PREFS_STORAGE_KEY = "sugbolingo_books_prefs_v1";
  const PAGE_SIZE = 24;
  const PAIRED_BOOK_END_INDEX = 407; // 0-based index of #408 ("Sa Luyo sa Kaláyo")
  const PAIRED_LESSON_COUNT = 204;   // Lessons 1-1..21-4 get 2 books each (#1..#408)
  const MAX_BOOK_LESSON = 500;       // Lessons 1-1..50-10 (all 500 lessons covered)

  const LEVEL_META = {
    1: { label: "Level 1", desc: "First words & short phrases", badge: "bg-emerald-100 text-emerald-800 border-emerald-200" },
    2: { label: "Level 2", desc: "Simple sentences", badge: "bg-sky-100 text-sky-800 border-sky-200" },
    3: { label: "Level 3", desc: "Short paragraphs", badge: "bg-amber-100 text-amber-800 border-amber-200" },
    4: { label: "Level 4", desc: "Longer stories", badge: "bg-violet-100 text-violet-800 border-violet-200" },
  };

  function getLessonBookIndices(lessonNum) {
    const n = Number(lessonNum);
    if (!Number.isInteger(n) || n < 1 || n > MAX_BOOK_LESSON) return [];
    if (n <= PAIRED_LESSON_COUNT) {
      const first = (n - 1) * 2;
      return [first, first + 1];
    }
    return [PAIRED_BOOK_END_INDEX + 1 + (n - PAIRED_LESSON_COUNT - 1)];
  }

  let loadPromise = null;
  let catalogData = null; // { v, generatedAt, cdnBase, books }
  let bookMap = new Map();
  let topicCounts = [];
  let uiWired = false;

  // Shelf filter state
  let searchQuery = "";
  let levelFilter = "all"; // "all" | "1" | "2" | "3" | "4"
  let audioOnly = false;
  let topicFilter = "all";
  let statusFilter = "all"; // "all" | "reading" | "done"
  let visibleCount = PAGE_SIZE;
  let searchDebounce = null;

  // Reader state (single continuous scrollable page)
  let activeBook = null;
  let activeSectionIdx = 0; // 0 .. activeBook.pg.length - 1 (or activeBook.pg.length for credits)
  let currentScrollRatio = 0; // 0..1
  let showCreditsModal = false;
  let fontScale = 1; // 0 = compact, 1 = comfortable, 2 = large

  // Embedded Lesson Final Reading Task state
  let lessonBookState = null; // { containerEl, books, bookIndices, stepIdx, book, bookIndex, lessonNum, lessonCode, onStepChange, onFinish, clickHandler }

  // Continuous scroll tracking state
  let scrollRafId = null;
  let progressSaveTimer = null;
  let scrollListenersAttached = false;

  // Talking Book audio state (flattened across entire continuous book)
  let audioEl = null;
  let preloadAudioEl = null;
  let audioStepTimer = null;
  let isAudioPlayingFlag = false;
  let bookAudioSegments = []; // [{ globalSegIdx, pageIdx, segIdx, url }]
  let audioQueue = []; // [{ globalSegIdx, pageIdx, segIdx, url }]
  let audioQueuePos = -1;
  let activeReadingGlobalSegIdx = -1;
  let audioErrorMsg = "";
  let audioPlaybackToken = 0;

  // Persisted progress & preferences
  let progressMap = loadJsonStorage(PROGRESS_STORAGE_KEY, {});
  const savedPrefs = loadJsonStorage(PREFS_STORAGE_KEY, {});
  if (typeof savedPrefs.fontScale === "number" && savedPrefs.fontScale >= 0 && savedPrefs.fontScale <= 2) {
    fontScale = savedPrefs.fontScale;
  }

  function loadJsonStorage(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function saveProgress() {
    try {
      localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(progressMap));
    } catch (_) {}
  }

  function savePrefs() {
    try {
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify({ fontScale }));
    } catch (_) {}
  }

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function normalizeText(str) {
    return String(str || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function encodeAssetFile(filename) {
    return encodeURIComponent(String(filename || "")).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
  }

  function getThumbnailUrl(book) {
    if (!catalogData || !book || !book.hb) return "";
    return `${catalogData.cdnBase}${book.hb}thumbnails/thumbnail-256.png`;
  }

  function getCoverFallbackUrl(book) {
    if (!catalogData || !book || !book.hb || !book.cv) return "";
    return `${catalogData.cdnBase}${book.hb}bloomdigital%2f${encodeAssetFile(book.cv)}`;
  }

  function getPageImageUrl(book, file) {
    if (!catalogData || !book || !book.hb || !file) return "";
    return `${catalogData.cdnBase}${book.hb}bloomdigital%2f${encodeAssetFile(file)}`;
  }

  function getAudioUrl(book, audioId) {
    if (!catalogData || !book || !book.hb || !audioId) return "";
    return `${catalogData.cdnBase}${book.hb}bloomdigital%2faudio%2f${encodeAssetFile(audioId + ".mp3")}`;
  }

  function cleanTranslationText(val) {
    return String(val || "")
      .replace(/\s*\(\s*(?:illustration|ilustrasyon|guhit|larawan|img|image|alt|picture|photo|drawing|pic)\s*:[^)]*\)/gi, "")
      .replace(/\s*\[\s*(?:illustration|ilustrasyon|guhit|larawan|img|image|alt|refEN|refTL)\s*:[^\]]*\]/gi, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function refreshIcons(rootEl) {
    if (!window.lucide || typeof window.lucide.createIcons !== "function") return;
    try {
      const target = rootEl || document.getElementById("view-books");
      if (target && target.querySelector("[data-lucide]")) {
        window.lucide.createIcons({ root: target });
      }
    } catch (_) {}
  }

  async function decompressGzipResponse(res) {
    const buf = await res.arrayBuffer();
    const bytes = new Uint8Array(buf);
    if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b && typeof DecompressionStream !== "undefined") {
      const ds = new DecompressionStream("gzip");
      const decompressedStream = new Blob([bytes]).stream().pipeThrough(ds);
      const text = await new Response(decompressedStream).text();
      return JSON.parse(text);
    }
    const text = new TextDecoder("utf-8").decode(bytes);
    return JSON.parse(text);
  }

  async function ensureLoaded() {
    if (catalogData) return catalogData;
    if (loadPromise) return loadPromise;
    loadPromise = (async () => {
      const res = await fetch(ARCHIVE_URL, { cache: "default" });
      if (!res.ok) throw new Error(`Failed to load Cebuano books catalog (${res.status})`);
      const data = await decompressGzipResponse(res);
      if (!data || !Array.isArray(data.books)) {
        throw new Error("Invalid books catalog archive");
      }
      catalogData = data;
      bookMap = new Map();
      const tMap = new Map();
      for (const b of data.books) {
        bookMap.set(b.id, b);
        b._search = normalizeText([b.t, b.en, b.tl, (b.tp || []).join(" "), b.sm, b.ct && b.ct.cred].filter(Boolean).join(" "));
        for (const tp of b.tp || []) {
          tMap.set(tp, (tMap.get(tp) || 0) + 1);
        }
      }
      topicCounts = [...tMap.entries()].sort((a, b) => b[1] - a[1]);
      return catalogData;
    })().catch((err) => {
      loadPromise = null;
      throw err;
    });
    return loadPromise;
  }

  // ---------------------------------------------------------------------------
  // Audio Playback Engine (Continuous Talking Books — Automatic Line-to-Line Flow)
  // ---------------------------------------------------------------------------
  function ensureAudioEl() {
    if (!audioEl) {
      audioEl = new Audio();
      audioEl.preload = "auto";
      audioEl.playsInline = true;
    }
    return audioEl;
  }

  function prefetchNextAudio(url) {
    if (!url) return;
    try {
      if (!preloadAudioEl) {
        preloadAudioEl = new Audio();
        preloadAudioEl.preload = "auto";
      }
      if (preloadAudioEl.src !== url) {
        preloadAudioEl.src = url;
        preloadAudioEl.load();
      }
    } catch (_) {}
  }

  function getActiveAudioRoot() {
    if (lessonBookState && lessonBookState.containerEl) return lessonBookState.containerEl;
    return document.getElementById("booksReaderStage");
  }

  function getActiveAudioBook() {
    if (lessonBookState && lessonBookState.book) return lessonBookState.book;
    return activeBook;
  }

  function updateAudioUiHighlights() {
    const readerEl = getActiveAudioRoot();
    if (!readerEl) return;
    readerEl.querySelectorAll(".book-sent-row").forEach((row) => {
      const gIdx = Number(row.dataset.globalSeg);
      const isActive = isAudioPlayingFlag && gIdx === activeReadingGlobalSegIdx;
      row.classList.toggle("is-reading-active", isActive);
    });
    const playBtn = readerEl.querySelector("#bookAudioToggleBtn");
    if (playBtn) {
      playBtn.setAttribute("aria-pressed", isAudioPlayingFlag ? "true" : "false");
      const label = playBtn.querySelector("[data-audio-label]");
      const iconWrap = playBtn.querySelector("[data-audio-icon]");
      if (label) {
        label.textContent = isAudioPlayingFlag ? "Pause Audio" : "Listen to Book";
      }
      if (iconWrap) {
        iconWrap.innerHTML = isAudioPlayingFlag
          ? '<i data-lucide="pause" class="w-4 h-4 shrink-0"></i>'
          : '<i data-lucide="volume-2" class="w-4 h-4 shrink-0"></i>';
        refreshIcons(iconWrap);
      }
    }
    const statusEl = readerEl.querySelector("#bookAudioProgressNote");
    if (statusEl) {
      if (isAudioPlayingFlag && bookAudioSegments.length > 0 && activeReadingGlobalSegIdx >= 0) {
        const segNumber = bookAudioSegments.findIndex((s) => s.globalSegIdx === activeReadingGlobalSegIdx) + 1;
        statusEl.textContent = segNumber > 0 ? `Line ${segNumber} / ${bookAudioSegments.length}` : "";
        statusEl.classList.toggle("hidden", segNumber <= 0);
      } else {
        statusEl.textContent = "";
        statusEl.classList.add("hidden");
      }
    }
    const errEl = readerEl.querySelector("#bookAudioErrorNote");
    if (errEl) {
      errEl.textContent = audioErrorMsg || "";
      errEl.classList.toggle("hidden", !audioErrorMsg);
    }
  }

  function pauseSugboBgmForNarration() {
    if (window.SugboFX && typeof window.SugboFX.stopMusic === "function") {
      try {
        window.SugboFX.stopMusic();
      } catch (_) {}
    }
  }

  function clearAudioTimers() {
    if (audioStepTimer) {
      clearTimeout(audioStepTimer);
      audioStepTimer = null;
    }
  }

  function stopAudio(opts = {}) {
    audioPlaybackToken++;
    clearAudioTimers();
    isAudioPlayingFlag = false;
    activeReadingGlobalSegIdx = -1;
    audioQueue = [];
    audioQueuePos = -1;
    audioErrorMsg = "";
    if (audioEl) {
      try {
        audioEl.onended = null;
        audioEl.onerror = null;
        audioEl.ontimeupdate = null;
        audioEl.onstalled = null;
        audioEl.pause();
        audioEl.removeAttribute("src");
        audioEl.load();
      } catch (_) {}
    }
    if (!opts.silent) {
      updateAudioUiHighlights();
    }
  }

  function playAudioQueueStep(token, retryCount = 0) {
    if (token !== audioPlaybackToken) return;
    clearAudioTimers();
    if (audioQueuePos < 0 || audioQueuePos >= audioQueue.length) {
      isAudioPlayingFlag = false;
      activeReadingGlobalSegIdx = -1;
      updateAudioUiHighlights();
      return;
    }

    const item = audioQueue[audioQueuePos];
    activeReadingGlobalSegIdx = item.globalSegIdx;
    isAudioPlayingFlag = true;
    audioErrorMsg = "";
    pauseSugboBgmForNarration();
    updateAudioUiHighlights();

    // Prefetch the next line's MP3 while this line plays so transitions are seamless
    const nextItem = audioQueue[audioQueuePos + 1];
    if (nextItem && nextItem.url) {
      prefetchNextAudio(nextItem.url);
    }

    const rootEl = getActiveAudioRoot();
    const activeRow = rootEl ? rootEl.querySelector(`.book-sent-row[data-global-seg="${item.globalSegIdx}"]`) : null;
    if (activeRow && typeof activeRow.scrollIntoView === "function") {
      try {
        activeRow.scrollIntoView({ behavior: "smooth", block: "center" });
      } catch (_) {}
    }

    const el = ensureAudioEl();
    let stepAdvanced = false;

    const advanceToNext = (delayMs = 160) => {
      if (stepAdvanced || token !== audioPlaybackToken) return;
      stepAdvanced = true;
      el.onended = null;
      el.onerror = null;
      el.ontimeupdate = null;
      el.onstalled = null;
      audioQueuePos++;
      if (audioQueuePos >= audioQueue.length) {
        isAudioPlayingFlag = false;
        activeReadingGlobalSegIdx = -1;
        updateAudioUiHighlights();
        return;
      }
      // Short async handoff avoids Android Chrome's synchronous src-swap stall inside onended
      audioStepTimer = setTimeout(() => {
        audioStepTimer = null;
        playAudioQueueStep(token, 0);
      }, delayMs);
    };

    const handleFailure = (isNotAllowed) => {
      if (stepAdvanced || token !== audioPlaybackToken) return;
      if (isNotAllowed) {
        stepAdvanced = true;
        isAudioPlayingFlag = false;
        activeReadingGlobalSegIdx = -1;
        audioErrorMsg = "Tap Listen again to start audio playback.";
        updateAudioUiHighlights();
        return;
      }
      if (retryCount < 1) {
        stepAdvanced = true;
        audioStepTimer = setTimeout(() => {
          audioStepTimer = null;
          playAudioQueueStep(token, retryCount + 1);
        }, 260);
        return;
      }
      if (audioQueuePos + 1 < audioQueue.length) {
        advanceToNext(180);
      } else {
        stepAdvanced = true;
        isAudioPlayingFlag = false;
        activeReadingGlobalSegIdx = -1;
        audioErrorMsg = "Audio narration could not load (check internet connection).";
        updateAudioUiHighlights();
      }
    };

    el.onended = () => advanceToNext(160);
    el.onerror = () => handleFailure(false);
    el.ontimeupdate = () => {
      if (stepAdvanced || token !== audioPlaybackToken) return;
      if (el.ended || (isFinite(el.duration) && el.duration > 0.15 && el.currentTime >= el.duration - 0.04 && el.paused)) {
        advanceToNext(160);
      }
    };
    el.onstalled = () => {
      if (stepAdvanced || token !== audioPlaybackToken) return;
      if (el.ended) advanceToNext(160);
    };

    try {
      el.pause();
      el.src = item.url;
      el.currentTime = 0;
      el.load();
    } catch (_) {}

    const playPromise = el.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch((err) => {
        if (stepAdvanced || token !== audioPlaybackToken) return;
        const errName = err && err.name ? String(err.name) : "";
        handleFailure(errName === "NotAllowedError");
      });
    }
  }

  function playBookAudioFrom(startGlobalSegIdx = null) {
    const curBook = getActiveAudioBook();
    if (!curBook || !bookAudioSegments.length) return;
    let startIdx = 0;
    if (typeof startGlobalSegIdx === "number") {
      const found = bookAudioSegments.findIndex((s) => s.globalSegIdx === startGlobalSegIdx);
      if (found < 0) return;
      startIdx = found;
    } else if (!lessonBookState && currentScrollRatio >= 0.06 && activeSectionIdx > 0 && activeSectionIdx < curBook.pg.length) {
      const fromSection = bookAudioSegments.findIndex((s) => s.pageIdx >= activeSectionIdx);
      startIdx = fromSection >= 0 ? fromSection : 0;
    }

    const queue = bookAudioSegments.slice(startIdx);
    if (!queue.length) return;

    stopAudio({ silent: true });
    const token = ++audioPlaybackToken;
    audioQueue = queue;
    audioQueuePos = 0;
    playAudioQueueStep(token, 0);
  }

  function toggleBookAudio() {
    if (isAudioPlayingFlag) {
      stopAudio();
    } else {
      playBookAudioFrom(null);
    }
  }

  // ---------------------------------------------------------------------------
  // Catalog Shelf Rendering & Filtering
  // ---------------------------------------------------------------------------
  function getFilteredBooks() {
    if (!catalogData || !Array.isArray(catalogData.books)) return [];
    const q = normalizeText(searchQuery);
    const terms = q ? q.split(" ").filter(Boolean) : [];
    return catalogData.books.filter((b) => {
      if (levelFilter !== "all" && String(b.lv) !== levelFilter) return false;
      if (audioOnly && !b.au) return false;
      if (topicFilter !== "all" && !(b.tp || []).includes(topicFilter)) return false;
      if (statusFilter === "reading") {
        const p = progressMap[b.id];
        if (!p || p.done) return false;
      } else if (statusFilter === "done") {
        const p = progressMap[b.id];
        if (!p || !p.done) return false;
      }
      if (terms.length) {
        for (const t of terms) {
          if (!b._search.includes(t)) return false;
        }
      }
      return true;
    });
  }

  function populateTopicDropdown() {
    const sel = document.getElementById("booksTopicSelect");
    if (!sel || sel.dataset.populated === "1") return;
    sel.dataset.populated = "1";
    const opts = ['<option value="all">All Topics</option>'];
    for (const [topic, count] of topicCounts) {
      opts.push(`<option value="${escapeHtml(topic)}">${escapeHtml(topic)} (${count})</option>`);
    }
    sel.innerHTML = opts.join("");
  }

  function isPublicDomainBook(book) {
    return Boolean(book && book.ct && book.ct.lic === "public-domain");
  }

  function getSourceLinkLabel(srcUrl) {
    const s = String(srcUrl || "").toLowerCase();
    if (s.includes("wikisource.org")) return "Original on Wikisource";
    if (s.includes("gutenberg.org")) return "Original on Project Gutenberg";
    if (s.includes("ccel.org")) return "Original on CCEL";
    return "Original on Bloom Library";
  }

  function getShortEditorialMeta(book) {
    const id = String((book && book.id) || "");
    if (id.startsWith("pd_noli_")) return { author: "José Rizal · 1962", grad: "from-emerald-900 via-teal-800 to-slate-900", accent: "text-emerald-200" };
    if (id.startsWith("pd_fili_")) return { author: "José Rizal · 1963", grad: "from-indigo-950 via-slate-800 to-emerald-950", accent: "text-sky-200" };
    if (id.startsWith("pd_balak_")) return { author: "José Rizal · 1961", grad: "from-violet-950 via-indigo-900 to-slate-900", accent: "text-violet-200" };
    if (id.startsWith("pd_larawan_")) return { author: "Vicente Rama · 1921", grad: "from-amber-900 via-orange-900 to-stone-900", accent: "text-amber-200" };
    if (id.startsWith("pd_walay_")) return { author: "Juan Villagonzalo · 1912", grad: "from-teal-900 via-cyan-950 to-slate-900", accent: "text-teal-200" };
    if (id.startsWith("pd_pulahan_")) return { author: "Enarem · 1919", grad: "from-rose-950 via-red-900 to-stone-900", accent: "text-rose-200" };
    if (id.startsWith("pd_kasing_")) return { author: "Jose J. Sanchez · 1900", grad: "from-fuchsia-950 via-purple-900 to-slate-900", accent: "text-fuchsia-200" };
    if (id.startsWith("pd_awit_")) return { author: "Fernando Buyser · 1911", grad: "from-emerald-950 via-green-900 to-stone-900", accent: "text-lime-200" };
    if (id.startsWith("pd_rueda_")) return { author: "Fernando Buyser · 1922", grad: "from-cyan-950 via-sky-900 to-slate-900", accent: "text-cyan-200" };
    if (id.startsWith("pd_halayo_")) return { author: "Pantaleon Kardenas · 1919", grad: "from-rose-900 via-amber-950 to-slate-900", accent: "text-amber-200" };
    if (id.startsWith("pd_biblia_")) return { author: "Ang Biblia · 1917", grad: "from-slate-900 via-amber-950 to-stone-900", accent: "text-amber-200" };
    return { author: "Cebuano Classic", grad: "from-slate-800 via-slate-900 to-emerald-950", accent: "text-emerald-200" };
  }

  function renderShelfCard(book) {
    const prog = progressMap[book.id];
    const totalPages = (book.pg && book.pg.length) || 1;
    let pct = 0;
    if (prog) {
      if (prog.done) {
        pct = 100;
      } else if (typeof prog.pct === "number" && prog.pct > 0) {
        pct = Math.min(99, Math.round(prog.pct * 100));
      } else {
        pct = Math.min(99, Math.round((((prog.page || 0) + 1) / totalPages) * 100));
      }
    }
    const thumbUrl = getThumbnailUrl(book);
    const fallbackUrl = getCoverFallbackUrl(book);
    const lvlInfo = LEVEL_META[book.lv] || LEVEL_META[1];
    const hasEnTitle = Boolean(book.en && normalizeText(book.en) !== normalizeText(book.t));
    const hasTlTitle = Boolean(book.tl && normalizeText(book.tl) !== normalizeText(book.t) && normalizeText(book.tl) !== normalizeText(book.en || ""));
    const isPd = isPublicDomainBook(book);
    const ed = !thumbUrl ? getShortEditorialMeta(book) : null;

    const coverInnerHtml = thumbUrl
      ? `
          <img
            src="${escapeHtml(thumbUrl)}"
            data-fallback="${escapeHtml(fallbackUrl)}"
            alt="${escapeHtml(book.t)}"
            loading="lazy"
            decoding="async"
            referrerpolicy="no-referrer"
            onerror="if(this.dataset.fallback && this.src !== this.dataset.fallback){this.src=this.dataset.fallback;}else{this.style.display='none';this.nextElementSibling.classList.remove('hidden');}"
            class="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300" />
          <div class="hidden absolute inset-0 flex flex-col items-center justify-center p-3 text-center bg-gradient-to-br from-emerald-50 to-sky-50 dark:from-slate-800 dark:to-slate-900">
            <i data-lucide="book-text" class="w-8 h-8 text-emerald-500/70 mb-1.5"></i>
            <span class="text-[11px] font-bold word-sub line-clamp-3">${escapeHtml(book.t)}</span>
          </div>`
      : `
          <div class="absolute inset-0 flex flex-col items-center justify-between p-3.5 pt-9 pb-3 text-center bg-gradient-to-br ${ed.grad} text-white group-hover:scale-[1.02] transition-transform duration-300">
            <div class="w-9 h-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
              <i data-lucide="book-open-text" class="w-4.5 h-4.5 ${ed.accent}"></i>
            </div>
            <div class="space-y-1 my-auto px-1">
              <div class="text-[12px] sm:text-[13px] font-black leading-snug line-clamp-4 text-white drop-shadow-sm">${escapeHtml(book.t)}</div>
            </div>
            <div class="text-[9.5px] font-bold tracking-wide uppercase ${ed.accent} opacity-90 truncate max-w-full">${escapeHtml(ed.author)}</div>
          </div>`;

    return `
      <button type="button" data-open-book="${escapeHtml(book.id)}"
        class="book-shelf-card surface-card bg-white rounded-2xl border-2 border-slate-200 hover:border-emerald-400 text-left overflow-hidden flex flex-col transition group focus:outline-none focus:ring-2 focus:ring-emerald-400">
        <div class="book-cover-frame relative w-full aspect-[4/5] overflow-hidden flex items-center justify-center">
          ${coverInnerHtml}
          <span class="absolute top-2 left-2 px-2 py-0.5 rounded-full text-[10px] font-extrabold border shadow-sm ${lvlInfo.badge}">
            L${book.lv}
          </span>
          ${book.au
            ? `<span class="absolute top-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-600 text-white shadow-sm" title="Talking Book with Cebuano audio">
                 <i data-lucide="volume-2" class="w-3 h-3 shrink-0"></i>
                 <span>Audio</span>
               </span>`
            : isPd
              ? `<span class="absolute top-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-extrabold bg-white/90 text-slate-800 border border-white/60 shadow-sm" title="Public Domain Classic Cebuano Text">
                   <span>PD</span>
                 </span>`
              : ""}
          ${prog && prog.done
            ? `<span class="absolute bottom-2 right-2 inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-500 text-white shadow-sm">
                 <i data-lucide="check" class="w-3 h-3 shrink-0"></i>
                 <span>Read</span>
               </span>`
            : ""}
          ${pct > 0 && !(prog && prog.done)
            ? `<div class="absolute inset-x-0 bottom-0 h-1.5 bg-slate-900/25">
                 <div class="h-full bg-emerald-400" style="width:${pct}%"></div>
               </div>`
            : ""}
        </div>
        <div class="p-2.5 sm:p-3 flex-1 flex flex-col justify-between gap-1.5 min-w-0">
          <div class="min-w-0">
            <div class="word-headword text-[13px] sm:text-sm font-black leading-snug line-clamp-2 break-words">${escapeHtml(book.t)}</div>
            ${hasEnTitle ? `<div class="word-sub text-[11px] font-medium leading-tight line-clamp-1 mt-0.5">${escapeHtml(book.en)}</div>` : ""}
            ${hasTlTitle ? `<div class="word-sub text-[10.5px] opacity-80 leading-tight line-clamp-1 mt-0.5">${escapeHtml(book.tl)}</div>` : ""}
          </div>
          <div class="flex items-center justify-between gap-1.5 pt-1 text-[10px] font-bold word-sub">
            <span>${isPd && totalPages === 1 ? `${book.wc} words` : `${typeof book.wc === "number" ? `${book.wc}w · ` : ""}${totalPages} ${totalPages === 1 ? "pg" : "pgs"}`}</span>
            <span class="truncate opacity-80">${escapeHtml((book.ct && book.ct.licCode) || "CC")}</span>
          </div>
        </div>
      </button>
    `;
  }

  function syncShelfFilterButtons() {
    document.querySelectorAll("[data-book-level]").forEach((btn) => {
      const isActive = btn.dataset.bookLevel === levelFilter;
      btn.classList.toggle("is-active-filter", isActive);
      btn.setAttribute("aria-pressed", isActive ? "true" : "false");
    });
    const audioBtn = document.getElementById("booksAudioFilterBtn");
    if (audioBtn) {
      audioBtn.classList.toggle("is-active-filter", audioOnly);
      audioBtn.setAttribute("aria-pressed", audioOnly ? "true" : "false");
    }
    const progressKeys = Object.keys(progressMap);
    const hasReading = progressKeys.some((id) => progressMap[id] && !progressMap[id].done && bookMap.has(id));
    const hasDone = progressKeys.some((id) => progressMap[id] && progressMap[id].done && bookMap.has(id));
    const readingBtn = document.getElementById("booksReadingFilterBtn");
    const doneBtn = document.getElementById("booksDoneFilterBtn");
    if (readingBtn) {
      readingBtn.classList.toggle("hidden", !hasReading && statusFilter !== "reading");
      readingBtn.classList.toggle("is-active-filter", statusFilter === "reading");
      readingBtn.setAttribute("aria-pressed", statusFilter === "reading" ? "true" : "false");
    }
    if (doneBtn) {
      doneBtn.classList.toggle("hidden", !hasDone && statusFilter !== "done");
      doneBtn.classList.toggle("is-active-filter", statusFilter === "done");
      doneBtn.setAttribute("aria-pressed", statusFilter === "done" ? "true" : "false");
    }
  }

  function renderShelf() {
    const gridEl = document.getElementById("booksCatalogGrid");
    const statusEl = document.getElementById("booksCatalogStatus");
    const loadMoreWrap = document.getElementById("booksLoadMoreWrap");
    const loadMoreBtn = document.getElementById("booksLoadMoreBtn");
    const headerMeta = document.getElementById("booksHeaderMeta");
    if (!gridEl) return;

    populateTopicDropdown();
    syncShelfFilterButtons();

    const totalBooks = catalogData ? catalogData.books.length : 0;
    const totalPd = catalogData ? catalogData.books.filter((b) => isPublicDomainBook(b)).length : 0;
    const totalBloom = totalBooks - totalPd;
    const totalAudio = catalogData ? catalogData.books.filter((b) => b.au).length : 0;
    if (headerMeta && totalBooks) {
      headerMeta.textContent = totalPd > 0
        ? `${totalBooks} Cebuano books (${totalBloom} Bloom CC · ${totalPd} Public Domain) · ${totalAudio} Talking Books`
        : `${totalBooks} Creative Commons Cebuano books · ${totalAudio} Talking Books with audio`;
    }

    const filtered = getFilteredBooks();
    if (statusEl) {
      const showing = Math.min(visibleCount, filtered.length);
      statusEl.textContent =
        filtered.length === totalBooks
          ? `Showing ${showing} of ${totalBooks} Cebuano books`
          : `Showing ${showing} of ${filtered.length} matching books`;
    }

    if (!filtered.length) {
      gridEl.innerHTML = `
        <div class="col-span-full surface-card bg-white rounded-2xl border-2 border-slate-200 p-6 text-center space-y-2">
          <div class="word-headword text-base font-black">No matching books found</div>
          <p class="word-sub text-xs sm:text-sm">Try clearing your search or switching reading level filters.</p>
          <button type="button" id="booksResetFiltersBtn" class="mt-1 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold transition">
            Reset Filters
          </button>
        </div>
      `;
      if (loadMoreWrap) loadMoreWrap.classList.add("hidden");
      refreshIcons(gridEl);
      return;
    }

    const slice = filtered.slice(0, visibleCount);
    gridEl.innerHTML = slice.map(renderShelfCard).join("");

    const remaining = filtered.length - slice.length;
    if (loadMoreWrap && loadMoreBtn) {
      loadMoreWrap.classList.toggle("hidden", remaining <= 0);
      if (remaining > 0) {
        loadMoreBtn.textContent = `Show more books (${remaining} remaining)`;
      }
    }
    refreshIcons(gridEl);
  }

  // ---------------------------------------------------------------------------
  // Native Interactive Single-Page Reader + Vertical Slider
  // ---------------------------------------------------------------------------
  const NON_NAME_AFTER_SI = new Set([
    "mama", "papa", "nanay", "tatay", "lolo", "lola", "manang", "manong", "manoy", "nang", "nong", "noy",
    "dodong", "inday", "ate", "kuya", "tiyo", "tiya", "iya", "iyo", "ina", "ama", "inahan", "amahan",
    "ginoo", "ginoong", "ginang", "diyos", "dios", "bata", "tigulang", "maestro", "maestra", "doktor",
    "doktora", "pari", "sir", "mam", "maam", "mrs", "mr", "ms", "dr", "ninong", "ninang", "amigo", "migo",
    "manok", "baboy", "ilaga", "koneho", "kaba-kaba", "labod", "kaka", "iro", "iring", "baki", "langgam",
    "isda", "bao", "kabaw", "kalabaw", "baka", "kanding", "unggoy", "halas", "tuko", "tiki", "hulmigas",
    "olmigas", "alibangbang", "buyog", "lamok", "langaw", "pato", "itik", "kabayo", "karnero", "leon",
    "tigre", "elepante", "oso", "lobo", "uwak", "agila", "banog", "salampati", "ok-ok", "negro",
  ]);

  function getBookCharacterNames(book) {
    if (!book) return [];
    if (Array.isArray(book._chars)) return book._chars;
    const names = new Set();
    const scan = (txt) => {
      const toks = String(txt || "").match(/[\p{L}\p{M}]+(?:[-'’][\p{L}\p{M}]+)*/gu) || [];
      for (let i = 1; i < toks.length; i++) {
        const prev = toks[i - 1].normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
        if (prev === "si" || prev === "ni" || prev === "kang" || prev === "sina") {
          const curClean = toks[i].normalize("NFD").replace(/[\u0300-\u036f]/g, "");
          const low = curClean.toLowerCase();
          if ((/^[A-Z]/.test(curClean) || low === "maya") && !NON_NAME_AFTER_SI.has(low) && low.length >= 2) {
            names.add(low);
          }
        }
      }
    };
    scan(book.t);
    for (const p of book.pg || []) {
      for (const s of p.s || []) scan(s.t);
    }
    book._chars = [...names];
    return book._chars;
  }

  function extractPageImageContext(imgs) {
    if (!Array.isArray(imgs) || !imgs.length) return "";
    const out = [];
    for (const img of imgs) {
      if (img && img.a) out.push(String(img.a).trim());
      if (img && img.f) {
        const clean = String(img.f)
          .replace(/\.[a-z0-9]+$/i, "")
          .replace(/^(?:aor|sil|bloom|img|image|pic|page|cover|thumb)[-_]?/i, "")
          .replace(/[_\-\d]+/g, " ")
          .trim();
        if (clean.length >= 3) out.push(clean);
      }
    }
    return out.join(" ").trim();
  }

  function buildBookContextString(book) {
    if (!book) return "";
    const coverCtx = book.cv
      ? String(book.cv)
          .replace(/\.[a-z0-9]+$/i, "")
          .replace(/^(?:aor|sil|bloom|img|image|pic|page|cover|thumb)[-_]?/i, "")
          .replace(/[_\-\d]+/g, " ")
          .trim()
      : "";
    return [book.t, book.en, (book.tp || []).join(", "), book.sm, coverCtx.length >= 3 ? coverCtx : ""]
      .filter(Boolean)
      .join(" · ");
  }

  const BOOK_CEB_STOP = new Set([
    "ang", "sa", "ug", "nga", "ni", "si", "kay", "na", "pa", "man", "ba", "ra", "lang", "pod", "pud", "sab", "usab",
    "mga", "og", "ko", "ka", "siya", "sila", "kami", "kita", "kamo", "ako", "ikaw", "niya", "nila", "nako", "nimo",
    "namo", "nato", "ninyo", "akoa", "imong", "akong", "iyang", "ilang", "among", "atong", "inyong", "kini", "kana",
    "kadto", "diri", "dinhi", "didto", "diha", "unsa", "kinsa", "asa", "kanus", "ngano", "giunsa", "kung", "kon",
    "pero", "apan", "busa", "unya", "dayon", "dili", "wala", "walay", "may", "naa", "aduna", "duna", "mao", "niini",
    "niana", "niadto", "karon", "gani", "bisan", "aron", "samtang", "human", "sauna", "kaayo", "gyud", "jud", "bitaw",
    "no", "oy", "uy", "ha", "ugma", "kagahapon", "kanunay", "usahay", "ingon", "miingon", "niingon", "nag", "mag",
  ]);

  function buildBookCebContext(book) {
    if (!book) return "";
    if (typeof book._bookCebCtx === "string") return book._bookCebCtx;
    const freq = new Map();
    const addText = (txt, weight) => {
      const toks = String(txt || "").match(/[\p{L}\p{M}]+(?:[-'’][\p{L}\p{M}]+)*/gu) || [];
      for (const tok of toks) {
        const plain = tok.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
        if (plain.length < 3 || BOOK_CEB_STOP.has(plain)) continue;
        freq.set(tok.toLowerCase(), (freq.get(tok.toLowerCase()) || 0) + weight);
      }
    };
    addText(book.t, 4);
    for (const p of book.pg || []) {
      for (const s of p.s || []) addText(s.t, 1);
    }
    const topWords = [...freq.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 40)
      .map(([w]) => w);
    book._bookCebCtx = [book.t || "", topWords.join(" ")].filter(Boolean).join(" · ");
    return book._bookCebCtx;
  }

  function renderCitationsBody(book) {
    const ct = book.ct || {};
    const isPd = isPublicDomainBook(book);
    const credLines = String(ct.cred || "")
      .split(/\n+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const imgCreds = Array.isArray(ct.imgCred) ? ct.imgCred.filter(Boolean) : [];
    const hasEnTitle = Boolean(book.en && normalizeText(book.en) !== normalizeText(book.t));
    const hasTlTitle = Boolean(book.tl && normalizeText(book.tl) !== normalizeText(book.t));

    return `
      <div class="space-y-3 text-left text-xs sm:text-[13px] leading-relaxed">
        <div class="space-y-0.5">
          <div class="text-[10px] font-extrabold uppercase tracking-wider word-sub">Title</div>
          <div class="word-headword font-black text-sm sm:text-base">${escapeHtml(book.t)}</div>
          ${hasEnTitle ? `<div class="word-sub font-medium"><span class="text-[10px] font-extrabold uppercase tracking-wider text-sky-600 dark:text-sky-400 mr-1.5">EN</span>${escapeHtml(book.en)}</div>` : ""}
          ${hasTlTitle ? `<div class="word-sub font-medium"><span class="text-[10px] font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400 mr-1.5">TL</span>${escapeHtml(book.tl)}</div>` : ""}
        </div>

        ${ct.copy ? `
          <div class="space-y-0.5">
            <div class="text-[10px] font-extrabold uppercase tracking-wider word-sub">${isPd ? "Public Domain Status" : "Copyright"}</div>
            <div class="word-body font-semibold">${escapeHtml(ct.copy)}</div>
          </div>` : ""}

        ${credLines.length ? `
          <div class="space-y-1">
            <div class="text-[10px] font-extrabold uppercase tracking-wider word-sub">${isPd ? "Author &amp; Edition Credits" : "Authors, Illustrators &amp; Translators"}</div>
            <div class="word-body space-y-1">${credLines.map((l) => `<p>${escapeHtml(l)}</p>`).join("")}</div>
          </div>` : ""}

        ${(ct.pub || ct.fund) ? `
          <div class="space-y-0.5">
            <div class="text-[10px] font-extrabold uppercase tracking-wider word-sub">${isPd ? "Edition &amp; Archive" : "Publisher &amp; Support"}</div>
            <div class="word-body">${escapeHtml([ct.pub, ct.fund].filter(Boolean).join(" · "))}</div>
          </div>` : ""}

        ${imgCreds.length ? `
          <div class="space-y-0.5">
            <div class="text-[10px] font-extrabold uppercase tracking-wider word-sub">Illustration Attribution</div>
            <div class="word-body space-y-0.5">${imgCreds.map((c) => `<div>${escapeHtml(c)}</div>`).join("")}</div>
          </div>` : ""}

        ${ct.notes ? `
          <div class="space-y-0.5">
            <div class="text-[10px] font-extrabold uppercase tracking-wider word-sub">License Notes</div>
            <div class="word-sub">${escapeHtml(ct.notes)}</div>
          </div>` : ""}

        <div class="pt-2 border-t border-slate-200/80 dark-divider flex flex-wrap items-center gap-2">
          <a href="${escapeHtml(ct.licUrl || "https://creativecommons.org/licenses/")}" target="_blank" rel="noopener noreferrer"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 font-extrabold text-[11px] hover:bg-emerald-100 transition">
            <i data-lucide="scale" class="w-3.5 h-3.5 shrink-0"></i>
            <span>${escapeHtml(ct.licCode || (isPd ? "Public Domain" : "Creative Commons"))}</span>
            <i data-lucide="external-link" class="w-3 h-3 shrink-0"></i>
          </a>
          ${ct.src ? `
            <a href="${escapeHtml(ct.src)}" target="_blank" rel="noopener noreferrer"
              class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-50 text-sky-800 border border-sky-200 font-extrabold text-[11px] hover:bg-sky-100 transition">
              <i data-lucide="globe" class="w-3.5 h-3.5 shrink-0"></i>
              <span>${escapeHtml(getSourceLinkLabel(ct.src))}</span>
              <i data-lucide="external-link" class="w-3 h-3 shrink-0"></i>
            </a>` : ""}
        </div>

        ${ct.nd ? `
          <div class="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-900 font-medium">
            <strong>NoDerivatives License (${escapeHtml(ct.licCode)}):</strong> Presented verbatim from SIL Bloom Library without altering the original text, illustrations, or audio.
          </div>` : ""}

        <p class="text-[11px] word-sub">
          ${isPd
            ? "Public domain Cebuano literary text formatted for non-commercial, personal reading practice. Word pop-ups are powered locally by John U. Wolff&rsquo;s <em>A Dictionary of Cebuano Visayan</em> (1972, Public Domain)."
            : "Displayed for non-commercial, personal Cebuano reading practice via SIL Bloom Library. Word pop-ups are powered locally by John U. Wolff&rsquo;s <em>A Dictionary of Cebuano Visayan</em> (1972, Public Domain). Inclusion does not imply endorsement by the book&rsquo;s authors, illustrators, or SIL International."}
        </p>
      </div>
    `;
  }

  function getScrollBounds() {
    const docEl = document.documentElement;
    const maxScroll = Math.max(0, (docEl.scrollHeight || document.body.scrollHeight || 0) - window.innerHeight);
    return { scrollY: window.scrollY || window.pageYOffset || 0, maxScroll };
  }

  function detectVisibleSectionIdx() {
    if (!activeBook) return 0;
    const sections = document.querySelectorAll("#bookPageCanvas [data-book-sec]");
    if (!sections.length) return 0;
    const probeY = Math.min(window.innerHeight * 0.34, 240);
    let current = 0;
    for (const sec of sections) {
      const rect = sec.getBoundingClientRect();
      if (rect.top <= probeY) {
        const val = sec.dataset.bookSec;
        current = val === "credits" ? activeBook.pg.length : Number(val);
      } else {
        break;
      }
    }
    return Number.isFinite(current) ? current : 0;
  }

  function applyProgressVisuals(ratio, secIdx) {
    if (!activeBook) return;
    const clamped = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
    currentScrollRatio = clamped;
    const totalStoryPages = Math.max(1, activeBook.pg.length);
    const isUnpaginatedLong = totalStoryPages === 1 && (isPublicDomainBook(activeBook) || (activeBook.wc || 0) > 80);
    const pctInt = Math.round(clamped * 100);
    const isAtCredits = secIdx >= totalStoryPages;
    const displaySec = Math.min(totalStoryPages, Math.max(1, secIdx + 1));

    const topBarFill = document.getElementById("bookTopProgressFill");
    const topBarLabel = document.getElementById("bookTopProgressLabel");

    if (topBarFill) {
      topBarFill.style.width = `${Math.max(pctInt, totalStoryPages === 1 && !isUnpaginatedLong ? 100 : 4)}%`;
    }
    if (topBarLabel) {
      if (isUnpaginatedLong) {
        topBarLabel.textContent = isAtCredits ? "End · 100%" : `${pctInt}%`;
      } else {
        topBarLabel.textContent = isAtCredits
          ? `End · ${totalStoryPages}/${totalStoryPages}`
          : `${displaySec} / ${totalStoryPages} · ${pctInt}%`;
      }
    }
  }

  function scheduleSaveScrollProgress(secIdx, ratio) {
    if (!activeBook) return;
    clearTimeout(progressSaveTimer);
    progressSaveTimer = setTimeout(() => {
      if (!activeBook) return;
      recordBookProgress(activeBook, secIdx, ratio);
    }, 300);
  }

  function syncScrollFromWindow(opts = {}) {
    if (!activeBook) return;
    const { scrollY, maxScroll } = getScrollBounds();
    const ratio = maxScroll > 0 ? Math.max(0, Math.min(1, scrollY / maxScroll)) : 1;
    activeSectionIdx = detectVisibleSectionIdx();
    applyProgressVisuals(ratio, activeSectionIdx);
    if (opts.fromScroll) {
      scheduleSaveScrollProgress(activeSectionIdx, ratio);
    }
  }

  function scrollBookToRatio(ratio, smooth = false) {
    if (!activeBook) return;
    const clamped = Math.max(0, Math.min(1, ratio));
    const { maxScroll } = getScrollBounds();
    const targetTop = Math.round(clamped * maxScroll);
    window.scrollTo({ top: targetTop, behavior: smooth ? "smooth" : "auto" });
    activeSectionIdx = detectVisibleSectionIdx();
    applyProgressVisuals(clamped, activeSectionIdx);
    scheduleSaveScrollProgress(activeSectionIdx, clamped);
  }

  function onWindowScrollForBook() {
    if (!activeBook) return;
    if (scrollRafId) return;
    scrollRafId = requestAnimationFrame(() => {
      scrollRafId = null;
      syncScrollFromWindow({ fromScroll: true });
    });
  }

  function onWindowResizeForBook() {
    if (!activeBook) return;
    syncScrollFromWindow({ fromScroll: false });
  }

  function attachBookScrollListeners() {
    if (scrollListenersAttached) return;
    scrollListenersAttached = true;
    window.addEventListener("scroll", onWindowScrollForBook, { passive: true });
    window.addEventListener("resize", onWindowResizeForBook, { passive: true });
  }

  function detachBookScrollListeners() {
    if (!scrollListenersAttached) return;
    scrollListenersAttached = false;
    window.removeEventListener("scroll", onWindowScrollForBook);
    window.removeEventListener("resize", onWindowResizeForBook);
    if (scrollRafId) {
      cancelAnimationFrame(scrollRafId);
      scrollRafId = null;
    }
    clearTimeout(progressSaveTimer);
  }

  function renderReader(opts = {}) {
    const stageEl = document.getElementById("booksReaderStage");
    if (!stageEl || !activeBook) return;

    if (window.SugboSentenceGloss && typeof window.SugboSentenceGloss.closePopover === "function") {
      window.SugboSentenceGloss.closePopover();
    }

    const totalStoryPages = activeBook.pg.length;
    const hasEnTitle = Boolean(activeBook.en && normalizeText(activeBook.en) !== normalizeText(activeBook.t));
    const hasTlTitle = Boolean(activeBook.tl && normalizeText(activeBook.tl) !== normalizeText(activeBook.t) && normalizeText(activeBook.tl) !== normalizeText(activeBook.en || ""));
    const bookCtx = buildBookContextString(activeBook);
    const bookCeb = buildBookCebContext(activeBook);
    const bookChars = getBookCharacterNames(activeBook);
    const glossFn = window.SugboSentenceGloss && typeof window.SugboSentenceGloss.renderClickableSentence === "function"
      ? window.SugboSentenceGloss.renderClickableSentence
      : null;

    const fontClasses = [
      "text-base sm:text-lg leading-relaxed",
      "text-lg sm:text-[21px] leading-[1.75]",
      "text-xl sm:text-2xl leading-[1.8]",
    ][fontScale] || "text-lg sm:text-[21px] leading-[1.75]";

    // Flatten Talking Book audio segments across the entire continuous book
    bookAudioSegments = [];
    let globalSegCounter = 0;

    const sectionsHtml = activeBook.pg
      .map((page, pIdx) => {
        const segs = Array.isArray(page.s) ? page.s : [];
        const imgs = Array.isArray(page.i) ? page.i : [];
        const pageCeb = segs.map((x) => x.t).join(" ");
        const pageEn = cleanTranslationText(page.en);
        const pageTl = cleanTranslationText(page.tl);
        const pageImgCtx = extractPageImageContext(imgs);
        const imgLoadMode = pIdx < 2 ? "eager" : "lazy";

        const imagesHtml = imgs.length
          ? `
            <div class="book-illus-wrap ${imgs.length > 1 ? "grid grid-cols-1 sm:grid-cols-2 gap-3" : "flex justify-center"}">
              ${imgs
                .map((img) => {
                  const url = getPageImageUrl(activeBook, img.f);
                  const altText = img.a || activeBook.t;
                  return `
                    <figure class="book-illus-fig rounded-2xl overflow-hidden flex items-center justify-center w-full">
                      <img
                        src="${escapeHtml(url)}"
                        alt="${escapeHtml(altText)}"
                        loading="${imgLoadMode}"
                        decoding="async"
                        referrerpolicy="no-referrer"
                        onload="window.SugboBooks && window.SugboBooks._onMediaLayout && window.SugboBooks._onMediaLayout()"
                        onerror="this.closest('figure').classList.add('is-img-failed')"
                        class="max-h-[44vh] sm:max-h-[48vh] w-auto max-w-full object-contain rounded-xl mx-auto" />
                    </figure>`;
                })
                .join("")}
            </div>`
          : "";

        const isUnpaginatedPd = isPublicDomainBook(activeBook) && totalStoryPages === 1;
        const textHtml = segs.length
          ? `
            <div class="${isUnpaginatedPd ? "space-y-4" : "space-y-2.5"}">
              ${segs
                .map((seg, sIdx) => {
                  const gIdx = globalSegCounter++;
                  if (seg && seg.a) {
                    bookAudioSegments.push({
                      globalSegIdx: gIdx,
                      pageIdx: pIdx,
                      segIdx: sIdx,
                      url: getAudioUrl(activeBook, seg.a),
                    });
                  }
                  const segPageCeb =
                    segs.length > 4
                      ? segs
                          .slice(Math.max(0, sIdx - 1), Math.min(segs.length, sIdx + 2))
                          .map((x) => x.t)
                          .join(" ")
                      : pageCeb;
                  const renderedText = glossFn
                    ? glossFn(seg.t, {
                        preferWolff: true,
                        diacritized: true,
                        en: pageEn,
                        tl: pageTl,
                        bookCtx,
                        bookCeb,
                        pageCeb: segPageCeb,
                        imgCtx: pageImgCtx,
                        chars: bookChars,
                      })
                    : escapeHtml(seg.t);
                  const isActive = isAudioPlayingFlag && gIdx === activeReadingGlobalSegIdx;
                  const isSubheading =
                    isUnpaginatedPd &&
                    /^(?:Kapitulo\s+[IVXLCDM]+:|Kasipóngan$|Genesis\s+—|Exodo\s+—|Ruth\s+—|Jonas\s+—|Malaquias\s+—)/i.test(
                      String(seg.t || "").trim()
                    );
                  return `
                    <div class="book-sent-row flex items-start gap-2 rounded-2xl px-2.5 ${isSubheading ? "pt-4 pb-1" : "py-1.5"} transition ${isActive ? "is-reading-active" : ""}" data-global-seg="${gIdx}" data-page-idx="${pIdx}" data-seg-idx="${sIdx}">
                      ${seg.a
                        ? `<button type="button" data-play-global-seg="${gIdx}" aria-label="Play audio from this line"
                             class="book-seg-audio-btn mt-1 p-1.5 rounded-xl word-sub hover:text-emerald-600 shrink-0 min-w-[32px] min-h-[32px] flex items-center justify-center transition">
                             <i data-lucide="volume-2" class="w-4 h-4"></i>
                           </button>`
                        : ""}
                      <p class="${isSubheading ? "text-emerald-700 dark:text-emerald-300 font-black tracking-tight" : "word-headword font-semibold"} flex-1 min-w-0 break-words ${seg.t && seg.t.includes("\n") ? "whitespace-pre-line " : ""}${fontClasses}">${renderedText}</p>
                    </div>`;
                })
                .join("")}
            </div>`
          : "";

        const transHtml = (pageEn || pageTl)
          ? `
            <div class="book-trans-box rounded-2xl border px-3.5 py-2.5 space-y-1.5 text-xs sm:text-[13.5px] leading-relaxed">
              ${pageEn
                ? `<div class="book-trans-row flex items-baseline gap-2">
                     <span class="book-trans-label text-[10px] font-extrabold uppercase tracking-wider text-sky-600 dark:text-sky-400 shrink-0 w-12">English</span>
                     <span class="word-sub flex-1 min-w-0">${escapeHtml(pageEn)}</span>
                   </div>`
                : ""}
              ${pageTl
                ? `<div class="book-trans-row flex items-baseline gap-2 ${pageEn ? "pt-1.5 border-t border-slate-200/70 dark:border-slate-700/60" : ""}">
                     <span class="book-trans-label text-[10px] font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400 shrink-0 w-12">Tagalog</span>
                     <span class="word-sub flex-1 min-w-0">${escapeHtml(pageTl)}</span>
                   </div>`
                : ""}
            </div>`
          : "";

        return `
          <section class="book-story-section py-5 sm:py-7 first:pt-1 space-y-4" data-book-sec="${pIdx}">
            ${totalStoryPages > 1
              ? `<div class="flex items-center justify-between text-[11px] font-mono-num font-bold word-sub opacity-70">
                   <span>${String(pIdx + 1).padStart(2, "0")} / ${String(totalStoryPages).padStart(2, "0")}</span>
                 </div>`
              : ""}
            ${imagesHtml}
            ${(textHtml || transHtml)
              ? `<div class="space-y-2.5 pt-0.5">${textHtml}${transHtml}</div>`
              : ""}
          </section>
        `;
      })
      .join("");

    const bookHasAudio = bookAudioSegments.length > 0;
    const audioBarHtml = bookHasAudio
      ? `
        <div class="book-audio-bar flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3 py-2">
          <div class="flex items-center gap-2.5">
            <button type="button" id="bookAudioToggleBtn" aria-pressed="${isAudioPlayingFlag ? "true" : "false"}"
              class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold min-h-[38px] transition shadow-sm">
              <span data-audio-icon class="inline-flex items-center">${isAudioPlayingFlag ? '<i data-lucide="pause" class="w-4 h-4 shrink-0"></i>' : '<i data-lucide="volume-2" class="w-4 h-4 shrink-0"></i>'}</span>
              <span data-audio-label>${isAudioPlayingFlag ? "Pause Audio" : "Listen to Book"}</span>
            </button>
            <span id="bookAudioProgressNote" class="hidden font-mono-num text-[11px] font-bold text-emerald-700 dark:text-emerald-300"></span>
          </div>
          <span id="bookAudioErrorNote" class="hidden text-[11px] font-semibold text-rose-600"></span>
        </div>`
      : "";

    const tapHintHtml = `
      <div class="flex items-center gap-1.5 text-[11px] word-sub opacity-85 pb-1">
        <i data-lucide="sparkles" class="w-3.5 h-3.5 text-emerald-500 shrink-0"></i>
        <span>Tap any Cebuano word for its contextual definition.</span>
      </div>`;

    const ct = activeBook.ct || {};
    const isPdActive = isPublicDomainBook(activeBook);

    stageEl.innerHTML = `
      <div class="book-reader-layout space-y-3.5">
        <!-- Reader Top Toolbar -->
        <div class="surface-card bg-white rounded-2xl border-2 border-slate-200 px-3 py-2.5 sm:px-4 sm:py-3 space-y-2.5">
          <div class="flex items-center justify-between gap-2">
            <button type="button" id="bookBackToShelfBtn"
              class="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200/90 dark-divider hover:border-emerald-400 text-xs font-extrabold word-headword min-h-[38px] shrink-0 transition">
              <i data-lucide="arrow-left" class="w-4 h-4 shrink-0"></i>
              <span>Library</span>
            </button>

            <div class="min-w-0 flex-1 text-center px-1">
              <h2 class="word-headword text-sm sm:text-base font-black leading-tight truncate">${escapeHtml(activeBook.t)}</h2>
              ${(hasEnTitle || hasTlTitle)
                ? `<div class="word-sub text-[11px] font-medium truncate">${escapeHtml([hasEnTitle ? activeBook.en : "", hasTlTitle ? activeBook.tl : ""].filter(Boolean).join(" · "))}</div>`
                : ""}
            </div>

            <div class="flex items-center gap-1 shrink-0">
              <button type="button" id="bookFontScaleBtn" title="Change text size" aria-label="Change text size"
                class="book-chip-btn px-2.5 py-1.5 rounded-xl text-xs font-extrabold min-h-[38px] min-w-[38px] inline-flex items-center justify-center transition">
                ${fontScale === 0 ? "A-" : fontScale === 2 ? "A+" : "Aa"}
              </button>
              <button type="button" id="bookCreditsBtn" title="Book credits and license" aria-label="Book credits and license"
                class="book-chip-btn px-2.5 py-1.5 rounded-xl text-xs font-extrabold min-h-[38px] min-w-[38px] inline-flex items-center justify-center transition">
                <i data-lucide="info" class="w-4 h-4"></i>
              </button>
            </div>
          </div>

          <div class="flex items-center gap-2.5">
            <div class="flex-1 h-2 rounded-full bg-slate-200/80 dark:bg-slate-700/80 overflow-hidden">
              <div id="bookTopProgressFill" class="h-full rounded-full bg-emerald-500 transition-[width] duration-150" style="width:${Math.max(4, Math.round(currentScrollRatio * 100))}%"></div>
            </div>
            <span id="bookTopProgressLabel" class="font-mono-num text-[11px] font-extrabold word-sub whitespace-nowrap">${isPdActive && totalStoryPages === 1 ? "0%" : `1 / ${totalStoryPages} · 0%`}</span>
          </div>
        </div>

        <!-- Single Continuous Book Flow -->
        <article id="bookPageCanvas" class="book-page-card surface-card bg-white rounded-3xl border-2 border-slate-200 p-4 sm:p-7 space-y-4 shadow-sm fade-in">
          ${audioBarHtml}
          ${tapHintHtml}
          <div class="divide-y divide-transparent">
            ${sectionsHtml}
          </div>

          <!-- Integrated Finished Reading & Credits Section at Bottom -->
          <section class="book-story-section pt-6 sm:pt-8 space-y-5" data-book-sec="credits">
            <div class="flex items-center gap-3">
              <div class="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <i data-lucide="book-check" class="w-5 h-5"></i>
              </div>
              <div class="min-w-0">
                <div class="text-[11px] font-extrabold uppercase tracking-wider text-emerald-600">End of Story</div>
                <h3 class="word-headword text-base sm:text-lg font-black leading-tight break-words">Credits &amp; License</h3>
              </div>
            </div>
            ${renderCitationsBody(activeBook)}
            <div class="pt-1 flex flex-wrap gap-2.5">
              <button type="button" id="bookReadAgainBtn"
                class="surface-card px-4 py-2.5 rounded-2xl border-2 border-slate-200 hover:border-emerald-400 text-xs sm:text-sm font-extrabold word-headword min-h-[44px] inline-flex items-center gap-1.5 transition">
                <i data-lucide="arrow-up" class="w-4 h-4"></i>
                <span>Back to Top</span>
              </button>
              <button type="button" id="bookDoneBackBtn"
                class="duo-btn flex-1 sm:flex-none px-6 py-2.5 rounded-2xl bg-[#58cc02] hover:bg-[#4ec000] text-white font-extrabold text-xs sm:text-sm uppercase tracking-wide border-b-4 border-[#46a302] min-h-[44px] inline-flex items-center justify-center gap-1.5">
                <i data-lucide="library" class="w-4 h-4"></i>
                <span>Back to Books</span>
              </button>
            </div>
          </section>
        </article>

        <!-- Compact Always-Present Attribution Strip -->
        <div class="flex flex-wrap items-center justify-between gap-2 px-2 pb-2 text-[11px] word-sub">
          <span class="truncate">${escapeHtml(ct.copy || (isPdActive ? "Public Domain" : "SIL Bloom Library"))} &middot; <a href="${escapeHtml(ct.licUrl || "https://creativecommons.org/licenses/")}" target="_blank" rel="noopener noreferrer" class="attribution-link">${escapeHtml(ct.licCode || (isPdActive ? "Public Domain" : "Creative Commons"))}</a></span>
          <button type="button" data-open-credits-modal="1" class="font-bold text-emerald-600 dark:text-emerald-400 hover:underline shrink-0">Full Credits &amp; Source</button>
        </div>
      </div>

      <!-- Full Credits Modal Drawer -->
      ${showCreditsModal ? `
        <div id="bookCreditsModalOverlay" class="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div class="surface-card bg-white rounded-3xl border-2 border-slate-200 max-w-lg w-full p-5 sm:p-6 space-y-4 shadow-2xl max-h-[88vh] overflow-y-auto fade-in">
            <div class="flex items-start justify-between gap-3">
              <h3 class="word-headword text-lg font-black leading-tight">Book Credits &amp; License</h3>
              <button type="button" id="closeBookCreditsModalBtn" aria-label="Close credits"
                class="p-1.5 rounded-xl word-sub hover:text-slate-700 min-w-[36px] min-h-[36px] flex items-center justify-center">
                <i data-lucide="x" class="w-4 h-4"></i>
              </button>
            </div>
            ${renderCitationsBody(activeBook)}
          </div>
        </div>` : ""}
    `;

    refreshIcons(stageEl);
    attachBookScrollListeners();

    if (typeof opts.restoreRatio === "number" && opts.restoreRatio > 0) {
      requestAnimationFrame(() => {
        scrollBookToRatio(opts.restoreRatio, false);
      });
    } else if (typeof opts.scrollToSection === "number" && opts.scrollToSection > 0) {
      requestAnimationFrame(() => {
        const targetSec = document.querySelector(`#bookPageCanvas [data-book-sec="${opts.scrollToSection}"]`);
        if (targetSec && typeof targetSec.scrollIntoView === "function") {
          targetSec.scrollIntoView({ behavior: "auto", block: "start" });
        }
        syncScrollFromWindow({ fromScroll: false });
      });
    } else {
      requestAnimationFrame(() => {
        syncScrollFromWindow({ fromScroll: false });
      });
    }
  }

  function recordBookProgress(book, secIdx, scrollRatio = 0) {
    if (!book) return;
    const total = book.pg.length;
    const prev = progressMap[book.id] || {};
    const ratio = Math.max(0, Math.min(1, Number.isFinite(scrollRatio) ? scrollRatio : 0));
    const isShortSinglePage = total === 1 && !isPublicDomainBook(book) && (book.wc || 0) <= 80;
    const reachedEnd = secIdx >= total || ratio >= 0.88 || (isShortSinglePage && secIdx === 0);
    progressMap[book.id] = {
      page: Math.min(Math.max(0, secIdx), Math.max(0, total - 1)),
      pct: reachedEnd ? 1 : ratio,
      total,
      done: Boolean(prev.done || reachedEnd),
      ts: Date.now(),
    };
    saveProgress();
  }

  function openBook(bookId, startPage = null) {
    const book = bookMap.get(bookId);
    if (!book) return;
    stopAudio({ silent: true });

    // Preload Wolff dictionary so contextual pop-ups are instantaneous
    if (window.SugboWolffDict && typeof window.SugboWolffDict.ensureLoaded === "function") {
      window.SugboWolffDict.ensureLoaded().catch(() => {});
    }

    activeBook = book;
    showCreditsModal = false;
    currentScrollRatio = 0;

    const saved = progressMap[book.id];
    let resumeRatio = 0;
    let resumeSection = 0;
    if (typeof startPage === "number" && startPage >= 0 && startPage < book.pg.length) {
      resumeSection = startPage;
      activeSectionIdx = startPage;
    } else if (saved && !saved.done) {
      if (typeof saved.pct === "number" && saved.pct > 0.03 && saved.pct < 0.96) {
        resumeRatio = saved.pct;
      } else if (typeof saved.page === "number" && saved.page > 0 && saved.page < book.pg.length) {
        resumeSection = saved.page;
      }
      activeSectionIdx = resumeSection;
    } else {
      activeSectionIdx = 0;
    }
    recordBookProgress(book, activeSectionIdx, resumeRatio);

    const shelfWrap = document.getElementById("booksShelfWrap");
    const readerWrap = document.getElementById("booksReaderWrap");
    if (shelfWrap) shelfWrap.classList.add("hidden");
    if (readerWrap) readerWrap.classList.remove("hidden");

    if (typeof window.syncSugboBottomNav === "function") {
      window.syncSugboBottomNav();
    }

    window.scrollTo(0, 0);
    renderReader({
      restoreRatio: resumeRatio > 0 ? resumeRatio : undefined,
      scrollToSection: resumeRatio === 0 && resumeSection > 0 ? resumeSection : undefined,
    });
  }

  function closeReader(opts = {}) {
    stopAudio({ silent: true });
    detachBookScrollListeners();
    if (window.SugboSentenceGloss && typeof window.SugboSentenceGloss.closePopover === "function") {
      window.SugboSentenceGloss.closePopover();
    }
    activeBook = null;
    bookAudioSegments = [];
    showCreditsModal = false;

    const shelfWrap = document.getElementById("booksShelfWrap");
    const readerWrap = document.getElementById("booksReaderWrap");
    if (readerWrap) readerWrap.classList.add("hidden");
    if (shelfWrap) shelfWrap.classList.remove("hidden");

    if (!opts.skipSync) {
      if (typeof window.syncSugboBottomNav === "function") {
        window.syncSugboBottomNav();
      }
      if (typeof window.syncSugboAudio === "function") {
        window.syncSugboAudio();
      }
      if (catalogData) {
        renderShelf();
      }
      window.scrollTo(0, 0);
    }
  }

  // ---------------------------------------------------------------------------
  // Event Delegation & Lifecycle Wiring
  // ---------------------------------------------------------------------------
  function wireUiOnce() {
    if (uiWired) return;
    uiWired = true;

    const viewEl = document.getElementById("view-books");
    if (!viewEl) return;

    const searchInput = document.getElementById("booksSearchInput");
    const clearSearchBtn = document.getElementById("booksClearSearchBtn");
    const topicSelect = document.getElementById("booksTopicSelect");

    if (searchInput) {
      searchInput.addEventListener("input", () => {
        searchQuery = searchInput.value || "";
        if (clearSearchBtn) clearSearchBtn.classList.toggle("hidden", !searchQuery.trim());
        visibleCount = PAGE_SIZE;
        clearTimeout(searchDebounce);
        searchDebounce = setTimeout(renderShelf, 120);
      });
    }
    if (clearSearchBtn) {
      clearSearchBtn.addEventListener("click", () => {
        searchQuery = "";
        if (searchInput) {
          searchInput.value = "";
          searchInput.focus();
        }
        clearSearchBtn.classList.add("hidden");
        visibleCount = PAGE_SIZE;
        renderShelf();
      });
    }
    if (topicSelect) {
      topicSelect.addEventListener("change", () => {
        topicFilter = topicSelect.value || "all";
        visibleCount = PAGE_SIZE;
        renderShelf();
      });
    }

    viewEl.addEventListener("click", (e) => {
      // Shelf level filter
      const lvlBtn = e.target.closest("[data-book-level]");
      if (lvlBtn) {
        levelFilter = lvlBtn.dataset.bookLevel || "all";
        visibleCount = PAGE_SIZE;
        renderShelf();
        return;
      }
      if (e.target.closest("#booksAudioFilterBtn")) {
        audioOnly = !audioOnly;
        visibleCount = PAGE_SIZE;
        renderShelf();
        return;
      }
      if (e.target.closest("#booksReadingFilterBtn")) {
        statusFilter = statusFilter === "reading" ? "all" : "reading";
        visibleCount = PAGE_SIZE;
        renderShelf();
        return;
      }
      if (e.target.closest("#booksDoneFilterBtn")) {
        statusFilter = statusFilter === "done" ? "all" : "done";
        visibleCount = PAGE_SIZE;
        renderShelf();
        return;
      }
      if (e.target.closest("#booksLoadMoreBtn")) {
        visibleCount += PAGE_SIZE;
        renderShelf();
        return;
      }
      if (e.target.closest("#booksResetFiltersBtn")) {
        searchQuery = "";
        levelFilter = "all";
        audioOnly = false;
        topicFilter = "all";
        statusFilter = "all";
        visibleCount = PAGE_SIZE;
        if (searchInput) searchInput.value = "";
        if (clearSearchBtn) clearSearchBtn.classList.add("hidden");
        if (topicSelect) topicSelect.value = "all";
        renderShelf();
        return;
      }

      // Open book card
      const openBtn = e.target.closest("[data-open-book]");
      if (openBtn) {
        if (window.SugboFX && typeof window.SugboFX.click === "function") window.SugboFX.click();
        openBook(openBtn.dataset.openBook);
        return;
      }

      // Reader controls
      if (e.target.closest("#bookBackToShelfBtn") || e.target.closest("#bookDoneBackBtn")) {
        if (window.SugboFX && typeof window.SugboFX.click === "function") window.SugboFX.click();
        closeReader();
        return;
      }
      if (e.target.closest("#bookReadAgainBtn")) {
        if (window.SugboFX && typeof window.SugboFX.click === "function") window.SugboFX.click();
        scrollBookToRatio(0, true);
        return;
      }
      if (e.target.closest("#bookFontScaleBtn")) {
        const keepRatio = currentScrollRatio;
        fontScale = (fontScale + 1) % 3;
        savePrefs();
        renderReader({ restoreRatio: keepRatio });
        return;
      }
      if (e.target.closest("#bookCreditsBtn") || e.target.closest("[data-open-credits-modal]")) {
        const keepRatio = currentScrollRatio;
        showCreditsModal = true;
        renderReader({ restoreRatio: keepRatio });
        return;
      }
      if (e.target.closest("#closeBookCreditsModalBtn") || e.target.id === "bookCreditsModalOverlay") {
        const keepRatio = currentScrollRatio;
        showCreditsModal = false;
        renderReader({ restoreRatio: keepRatio });
        return;
      }
      if (e.target.closest("#bookAudioToggleBtn")) {
        toggleBookAudio();
        return;
      }
      const playSegBtn = e.target.closest("[data-play-global-seg]");
      if (playSegBtn) {
        e.stopPropagation();
        const gIdx = Number(playSegBtn.dataset.playGlobalSeg);
        if (isAudioPlayingFlag && activeReadingGlobalSegIdx === gIdx) {
          stopAudio();
        } else {
          playBookAudioFrom(gIdx);
        }
        return;
      }
    });

    // Escape closes the credits modal when reading a book
    document.addEventListener("keydown", (e) => {
      if (!activeBook) return;
      const booksView = document.getElementById("view-books");
      if (!booksView || booksView.classList.contains("hidden")) return;
      if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;

      if (e.key === "Escape" && showCreditsModal) {
        const keepRatio = currentScrollRatio;
        showCreditsModal = false;
        renderReader({ restoreRatio: keepRatio });
      }
    });
  }

  async function renderView() {
    wireUiOnce();
    // Preload Wolff dictionary in the background so word pop-ups in books are ready immediately
    if (window.SugboWolffDict && typeof window.SugboWolffDict.ensureLoaded === "function") {
      window.SugboWolffDict.ensureLoaded().catch(() => {});
    }

    const statusEl = document.getElementById("booksCatalogStatus");
    const gridEl = document.getElementById("booksCatalogGrid");

    if (!catalogData) {
      if (statusEl) statusEl.textContent = "Loading Cebuano books library…";
      if (gridEl && !gridEl.children.length) {
        gridEl.innerHTML = Array.from({ length: 8 })
          .map(
            () => `<div class="surface-card bg-white rounded-2xl border-2 border-slate-200 overflow-hidden animate-pulse">
                     <div class="w-full aspect-[4/5] bg-slate-200/70 dark:bg-slate-800/70"></div>
                     <div class="p-3 space-y-2">
                       <div class="h-3.5 bg-slate-200/80 dark:bg-slate-700/80 rounded w-4/5"></div>
                       <div class="h-2.5 bg-slate-200/60 dark:bg-slate-700/60 rounded w-1/2"></div>
                     </div>
                   </div>`
          )
          .join("");
      }
      try {
        await ensureLoaded();
      } catch (err) {
        if (statusEl) statusEl.textContent = "Could not load books catalog.";
        if (gridEl) {
          gridEl.innerHTML = `<div class="col-span-full surface-card bg-white rounded-2xl border-2 border-rose-200 p-5 text-center text-sm text-rose-600 font-semibold">${escapeHtml(err && err.message ? err.message : "Failed to load catalog")}</div>`;
        }
        return;
      }
    }

    if (activeBook) {
      renderReader({ restoreRatio: currentScrollRatio });
    } else {
      renderShelf();
    }
  }

  // ---------------------------------------------------------------------------
  // Embedded Final Reading Task for Lessons 1 to 500
  //   - Lessons 1..204 (1-1 to 21-4): pairs of books #1..#408 (2 books/lesson)
  //   - Lessons 205..500 (21-5 to 50-10): single books #409..#704 (1 book/lesson)
  // ---------------------------------------------------------------------------
  let lessonMountSeq = 0;

  function renderEmbeddedLessonBook() {
    if (!lessonBookState || !lessonBookState.containerEl || !lessonBookState.book) return;
    const { containerEl, book, books, stepIdx, lessonNum, lessonCode } = lessonBookState;
    const totalBooksInLesson = Array.isArray(books) && books.length ? books.length : 1;
    const curStep = Math.max(0, Math.min(totalBooksInLesson - 1, Number(stepIdx || 0)));
    const hasNextBook = curStep + 1 < totalBooksInLesson;
    const nextBook = hasNextBook ? books[curStep + 1] : null;
    const isPd = isPublicDomainBook(book);

    if (window.SugboSentenceGloss && typeof window.SugboSentenceGloss.closePopover === "function") {
      window.SugboSentenceGloss.closePopover();
    }

    const totalStoryPages = (book.pg && book.pg.length) || 1;
    const lvlInfo = LEVEL_META[book.lv] || LEVEL_META[1];
    const wordCountNum = typeof book.wc === "number"
      ? book.wc
      : (book.pg || []).reduce((sum, p) => sum + (p.s || []).reduce((s2, seg) => s2 + (String((seg && seg.t) || "").match(/\S+/g) || []).length, 0), 0);
    const hasEnTitle = Boolean(book.en && normalizeText(book.en) !== normalizeText(book.t));
    const hasTlTitle = Boolean(book.tl && normalizeText(book.tl) !== normalizeText(book.t) && normalizeText(book.tl) !== normalizeText(book.en || ""));
    const bookCtx = buildBookContextString(book);
    const bookCeb = buildBookCebContext(book);
    const bookChars = getBookCharacterNames(book);
    const glossFn = window.SugboSentenceGloss && typeof window.SugboSentenceGloss.renderClickableSentence === "function"
      ? window.SugboSentenceGloss.renderClickableSentence
      : null;

    const fontClasses = [
      "text-base sm:text-lg leading-relaxed",
      "text-lg sm:text-[21px] leading-[1.75]",
      "text-xl sm:text-2xl leading-[1.8]",
    ][fontScale] || "text-lg sm:text-[21px] leading-[1.75]";

    bookAudioSegments = [];
    let globalSegCounter = 0;

    const sectionsHtml = (book.pg || [])
      .map((page, pIdx) => {
        const segs = Array.isArray(page.s) ? page.s : [];
        const imgs = Array.isArray(page.i) ? page.i : [];
        const pageCeb = segs.map((x) => x.t).join(" ");
        const pageEn = cleanTranslationText(page.en);
        const pageTl = cleanTranslationText(page.tl);
        const pageImgCtx = extractPageImageContext(imgs);
        const imgLoadMode = pIdx < 2 ? "eager" : "lazy";

        const imagesHtml = imgs.length
          ? `
            <div class="book-illus-wrap ${imgs.length > 1 ? "grid grid-cols-1 sm:grid-cols-2 gap-3" : "flex justify-center"}">
              ${imgs
                .map((img) => {
                  const url = getPageImageUrl(book, img.f);
                  const altText = img.a || book.t;
                  return `
                    <figure class="book-illus-fig rounded-2xl overflow-hidden flex items-center justify-center w-full">
                      <img
                        src="${escapeHtml(url)}"
                        alt="${escapeHtml(altText)}"
                        loading="${imgLoadMode}"
                        decoding="async"
                        referrerpolicy="no-referrer"
                        onerror="this.closest('figure').classList.add('is-img-failed')"
                        class="max-h-[44vh] sm:max-h-[48vh] w-auto max-w-full object-contain rounded-xl mx-auto" />
                    </figure>`;
                })
                .join("")}
            </div>`
          : "";

        const isUnpaginatedPd = isPd && totalStoryPages === 1;
        const textHtml = segs.length
          ? `
            <div class="${isUnpaginatedPd ? "space-y-4" : "space-y-2.5"}">
              ${segs
                .map((seg, sIdx) => {
                  const gIdx = globalSegCounter++;
                  if (seg && seg.a) {
                    bookAudioSegments.push({
                      globalSegIdx: gIdx,
                      pageIdx: pIdx,
                      segIdx: sIdx,
                      url: getAudioUrl(book, seg.a),
                    });
                  }
                  const segPageCeb =
                    segs.length > 4
                      ? segs
                          .slice(Math.max(0, sIdx - 1), Math.min(segs.length, sIdx + 2))
                          .map((x) => x.t)
                          .join(" ")
                      : pageCeb;
                  const renderedText = glossFn
                    ? glossFn(seg.t, {
                        preferWolff: true,
                        diacritized: true,
                        en: pageEn,
                        tl: pageTl,
                        bookCtx,
                        bookCeb,
                        pageCeb: segPageCeb,
                        imgCtx: pageImgCtx,
                        chars: bookChars,
                      })
                    : escapeHtml(seg.t);
                  const isActive = isAudioPlayingFlag && gIdx === activeReadingGlobalSegIdx;
                  const isSubheading =
                    isUnpaginatedPd &&
                    /^(?:Kapitulo\s+[IVXLCDM]+:|Kasipóngan$|Genesis\s+—|Exodo\s+—|Ruth\s+—|Jonas\s+—|Malaquias\s+—)/i.test(
                      String(seg.t || "").trim()
                    );
                  return `
                    <div class="book-sent-row flex items-start gap-2 rounded-2xl px-2.5 ${isSubheading ? "pt-4 pb-1" : "py-1.5"} transition ${isActive ? "is-reading-active" : ""}" data-global-seg="${gIdx}" data-page-idx="${pIdx}" data-seg-idx="${sIdx}">
                      ${seg.a
                        ? `<button type="button" data-play-global-seg="${gIdx}" aria-label="Play audio from this line"
                             class="book-seg-audio-btn mt-1 p-1.5 rounded-xl word-sub hover:text-emerald-600 shrink-0 min-w-[32px] min-h-[32px] flex items-center justify-center transition">
                             <i data-lucide="volume-2" class="w-4 h-4"></i>
                           </button>`
                        : ""}
                      <p class="${isSubheading ? "text-emerald-700 dark:text-emerald-300 font-black tracking-tight" : "word-headword font-semibold"} flex-1 min-w-0 break-words ${seg.t && seg.t.includes("\n") ? "whitespace-pre-line " : ""}${fontClasses}">${renderedText}</p>
                    </div>`;
                })
                .join("")}
            </div>`
          : "";

        const transHtml = (pageEn || pageTl)
          ? `
            <div class="book-trans-box rounded-2xl border px-3.5 py-2.5 space-y-1.5 text-xs sm:text-[13.5px] leading-relaxed">
              ${pageEn
                ? `<div class="book-trans-row flex items-baseline gap-2">
                     <span class="book-trans-label text-[10px] font-extrabold uppercase tracking-wider text-sky-600 dark:text-sky-400 shrink-0 w-12">English</span>
                     <span class="word-sub flex-1 min-w-0">${escapeHtml(pageEn)}</span>
                   </div>`
                : ""}
              ${pageTl
                ? `<div class="book-trans-row flex items-baseline gap-2 ${pageEn ? "pt-1.5 border-t border-slate-200/70 dark:border-slate-700/60" : ""}">
                     <span class="book-trans-label text-[10px] font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400 shrink-0 w-12">Tagalog</span>
                     <span class="word-sub flex-1 min-w-0">${escapeHtml(pageTl)}</span>
                   </div>`
                : ""}
            </div>`
          : "";

        return `
          <section class="book-story-section py-5 sm:py-7 first:pt-1 space-y-4" data-book-sec="${pIdx}">
            ${totalStoryPages > 1
              ? `<div class="flex items-center justify-between text-[11px] font-mono-num font-bold word-sub opacity-70">
                   <span>${String(pIdx + 1).padStart(2, "0")} / ${String(totalStoryPages).padStart(2, "0")}</span>
                 </div>`
              : ""}
            ${imagesHtml}
            ${(textHtml || transHtml)
              ? `<div class="space-y-2.5 pt-0.5">${textHtml}${transHtml}</div>`
              : ""}
          </section>
        `;
      })
      .join("");

    const bookHasAudio = bookAudioSegments.length > 0;
    const audioBarHtml = bookHasAudio
      ? `
        <div class="book-audio-bar flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3 py-2">
          <div class="flex items-center gap-2.5">
            <button type="button" id="bookAudioToggleBtn" aria-pressed="${isAudioPlayingFlag ? "true" : "false"}"
              class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold min-h-[38px] transition shadow-sm">
              <span data-audio-icon class="inline-flex items-center">${isAudioPlayingFlag ? '<i data-lucide="pause" class="w-4 h-4 shrink-0"></i>' : '<i data-lucide="volume-2" class="w-4 h-4 shrink-0"></i>'}</span>
              <span data-audio-label>${isAudioPlayingFlag ? "Pause Audio" : "Listen to Book"}</span>
            </button>
            <span id="bookAudioProgressNote" class="hidden font-mono-num text-[11px] font-bold text-emerald-700 dark:text-emerald-300"></span>
          </div>
          <span id="bookAudioErrorNote" class="hidden text-[11px] font-semibold text-rose-600"></span>
        </div>`
      : "";

    const pairStepperHtml = totalBooksInLesson > 1
      ? `
        <div class="grid grid-cols-2 gap-2 pt-1.5" role="list" aria-label="Lesson reading pair progress">
          ${books
            .map((bItem, i) => {
              const isDone = i < curStep;
              const isCurrent = i === curStep;
              return `
                <div role="listitem" class="rounded-xl border px-2.5 py-1.5 flex items-center gap-2 min-w-0 ${
                  isCurrent
                    ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 text-emerald-900 dark:text-emerald-100"
                    : isDone
                      ? "bg-slate-50 dark:bg-slate-800/60 border-emerald-200 dark:border-emerald-800/60 word-sub"
                      : "bg-slate-50/70 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700/60 word-sub opacity-80"
                }">
                  <span class="w-5 h-5 rounded-full text-[10px] font-black flex items-center justify-center shrink-0 ${
                    isDone
                      ? "bg-emerald-500 text-white"
                      : isCurrent
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                  }">${isDone ? "✓" : i + 1}</span>
                  <span class="text-[11px] font-bold truncate">${escapeHtml(bItem.t)}</span>
                </div>`;
            })
            .join("")}
        </div>`
      : "";

    const footerActionHtml = hasNextBook
      ? `
        <div class="pt-3 border-t border-slate-200/80 dark-divider space-y-2">
          <button type="button" id="lessonBookNextBtn"
            class="duo-btn w-full px-6 py-4 rounded-2xl bg-[#1cb0f6] hover:bg-[#149de0] text-white font-extrabold text-sm sm:text-base uppercase tracking-wide border-b-4 border-[#1899d6] min-h-[52px] inline-flex items-center justify-center gap-2 shadow-sm">
            <span>Next Story (${curStep + 2} of ${totalBooksInLesson})</span>
            <i data-lucide="arrow-right" class="w-5 h-5 shrink-0"></i>
          </button>
          ${nextBook
            ? `<div class="text-center text-[11px] font-semibold word-sub truncate">Up next: <span class="word-headword font-bold">${escapeHtml(nextBook.t)}</span></div>`
            : ""}
        </div>`
      : `
        <div class="pt-3 border-t border-slate-200/80 dark-divider">
          <button type="button" id="lessonBookFinishBtn"
            class="duo-btn w-full px-6 py-4 rounded-2xl bg-[#58cc02] hover:bg-[#4ec000] text-white font-extrabold text-sm sm:text-base uppercase tracking-wide border-b-4 border-[#46a302] min-h-[52px] inline-flex items-center justify-center gap-2 shadow-sm">
            <i data-lucide="check-circle-2" class="w-5 h-5 shrink-0"></i>
            <span>Finish Lesson</span>
          </button>
        </div>`;

    containerEl.innerHTML = `
      <div class="book-reader-layout space-y-3.5 fade-in">
        <!-- Lesson Final Reading Task Header -->
        <div class="surface-card bg-white rounded-2xl border-2 border-emerald-300 px-4 py-3 sm:px-5 sm:py-3.5 space-y-1.5 shadow-sm">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2 min-w-0">
              <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-200 shrink-0">
                <i data-lucide="book-open" class="w-3 h-3 shrink-0"></i>
                <span>${totalBooksInLesson > 1 ? `Story ${curStep + 1} of ${totalBooksInLesson}` : "Final Reading Task"}</span>
              </span>
              <span class="text-[11px] font-bold word-sub truncate">Lesson ${escapeHtml(lessonCode || String(lessonNum || ""))}</span>
            </div>
            <button type="button" id="lessonBookFontScaleBtn" title="Change text size" aria-label="Change text size"
              class="book-chip-btn px-2.5 py-1.5 rounded-xl text-xs font-extrabold min-h-[36px] min-w-[36px] inline-flex items-center justify-center shrink-0 transition">
              ${fontScale === 0 ? "A-" : fontScale === 2 ? "A+" : "Aa"}
            </button>
          </div>
          <div class="min-w-0">
            <h2 class="word-headword text-base sm:text-lg font-black leading-snug break-words">${escapeHtml(book.t)}</h2>
            ${(hasEnTitle || hasTlTitle)
              ? `<div class="word-sub text-xs font-medium leading-snug mt-0.5">${escapeHtml([hasEnTitle ? book.en : "", hasTlTitle ? book.tl : ""].filter(Boolean).join(" · "))}</div>`
              : ""}
          </div>
          <div class="flex flex-wrap items-center gap-2 pt-0.5 text-[11px] font-bold word-sub">
            <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${lvlInfo.badge}">${lvlInfo.label}</span>
            <span>${wordCountNum} ${wordCountNum === 1 ? "word" : "words"}</span>
            ${!(isPd && totalStoryPages === 1) ? `<span>&middot;</span><span>${totalStoryPages} ${totalStoryPages === 1 ? "page" : "pages"}</span>` : ""}
            ${bookHasAudio ? `<span>&middot;</span><span class="text-emerald-600 dark:text-emerald-400">Talking Book</span>` : ""}
            ${isPd ? `<span>&middot;</span><span class="text-amber-700 dark:text-amber-400">Public Domain</span>` : ""}
          </div>
          ${pairStepperHtml}
        </div>

        <!-- Continuous Story Card -->
        <article class="book-page-card surface-card bg-white rounded-3xl border-2 border-slate-200 p-4 sm:p-7 space-y-4 shadow-sm">
          ${audioBarHtml}
          <div class="flex items-center gap-1.5 text-[11px] word-sub opacity-85 pb-1">
            <i data-lucide="sparkles" class="w-3.5 h-3.5 text-emerald-500 shrink-0"></i>
            <span>Read the story to the end. Tap any Cebuano word for its contextual definition.</span>
          </div>
          <div class="divide-y divide-transparent">
            ${sectionsHtml}
          </div>

          <!-- Credits & Next Story / Finish Lesson Button -->
          <section class="book-story-section pt-6 sm:pt-8 space-y-5" data-book-sec="credits">
            <div class="flex items-center gap-3">
              <div class="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <i data-lucide="book-check" class="w-5 h-5"></i>
              </div>
              <div class="min-w-0">
                <div class="text-[11px] font-extrabold uppercase tracking-wider text-emerald-600">${hasNextBook ? `End of Story ${curStep + 1} of ${totalBooksInLesson}` : "End of Story"}</div>
                <h3 class="word-headword text-base sm:text-lg font-black leading-tight break-words">Credits &amp; License</h3>
              </div>
            </div>
            ${renderCitationsBody(book)}
            ${footerActionHtml}
          </section>
        </article>
      </div>
    `;

    refreshIcons(containerEl);
    if (isAudioPlayingFlag) {
      updateAudioUiHighlights();
    }
  }

  function unmountLessonBook() {
    lessonMountSeq++;
    stopAudio({ silent: true });
    if (window.SugboSentenceGloss && typeof window.SugboSentenceGloss.closePopover === "function") {
      window.SugboSentenceGloss.closePopover();
    }
    if (lessonBookState) {
      if (lessonBookState.containerEl && lessonBookState.clickHandler) {
        lessonBookState.containerEl.removeEventListener("click", lessonBookState.clickHandler);
      }
      if (lessonBookState.containerEl) {
        lessonBookState.containerEl.innerHTML = "";
      }
      lessonBookState = null;
    }
    if (!activeBook) {
      bookAudioSegments = [];
    }
  }

  async function mountLessonBook({
    containerEl,
    bookIndex,
    bookIndices,
    initialStep = 0,
    lessonNum,
    lessonCode,
    onStepChange,
    onFinish,
  }) {
    if (!containerEl) return false;
    unmountLessonBook();
    const mySeq = ++lessonMountSeq;

    // Preload Wolff dictionary so contextual word pop-ups work immediately
    if (window.SugboWolffDict && typeof window.SugboWolffDict.ensureLoaded === "function") {
      window.SugboWolffDict.ensureLoaded().catch(() => {});
    }

    containerEl.innerHTML = `
      <div class="surface-card bg-white rounded-3xl border-2 border-slate-200 p-6 sm:p-8 text-center space-y-3 animate-pulse">
        <div class="w-12 h-12 mx-auto rounded-2xl bg-emerald-100 dark:bg-emerald-900/40"></div>
        <div class="h-4 bg-slate-200/80 dark:bg-slate-700/80 rounded w-1/2 mx-auto"></div>
        <div class="h-3 bg-slate-200/60 dark:bg-slate-700/60 rounded w-2/3 mx-auto"></div>
      </div>`;

    try {
      await ensureLoaded();
    } catch (err) {
      if (mySeq !== lessonMountSeq) return false;
      containerEl.innerHTML = `
        <div class="surface-card bg-white rounded-3xl border-2 border-rose-200 p-6 text-center space-y-3">
          <div class="word-headword text-base font-black">Could not load story book</div>
          <p class="word-sub text-xs sm:text-sm">${escapeHtml(err && err.message ? err.message : "Please check your connection.")}</p>
          <button type="button" id="lessonBookFallbackFinishBtn"
            class="duo-btn px-6 py-3 rounded-2xl bg-[#58cc02] hover:bg-[#4ec000] text-white font-extrabold text-sm uppercase border-b-4 border-[#46a302]">
            Finish Lesson
          </button>
        </div>`;
      const fbBtn = containerEl.querySelector("#lessonBookFallbackFinishBtn");
      if (fbBtn && typeof onFinish === "function") {
        fbBtn.addEventListener("click", () => {
          unmountLessonBook();
          onFinish(null);
        });
      }
      return false;
    }

    if (mySeq !== lessonMountSeq) return false;
    const allBooks = (catalogData && catalogData.books) || [];
    let rawIndices = [];
    if (Array.isArray(bookIndices) && bookIndices.length) {
      rawIndices = bookIndices;
    } else if (typeof bookIndex === "number" && Number.isFinite(bookIndex)) {
      rawIndices = [bookIndex];
    } else if (lessonNum) {
      rawIndices = getLessonBookIndices(lessonNum);
    }

    const resolvedIndices = [];
    const resolvedBooks = [];
    for (const rawIdx of rawIndices) {
      const idx = Math.floor(Number(rawIdx));
      if (Number.isInteger(idx) && idx >= 0 && idx < allBooks.length && allBooks[idx]) {
        resolvedIndices.push(idx);
        resolvedBooks.push(allBooks[idx]);
      }
    }

    if (!resolvedBooks.length) {
      if (typeof onFinish === "function") onFinish(null);
      return false;
    }

    const startStep = Math.max(0, Math.min(resolvedBooks.length - 1, Math.floor(Number(initialStep || 0))));

    const clickHandler = (e) => {
      if (!lessonBookState) return;
      if (e.target.closest("#lessonBookFontScaleBtn")) {
        const keepY = window.scrollY || 0;
        fontScale = (fontScale + 1) % 3;
        savePrefs();
        renderEmbeddedLessonBook();
        requestAnimationFrame(() => window.scrollTo(0, keepY));
        return;
      }
      if (e.target.closest("#bookAudioToggleBtn")) {
        toggleBookAudio();
        return;
      }
      const playSegBtn = e.target.closest("[data-play-global-seg]");
      if (playSegBtn) {
        e.stopPropagation();
        const gIdx = Number(playSegBtn.dataset.playGlobalSeg);
        if (isAudioPlayingFlag && activeReadingGlobalSegIdx === gIdx) {
          stopAudio();
        } else {
          playBookAudioFrom(gIdx);
        }
        return;
      }
      if (e.target.closest("#lessonBookNextBtn")) {
        if (window.SugboFX && typeof window.SugboFX.click === "function") window.SugboFX.click();
        stopAudio({ silent: true });
        const curBook = lessonBookState.book;
        if (curBook) {
          recordBookProgress(curBook, (curBook.pg && curBook.pg.length) || 1, 1);
        }
        const nextStep = lessonBookState.stepIdx + 1;
        if (nextStep < lessonBookState.books.length) {
          lessonBookState.stepIdx = nextStep;
          lessonBookState.book = lessonBookState.books[nextStep];
          lessonBookState.bookIndex = lessonBookState.bookIndices[nextStep];
          if (typeof lessonBookState.onStepChange === "function") {
            lessonBookState.onStepChange(nextStep, lessonBookState.books.length, lessonBookState.book);
          }
          renderEmbeddedLessonBook();
          window.scrollTo(0, 0);
        }
        return;
      }
      if (e.target.closest("#lessonBookFinishBtn")) {
        if (window.SugboFX && typeof window.SugboFX.click === "function") window.SugboFX.click();
        const finishedBook = lessonBookState.book;
        const finishedBooks = lessonBookState.books.slice();
        const finishCb = lessonBookState.onFinish;
        if (finishedBook) {
          recordBookProgress(finishedBook, (finishedBook.pg && finishedBook.pg.length) || 1, 1);
        }
        unmountLessonBook();
        if (typeof finishCb === "function") {
          finishCb(finishedBook, finishedBooks);
        }
      }
    };

    lessonBookState = {
      containerEl,
      books: resolvedBooks,
      bookIndices: resolvedIndices,
      stepIdx: startStep,
      book: resolvedBooks[startStep],
      bookIndex: resolvedIndices[startStep],
      lessonNum,
      lessonCode,
      onStepChange,
      onFinish,
      clickHandler,
    };
    containerEl.addEventListener("click", clickHandler);
    renderEmbeddedLessonBook();
    window.scrollTo(0, 0);
    return true;
  }

  window.SugboBooks = {
    renderView,
    ensureLoaded,
    openBook,
    closeReader,
    stopAudio,
    mountLessonBook,
    unmountLessonBook,
    getLessonBookIndices,
    isLessonBookActive: () => Boolean(lessonBookState),
    isReading: () => Boolean(activeBook),
    isAudioPlaying: () => Boolean(isAudioPlayingFlag),
    getBookCount: () => (catalogData && catalogData.books ? catalogData.books.length : 0),
    getCatalog: () => catalogData,
    _onMediaLayout: () => {
      if (activeBook) {
        syncScrollFromWindow({ fromScroll: false });
      }
    },
  };
})();
