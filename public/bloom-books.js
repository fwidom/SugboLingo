/* ============================================================================
 * SugboLingo Native Interactive Cebuano Books Reader (window.SugboBooks)
 * - Curated catalog of legally available Creative Commons Cebuano books from
 *   SIL Bloom Library (non-commercial, personal educational reading).
 * - Loads /bloom-books.bin via native DecompressionStream("gzip").
 * - Native Interactive Reader with:
 *     * High-contrast illustrations from Bloom Library CDN
 *     * Talking Book sentence-level MP3 audio read-aloud + live highlighting
 *       (automatically pauses SugboLingo BGM while narrating)
 *     * Contextual pop-up word definitions grounded in John U. Wolff (1972)
 *       via window.SugboSentenceGloss (preferWolff: true, NO dictionary redirect)
 *     * Full Creative Commons TASL citations, license links, and Bloom Library
 *       source links for every single book (verbatim preservation for ND works)
 * ============================================================================ */
(function () {
  "use strict";

  const ARCHIVE_URL = "/bloom-books.bin?v=1";
  const PROGRESS_STORAGE_KEY = "sugbolingo_books_progress_v1";
  const PREFS_STORAGE_KEY = "sugbolingo_books_prefs_v1";
  const PAGE_SIZE = 24;

  const LEVEL_META = {
    1: { label: "Level 1", desc: "First words & short phrases", badge: "bg-emerald-100 text-emerald-800 border-emerald-200" },
    2: { label: "Level 2", desc: "Simple sentences", badge: "bg-sky-100 text-sky-800 border-sky-200" },
    3: { label: "Level 3", desc: "Short paragraphs", badge: "bg-amber-100 text-amber-800 border-amber-200" },
    4: { label: "Level 4", desc: "Longer stories", badge: "bg-violet-100 text-violet-800 border-violet-200" },
  };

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

  // Reader state
  let activeBook = null;
  let activePageIdx = 0; // 0 .. activeBook.pg.length (last index == Credits & Finish card)
  let showEnglish = false;
  let showCreditsModal = false;
  let fontScale = 1; // 0 = compact, 1 = comfortable, 2 = large
  let autoAdvancePages = true;

  // Talking Book audio state
  let audioEl = null;
  let isAudioPlayingFlag = false;
  let audioQueue = []; // [{ segIdx, url }]
  let audioQueuePos = -1;
  let activeReadingSegIdx = -1;
  let audioErrorMsg = "";
  let audioPlaybackToken = 0;

  // Swipe gesture state
  let touchStartX = 0;
  let touchStartY = 0;
  let touchActive = false;

  // Persisted progress & preferences
  let progressMap = loadJsonStorage(PROGRESS_STORAGE_KEY, {});
  const savedPrefs = loadJsonStorage(PREFS_STORAGE_KEY, {});
  if (typeof savedPrefs.fontScale === "number" && savedPrefs.fontScale >= 0 && savedPrefs.fontScale <= 2) {
    fontScale = savedPrefs.fontScale;
  }
  if (typeof savedPrefs.autoAdvancePages === "boolean") {
    autoAdvancePages = savedPrefs.autoAdvancePages;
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
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify({ fontScale, autoAdvancePages }));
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

  function hasGenuineEnglish(page, pageCeb) {
    if (!page || !page.en) return false;
    const enClean = String(page.en).trim();
    if (!enClean) return false;
    return normalizeText(enClean) !== normalizeText(pageCeb || "");
  }

  function bookHasAnyGenuineEnglish(book) {
    if (!book || !Array.isArray(book.pg)) return false;
    for (const p of book.pg) {
      const ceb = (p.s || []).map((x) => x.t).join(" ");
      if (hasGenuineEnglish(p, ceb)) return true;
    }
    return false;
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
        b._search = normalizeText([b.t, b.en, (b.tp || []).join(" "), b.sm, b.ct && b.ct.cred].filter(Boolean).join(" "));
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
  // Audio Playback Engine (Talking Books)
  // ---------------------------------------------------------------------------
  function ensureAudioEl() {
    if (!audioEl) {
      audioEl = new Audio();
      audioEl.preload = "auto";
    }
    return audioEl;
  }

  function updateAudioUiHighlights() {
    const readerEl = document.getElementById("booksReaderStage");
    if (!readerEl) return;
    readerEl.querySelectorAll(".book-sent-row").forEach((row) => {
      const sIdx = Number(row.dataset.segIdx);
      const isActive = isAudioPlayingFlag && sIdx === activeReadingSegIdx;
      row.classList.toggle("is-reading-active", isActive);
    });
    const playBtn = document.getElementById("bookAudioToggleBtn");
    if (playBtn) {
      playBtn.setAttribute("aria-pressed", isAudioPlayingFlag ? "true" : "false");
      const label = playBtn.querySelector("[data-audio-label]");
      const iconWrap = playBtn.querySelector("[data-audio-icon]");
      if (label) {
        label.textContent = isAudioPlayingFlag ? "Pause Audio" : "Listen to Page";
      }
      if (iconWrap) {
        iconWrap.innerHTML = isAudioPlayingFlag
          ? '<i data-lucide="pause" class="w-4 h-4 shrink-0"></i>'
          : '<i data-lucide="volume-2" class="w-4 h-4 shrink-0"></i>';
        refreshIcons(iconWrap);
      }
    }
    const errEl = document.getElementById("bookAudioErrorNote");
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

  function stopAudio(opts = {}) {
    audioPlaybackToken++;
    isAudioPlayingFlag = false;
    activeReadingSegIdx = -1;
    audioQueue = [];
    audioQueuePos = -1;
    audioErrorMsg = "";
    if (audioEl) {
      try {
        audioEl.onended = null;
        audioEl.onerror = null;
        audioEl.pause();
        audioEl.removeAttribute("src");
        audioEl.load();
      } catch (_) {}
    }
    if (!opts.silent) {
      updateAudioUiHighlights();
    }
  }

  function playAudioQueueStep(token) {
    if (token !== audioPlaybackToken) return;
    if (audioQueuePos < 0 || audioQueuePos >= audioQueue.length) {
      const finishedPage = activeBook && activePageIdx < activeBook.pg.length;
      const canAutoNext = autoAdvancePages && finishedPage && activePageIdx + 1 < activeBook.pg.length;
      isAudioPlayingFlag = false;
      activeReadingSegIdx = -1;
      updateAudioUiHighlights();
      if (canAutoNext) {
        goToPage(activePageIdx + 1, { autoPlay: true });
      }
      return;
    }

    const item = audioQueue[audioQueuePos];
    activeReadingSegIdx = item.segIdx;
    isAudioPlayingFlag = true;
    audioErrorMsg = "";
    pauseSugboBgmForNarration();
    updateAudioUiHighlights();

    const activeRow = document.querySelector(`.book-sent-row[data-seg-idx="${item.segIdx}"]`);
    if (activeRow && typeof activeRow.scrollIntoView === "function") {
      try {
        activeRow.scrollIntoView({ behavior: "smooth", block: "nearest" });
      } catch (_) {}
    }

    const el = ensureAudioEl();
    el.onended = () => {
      if (token !== audioPlaybackToken) return;
      audioQueuePos++;
      playAudioQueueStep(token);
    };
    el.onerror = () => {
      if (token !== audioPlaybackToken) return;
      // Try next segment if available, else show polite notice
      if (audioQueuePos + 1 < audioQueue.length) {
        audioQueuePos++;
        playAudioQueueStep(token);
      } else {
        isAudioPlayingFlag = false;
        activeReadingSegIdx = -1;
        audioErrorMsg = "Audio narration could not load (check internet connection).";
        updateAudioUiHighlights();
      }
    };
    el.src = item.url;
    const playPromise = el.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(() => {
        if (token !== audioPlaybackToken) return;
        isAudioPlayingFlag = false;
        activeReadingSegIdx = -1;
        audioErrorMsg = "Tap Listen again to start audio playback.";
        updateAudioUiHighlights();
      });
    }
  }

  function playCurrentPageAudio(startSegIdx = 0, singleOnly = false) {
    if (!activeBook || activePageIdx >= activeBook.pg.length) return;
    const page = activeBook.pg[activePageIdx];
    const segs = Array.isArray(page.s) ? page.s : [];
    const queue = [];
    for (let i = startSegIdx; i < segs.length; i++) {
      if (segs[i] && segs[i].a) {
        queue.push({ segIdx: i, url: getAudioUrl(activeBook, segs[i].a) });
        if (singleOnly) break;
      }
    }
    if (!queue.length) return;
    stopAudio({ silent: true });
    const token = ++audioPlaybackToken;
    audioQueue = queue;
    audioQueuePos = 0;
    playAudioQueueStep(token);
  }

  function togglePageAudio() {
    if (isAudioPlayingFlag) {
      stopAudio();
    } else {
      playCurrentPageAudio(0, false);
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

  function renderShelfCard(book) {
    const prog = progressMap[book.id];
    const totalPages = (book.pg && book.pg.length) || 1;
    const pct = prog ? (prog.done ? 100 : Math.min(99, Math.round(((prog.page + 1) / totalPages) * 100))) : 0;
    const thumbUrl = getThumbnailUrl(book);
    const fallbackUrl = getCoverFallbackUrl(book);
    const lvlInfo = LEVEL_META[book.lv] || LEVEL_META[1];
    const hasEnTitle = Boolean(book.en && normalizeText(book.en) !== normalizeText(book.t));

    return `
      <button type="button" data-open-book="${escapeHtml(book.id)}"
        class="book-shelf-card surface-card bg-white rounded-2xl border-2 border-slate-200 hover:border-emerald-400 text-left overflow-hidden flex flex-col transition group focus:outline-none focus:ring-2 focus:ring-emerald-400">
        <div class="book-cover-frame relative w-full aspect-[4/5] overflow-hidden flex items-center justify-center">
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
          </div>
          <span class="absolute top-2 left-2 px-2 py-0.5 rounded-full text-[10px] font-extrabold border shadow-sm ${lvlInfo.badge}">
            L${book.lv}
          </span>
          ${book.au
            ? `<span class="absolute top-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-600 text-white shadow-sm" title="Talking Book with Cebuano audio">
                 <i data-lucide="volume-2" class="w-3 h-3 shrink-0"></i>
                 <span>Audio</span>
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
          </div>
          <div class="flex items-center justify-between gap-1.5 pt-1 text-[10px] font-bold word-sub">
            <span>${totalPages} ${totalPages === 1 ? "pg" : "pgs"}</span>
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
    const totalAudio = catalogData ? catalogData.books.filter((b) => b.au).length : 0;
    if (headerMeta && totalBooks) {
      headerMeta.textContent = `${totalBooks} Creative Commons Cebuano books · ${totalAudio} Talking Books with audio`;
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
  // Native Interactive Reader Rendering
  // ---------------------------------------------------------------------------
  function buildBookContextString(book) {
    if (!book) return "";
    return [book.en, (book.tp || []).join(", "), book.sm].filter(Boolean).join(" · ");
  }

  function renderCitationsBody(book) {
    const ct = book.ct || {};
    const credLines = String(ct.cred || "")
      .split(/\n+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const imgCreds = Array.isArray(ct.imgCred) ? ct.imgCred.filter(Boolean) : [];
    const hasEnTitle = Boolean(book.en && normalizeText(book.en) !== normalizeText(book.t));

    return `
      <div class="space-y-3 text-left text-xs sm:text-[13px] leading-relaxed">
        <div class="space-y-0.5">
          <div class="text-[10px] font-extrabold uppercase tracking-wider word-sub">Title</div>
          <div class="word-headword font-black text-sm sm:text-base">${escapeHtml(book.t)}</div>
          ${hasEnTitle ? `<div class="word-sub font-medium">${escapeHtml(book.en)}</div>` : ""}
        </div>

        ${ct.copy ? `
          <div class="space-y-0.5">
            <div class="text-[10px] font-extrabold uppercase tracking-wider word-sub">Copyright</div>
            <div class="word-body font-semibold">${escapeHtml(ct.copy)}</div>
          </div>` : ""}

        ${credLines.length ? `
          <div class="space-y-1">
            <div class="text-[10px] font-extrabold uppercase tracking-wider word-sub">Authors, Illustrators &amp; Translators</div>
            <div class="word-body space-y-1">${credLines.map((l) => `<p>${escapeHtml(l)}</p>`).join("")}</div>
          </div>` : ""}

        ${(ct.pub || ct.fund) ? `
          <div class="space-y-0.5">
            <div class="text-[10px] font-extrabold uppercase tracking-wider word-sub">Publisher &amp; Support</div>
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
            <span>${escapeHtml(ct.licCode || "Creative Commons")}</span>
            <i data-lucide="external-link" class="w-3 h-3 shrink-0"></i>
          </a>
          ${ct.src ? `
            <a href="${escapeHtml(ct.src)}" target="_blank" rel="noopener noreferrer"
              class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-50 text-sky-800 border border-sky-200 font-extrabold text-[11px] hover:bg-sky-100 transition">
              <i data-lucide="globe" class="w-3.5 h-3.5 shrink-0"></i>
              <span>Original on Bloom Library</span>
              <i data-lucide="external-link" class="w-3 h-3 shrink-0"></i>
            </a>` : ""}
        </div>

        ${ct.nd ? `
          <div class="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-900 font-medium">
            <strong>NoDerivatives License (${escapeHtml(ct.licCode)}):</strong> Presented verbatim from SIL Bloom Library without altering the original text, illustrations, or audio.
          </div>` : ""}

        <p class="text-[11px] word-sub">
          Displayed for non-commercial, personal Cebuano reading practice via SIL Bloom Library. Word pop-ups are powered locally by John U. Wolff&rsquo;s <em>A Dictionary of Cebuano Visayan</em> (1972, Public Domain). Inclusion does not imply endorsement by the book&rsquo;s authors, illustrators, or SIL International.
        </p>
      </div>
    `;
  }

  function renderReader() {
    const stageEl = document.getElementById("booksReaderStage");
    if (!stageEl || !activeBook) return;

    if (window.SugboSentenceGloss && typeof window.SugboSentenceGloss.closePopover === "function") {
      window.SugboSentenceGloss.closePopover();
    }

    const totalStoryPages = activeBook.pg.length;
    const isCreditsPage = activePageIdx >= totalStoryPages;
    const bookHasEn = bookHasAnyGenuineEnglish(activeBook);
    const pct = Math.min(100, Math.round(((Math.min(activePageIdx + 1, totalStoryPages)) / Math.max(1, totalStoryPages)) * 100));
    const hasEnTitle = Boolean(activeBook.en && normalizeText(activeBook.en) !== normalizeText(activeBook.t));

    const fontClasses = [
      "text-base sm:text-lg leading-relaxed",
      "text-lg sm:text-[21px] leading-[1.75]",
      "text-xl sm:text-2xl leading-[1.8]",
    ][fontScale] || "text-lg sm:text-[21px] leading-[1.75]";

    let bodyHtml = "";

    if (isCreditsPage) {
      bodyHtml = `
        <div class="surface-card bg-white rounded-3xl border-2 border-emerald-200 p-5 sm:p-7 space-y-5 fade-in">
          <div class="flex items-center gap-3">
            <div class="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <i data-lucide="book-check" class="w-6 h-6"></i>
            </div>
            <div class="min-w-0">
              <div class="text-[11px] font-extrabold uppercase tracking-wider text-emerald-600">Finished Reading</div>
              <h3 class="word-headword text-lg sm:text-xl font-black leading-tight break-words">Credits &amp; License</h3>
            </div>
          </div>
          ${renderCitationsBody(activeBook)}
          <div class="pt-2 flex flex-wrap gap-2.5">
            <button type="button" id="bookReadAgainBtn"
              class="surface-card px-4 py-2.5 rounded-2xl border-2 border-slate-200 hover:border-emerald-400 text-xs sm:text-sm font-extrabold word-headword min-h-[44px] inline-flex items-center gap-1.5 transition">
              <i data-lucide="rotate-ccw" class="w-4 h-4"></i>
              <span>Read Again</span>
            </button>
            <button type="button" id="bookDoneBackBtn"
              class="duo-btn flex-1 sm:flex-none px-6 py-2.5 rounded-2xl bg-[#58cc02] hover:bg-[#4ec000] text-white font-extrabold text-xs sm:text-sm uppercase tracking-wide border-b-4 border-[#46a302] min-h-[44px] inline-flex items-center justify-center gap-1.5">
              <i data-lucide="library" class="w-4 h-4"></i>
              <span>Back to Books</span>
            </button>
          </div>
        </div>
      `;
    } else {
      const page = activeBook.pg[activePageIdx];
      const segs = Array.isArray(page.s) ? page.s : [];
      const imgs = Array.isArray(page.i) ? page.i : [];
      const pageCeb = segs.map((x) => x.t).join(" ");
      const pageEn = hasGenuineEnglish(page, pageCeb) ? String(page.en).trim() : "";
      const bookCtx = buildBookContextString(activeBook);
      const pageHasAudio = segs.some((x) => Boolean(x.a));

      const audioBarHtml = pageHasAudio
        ? `
          <div class="book-audio-bar flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3 py-2">
            <div class="flex items-center gap-2 flex-wrap">
              <button type="button" id="bookAudioToggleBtn" aria-pressed="${isAudioPlayingFlag ? "true" : "false"}"
                class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold min-h-[38px] transition shadow-sm">
                <span data-audio-icon class="inline-flex items-center">${isAudioPlayingFlag ? '<i data-lucide="pause" class="w-4 h-4 shrink-0"></i>' : '<i data-lucide="volume-2" class="w-4 h-4 shrink-0"></i>'}</span>
                <span data-audio-label>${isAudioPlayingFlag ? "Pause Audio" : "Listen to Page"}</span>
              </button>
              <button type="button" id="bookAutoNextToggleBtn" aria-pressed="${autoAdvancePages ? "true" : "false"}"
                class="book-chip-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-bold min-h-[36px] transition ${autoAdvancePages ? "is-active-filter" : ""}"
                title="Automatically turn to the next page after narration finishes">
                <i data-lucide="skip-forward" class="w-3.5 h-3.5 shrink-0"></i>
                <span>Auto-next</span>
              </button>
            </div>
            <span id="bookAudioErrorNote" class="hidden text-[11px] font-semibold text-rose-600"></span>
          </div>`
        : "";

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
                      loading="eager"
                      decoding="async"
                      referrerpolicy="no-referrer"
                      onerror="this.closest('figure').classList.add('is-img-failed')"
                      class="max-h-[44vh] sm:max-h-[48vh] w-auto max-w-full object-contain rounded-xl mx-auto" />
                  </figure>`;
              })
              .join("")}
          </div>`
        : "";

      const glossFn = window.SugboSentenceGloss && typeof window.SugboSentenceGloss.renderClickableSentence === "function"
        ? window.SugboSentenceGloss.renderClickableSentence
        : null;

      const textHtml = segs.length
        ? `
          <div class="space-y-2.5">
            ${segs
              .map((seg, sIdx) => {
                const renderedText = glossFn
                  ? glossFn(seg.t, {
                      preferWolff: true,
                      en: pageEn,
                      tl: page.tl || "",
                      bookCtx,
                      pageCeb,
                    })
                  : escapeHtml(seg.t);
                const isActive = isAudioPlayingFlag && sIdx === activeReadingSegIdx;
                return `
                  <div class="book-sent-row flex items-start gap-2 rounded-2xl px-2.5 py-1.5 transition ${isActive ? "is-reading-active" : ""}" data-seg-idx="${sIdx}">
                    ${seg.a
                      ? `<button type="button" data-play-seg="${sIdx}" aria-label="Play sentence audio"
                           class="book-seg-audio-btn mt-1 p-1.5 rounded-xl word-sub hover:text-emerald-600 shrink-0 min-w-[32px] min-h-[32px] flex items-center justify-center transition">
                           <i data-lucide="volume-2" class="w-4 h-4"></i>
                         </button>`
                      : ""}
                    <p class="word-headword font-semibold flex-1 min-w-0 break-words ${fontClasses}">${renderedText}</p>
                  </div>`;
              })
              .join("")}
          </div>`
        : `<p class="text-center text-xs word-sub italic py-1">Illustration page &mdash; continue to read the next page.</p>`;

      const enHtml = showEnglish && pageEn
        ? `
          <div class="book-en-box rounded-2xl border px-3.5 py-2.5 text-xs sm:text-sm word-sub leading-relaxed">
            <span class="text-[10px] font-extrabold uppercase tracking-wider text-sky-600 dark:text-sky-400 mr-1.5">English</span>
            <span>${escapeHtml(pageEn)}</span>
          </div>`
        : "";

      const tapHintHtml = activePageIdx === 0 && segs.length
        ? `<div class="flex items-center gap-1.5 text-[11px] word-sub opacity-85 pt-0.5">
             <i data-lucide="sparkles" class="w-3.5 h-3.5 text-emerald-500 shrink-0"></i>
             <span>Tap any Cebuano word for its contextual Wolff (1972) definition.</span>
           </div>`
        : "";

      bodyHtml = `
        <article id="bookPageCanvas" class="book-page-card surface-card bg-white rounded-3xl border-2 border-slate-200 p-4 sm:p-6 space-y-4 shadow-sm fade-in">
          ${audioBarHtml}
          ${imagesHtml}
          <div class="space-y-2.5 pt-1">
            ${textHtml}
            ${enHtml}
            ${tapHintHtml}
          </div>
        </article>
      `;
    }

    const ct = activeBook.ct || {};
    const prevDisabled = activePageIdx <= 0;
    const nextLabel = activePageIdx === totalStoryPages - 1 ? "Credits & Finish" : "Next";
    const pageCounterText = isCreditsPage
      ? `Credits · ${totalStoryPages} / ${totalStoryPages}`
      : `Page ${activePageIdx + 1} / ${totalStoryPages}`;

    stageEl.innerHTML = `
      <div class="space-y-3.5">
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
              ${hasEnTitle ? `<div class="word-sub text-[11px] font-medium truncate">${escapeHtml(activeBook.en)}</div>` : ""}
            </div>

            <div class="flex items-center gap-1 shrink-0">
              <button type="button" id="bookFontScaleBtn" title="Change text size" aria-label="Change text size"
                class="book-chip-btn px-2.5 py-1.5 rounded-xl text-xs font-extrabold min-h-[38px] min-w-[38px] inline-flex items-center justify-center transition">
                ${fontScale === 0 ? "A-" : fontScale === 2 ? "A+" : "Aa"}
              </button>
              ${bookHasEn
                ? `<button type="button" id="bookToggleEnBtn" aria-pressed="${showEnglish ? "true" : "false"}" title="Toggle parallel English translation"
                     class="book-chip-btn px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold min-h-[38px] inline-flex items-center gap-1 transition ${showEnglish ? "is-active-filter" : ""}">
                     <span>EN</span>
                   </button>`
                : ""}
              <button type="button" id="bookCreditsBtn" title="Book credits and license" aria-label="Book credits and license"
                class="book-chip-btn px-2.5 py-1.5 rounded-xl text-xs font-extrabold min-h-[38px] min-w-[38px] inline-flex items-center justify-center transition">
                <i data-lucide="info" class="w-4 h-4"></i>
              </button>
            </div>
          </div>

          <div class="flex items-center gap-2.5">
            <div class="flex-1 h-2 rounded-full bg-slate-200/80 dark:bg-slate-700/80 overflow-hidden">
              <div class="h-full rounded-full bg-emerald-500 transition-all duration-300" style="width:${pct}%"></div>
            </div>
            <span class="font-mono-num text-[11px] font-extrabold word-sub whitespace-nowrap">${pageCounterText}</span>
          </div>
        </div>

        <!-- Active Page Canvas -->
        ${bodyHtml}

        <!-- Prev / Next Navigation Bar -->
        ${!isCreditsPage ? `
          <div class="flex items-center justify-between gap-2.5">
            <button type="button" id="bookPrevPageBtn" ${prevDisabled ? "disabled" : ""}
              class="surface-card flex-1 sm:flex-none sm:min-w-[140px] px-4 py-3 rounded-2xl border-2 border-slate-200 hover:border-emerald-400 disabled:opacity-40 disabled:cursor-not-allowed font-extrabold text-xs sm:text-sm word-headword inline-flex items-center justify-center gap-1.5 min-h-[46px] transition">
              <i data-lucide="chevron-left" class="w-4 h-4 shrink-0"></i>
              <span>Previous</span>
            </button>
            <button type="button" id="bookNextPageBtn"
              class="duo-btn flex-1 sm:flex-none sm:min-w-[160px] px-5 py-3 rounded-2xl bg-[#58cc02] hover:bg-[#4ec000] text-white font-extrabold text-xs sm:text-sm uppercase tracking-wide border-b-4 border-[#46a302] inline-flex items-center justify-center gap-1.5 min-h-[46px]">
              <span>${nextLabel}</span>
              <i data-lucide="chevron-right" class="w-4 h-4 shrink-0"></i>
            </button>
          </div>` : ""}

        <!-- Compact Always-Present Attribution Strip -->
        ${!isCreditsPage ? `
          <div class="flex flex-wrap items-center justify-between gap-2 px-2 text-[11px] word-sub">
            <span class="truncate">${escapeHtml(ct.copy || "SIL Bloom Library")} &middot; <a href="${escapeHtml(ct.licUrl || "https://creativecommons.org/licenses/")}" target="_blank" rel="noopener noreferrer" class="attribution-link">${escapeHtml(ct.licCode || "Creative Commons")}</a></span>
            <button type="button" data-open-credits-modal="1" class="font-bold text-emerald-600 dark:text-emerald-400 hover:underline shrink-0">Full Credits &amp; Source</button>
          </div>` : ""}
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
  }

  function recordBookProgress(book, pageIdx) {
    if (!book) return;
    const total = book.pg.length;
    const prev = progressMap[book.id] || {};
    const reachedEnd = pageIdx >= total || (total === 1 && pageIdx === 0);
    progressMap[book.id] = {
      page: Math.min(pageIdx, Math.max(0, total - 1)),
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
    showEnglish = false;
    showCreditsModal = false;
    const saved = progressMap[book.id];
    if (typeof startPage === "number" && startPage >= 0 && startPage <= book.pg.length) {
      activePageIdx = startPage;
    } else if (saved && !saved.done && typeof saved.page === "number" && saved.page < book.pg.length) {
      activePageIdx = saved.page;
    } else {
      activePageIdx = 0;
    }
    recordBookProgress(book, activePageIdx);

    const shelfWrap = document.getElementById("booksShelfWrap");
    const readerWrap = document.getElementById("booksReaderWrap");
    if (shelfWrap) shelfWrap.classList.add("hidden");
    if (readerWrap) readerWrap.classList.remove("hidden");

    if (typeof window.syncSugboBottomNav === "function") {
      window.syncSugboBottomNav();
    }
    renderReader();
    window.scrollTo(0, 0);
  }

  function closeReader(opts = {}) {
    stopAudio({ silent: true });
    if (window.SugboSentenceGloss && typeof window.SugboSentenceGloss.closePopover === "function") {
      window.SugboSentenceGloss.closePopover();
    }
    activeBook = null;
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

  function goToPage(idx, opts = {}) {
    if (!activeBook) return;
    const maxIdx = activeBook.pg.length; // credits page is at activeBook.pg.length
    const clamped = Math.max(0, Math.min(maxIdx, idx));
    stopAudio({ silent: true });
    activePageIdx = clamped;
    recordBookProgress(activeBook, activePageIdx);
    renderReader();
    window.scrollTo({ top: 0, behavior: "smooth" });
    if (opts.autoPlay && activePageIdx < activeBook.pg.length) {
      const page = activeBook.pg[activePageIdx];
      if (page && Array.isArray(page.s) && page.s.some((s) => Boolean(s.a))) {
        setTimeout(() => playCurrentPageAudio(0, false), 220);
      }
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
      if (e.target.closest("#bookPrevPageBtn")) {
        if (window.SugboFX && typeof window.SugboFX.click === "function") window.SugboFX.click();
        goToPage(activePageIdx - 1);
        return;
      }
      if (e.target.closest("#bookNextPageBtn")) {
        if (window.SugboFX && typeof window.SugboFX.click === "function") window.SugboFX.click();
        goToPage(activePageIdx + 1);
        return;
      }
      if (e.target.closest("#bookReadAgainBtn")) {
        if (window.SugboFX && typeof window.SugboFX.click === "function") window.SugboFX.click();
        goToPage(0);
        return;
      }
      if (e.target.closest("#bookFontScaleBtn")) {
        fontScale = (fontScale + 1) % 3;
        savePrefs();
        renderReader();
        return;
      }
      if (e.target.closest("#bookToggleEnBtn")) {
        showEnglish = !showEnglish;
        renderReader();
        return;
      }
      if (e.target.closest("#bookCreditsBtn") || e.target.closest("[data-open-credits-modal]")) {
        showCreditsModal = true;
        renderReader();
        return;
      }
      if (e.target.closest("#closeBookCreditsModalBtn") || e.target.id === "bookCreditsModalOverlay") {
        showCreditsModal = false;
        renderReader();
        return;
      }
      if (e.target.closest("#bookAudioToggleBtn")) {
        togglePageAudio();
        return;
      }
      if (e.target.closest("#bookAutoNextToggleBtn")) {
        autoAdvancePages = !autoAdvancePages;
        savePrefs();
        const btn = document.getElementById("bookAutoNextToggleBtn");
        if (btn) {
          btn.classList.toggle("is-active-filter", autoAdvancePages);
          btn.setAttribute("aria-pressed", autoAdvancePages ? "true" : "false");
        }
        return;
      }
      const playSegBtn = e.target.closest("[data-play-seg]");
      if (playSegBtn) {
        e.stopPropagation();
        const segIdx = Number(playSegBtn.dataset.playSeg);
        if (isAudioPlayingFlag && activeReadingSegIdx === segIdx) {
          stopAudio();
        } else {
          playCurrentPageAudio(segIdx, true);
        }
        return;
      }
    });

    // Keyboard pagination when reading a book
    document.addEventListener("keydown", (e) => {
      if (!activeBook) return;
      const booksView = document.getElementById("view-books");
      if (!booksView || booksView.classList.contains("hidden")) return;
      if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;

      if (e.key === "Escape") {
        if (showCreditsModal) {
          showCreditsModal = false;
          renderReader();
        }
        return;
      }
      if (showCreditsModal) return;
      if (e.key === "ArrowRight") {
        if (activePageIdx < activeBook.pg.length) {
          e.preventDefault();
          goToPage(activePageIdx + 1);
        }
      } else if (e.key === "ArrowLeft") {
        if (activePageIdx > 0) {
          e.preventDefault();
          goToPage(activePageIdx - 1);
        }
      }
    });

    // Touch swipe pagination on the reader canvas
    viewEl.addEventListener("touchstart", (e) => {
      if (!activeBook || showCreditsModal || !e.touches || e.touches.length !== 1) return;
      if (!e.target.closest("#bookPageCanvas")) return;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
      touchActive = true;
    }, { passive: true });

    viewEl.addEventListener("touchend", (e) => {
      if (!touchActive || !activeBook || showCreditsModal || !e.changedTouches || !e.changedTouches.length) {
        touchActive = false;
        return;
      }
      touchActive = false;
      const pop = document.getElementById("sugboWordGlossPopover");
      if (pop && !pop.classList.contains("hidden")) return;
      const dx = e.changedTouches[0].clientX - touchStartX;
      const dy = e.changedTouches[0].clientY - touchStartY;
      if (Math.abs(dx) > 64 && Math.abs(dx) > Math.abs(dy) * 1.6) {
        if (dx < 0 && activePageIdx < activeBook.pg.length) {
          goToPage(activePageIdx + 1);
        } else if (dx > 0 && activePageIdx > 0) {
          goToPage(activePageIdx - 1);
        }
      }
    }, { passive: true });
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
      renderReader();
    } else {
      renderShelf();
    }
  }

  window.SugboBooks = {
    renderView,
    ensureLoaded,
    openBook,
    closeReader,
    stopAudio,
    isReading: () => Boolean(activeBook),
    isAudioPlaying: () => Boolean(isAudioPlayingFlag),
    getBookCount: () => (catalogData && catalogData.books ? catalogData.books.length : 0),
    getCatalog: () => catalogData,
  };
})();
