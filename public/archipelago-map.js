/* ============================================================================
 * SugboLingo Interactive Full-Screen Animated Archipelago Adventure Map
 * window.SugboArchipelago
 * - Large, high-resolution realistic Philippine islands with curved coastlines
 * - Seamless unified island landmass with line-only internal unit borders
 * - Clean numbered overview badges (1..50) and "Unit 1".."Unit 50" subregion titles
 * - 4 culturally-styled animated ships sailing in an open-sea fleet below each island
 * - Zoom-in subregion adventure trail in iOS Liquid Glass sheet with strict prerequisite locking
 * - Clickable animated cultural landmarks with Cebuano/EN/TL cultural modal
 * - Ocean waves, seagulls, boat SFX, and Visayan island music toggle
 * ============================================================================ */
(function () {
  // Fallback framing viewBox (replaced dynamically per-island & per-viewport to maximize space)
  const FALLBACK_VIEWBOX = { x: 150, y: 20, w: 500, h: 490 };

  // Strategic open-water positions around each island (verified zero land/islet overlap):
  // - onDemand: always floating in open sea for on-demand word review of that island's words
  // - pirates: up to 6 coastal siege positions with bow directed at the island & nearest shore aim point
  const REVIEW_SHIPS_BY_ISLAND = {
    bohol: {
      onDemand: { x: 248, y: 158, dir: 1 },
      pirates: [
        { x: 580, y: 391, dir: -1, aimX: 578, aimY: 348 },
        { x: 340, y: 127, dir: 1, aimX: 352, aimY: 167 },
        { x: 564, y: 103, dir: -1, aimX: 513, aimY: 139 },
        { x: 276, y: 447, dir: 1, aimX: 289, aimY: 407 },
        { x: 412, y: 447, dir: 1, aimX: 417, aimY: 407 },
        { x: 172, y: 223, dir: 1, aimX: 234, aimY: 266 },
      ],
    },
    leyte: {
      onDemand: { x: 312, y: 368, dir: 1 },
      pirates: [
        { x: 529, y: 349, dir: -1, aimX: 493, aimY: 359 },
        { x: 265, y: 181, dir: 1, aimX: 294, aimY: 158 },
        { x: 505, y: 213, dir: -1, aimX: 458, aimY: 218 },
        { x: 353, y: 461, dir: 1, aimX: 392, aimY: 435 },
        { x: 537, y: 437, dir: -1, aimX: 508, aimY: 411 },
        { x: 417, y: 85, dir: 1, aimX: 421, aimY: 128 },
      ],
    },
    negros: {
      onDemand: { x: 288, y: 196, dir: 1 },
      pirates: [
        { x: 490, y: 334, dir: -1, aimX: 444, aimY: 343 },
        { x: 330, y: 110, dir: 1, aimX: 363, aimY: 142 },
        { x: 538, y: 198, dir: -1, aimX: 506, aimY: 159 },
        { x: 258, y: 414, dir: 1, aimX: 296, aimY: 394 },
        { x: 338, y: 478, dir: 1, aimX: 378, aimY: 460 },
        { x: 522, y: 422, dir: -1, aimX: 479, aimY: 432 },
      ],
    },
    cebu: {
      onDemand: { x: 268, y: 196, dir: 1 },
      pirates: [
        { x: 443, y: 343, dir: -1, aimX: 407, aimY: 283 },
        { x: 283, y: 95, dir: 1, aimX: 392, aimY: 105 },
        { x: 459, y: 191, dir: -1, aimX: 422, aimY: 196 },
        { x: 243, y: 319, dir: 1, aimX: 272, aimY: 351 },
        { x: 355, y: 423, dir: -1, aimX: 320, aimY: 395 },
        { x: 467, y: 79, dir: -1, aimX: 425, aimY: 76 },
      ],
    },
    mindanao: {
      onDemand: { x: 294, y: 406, dir: 1 },
      pirates: [
        { x: 626, y: 450, dir: -1, aimX: 590, aimY: 425 },
        { x: 290, y: 162, dir: 1, aimX: 322, aimY: 188 },
        { x: 626, y: 106, dir: -1, aimX: 592, aimY: 132 },
        { x: 202, y: 458, dir: -1, aimX: 200, aimY: 365 },
        { x: 402, y: 482, dir: 1, aimX: 418, aimY: 442 },
        { x: 410, y: 106, dir: 1, aimX: 457, aimY: 162 },
      ],
    },
  };

  const PIRATE_FLEET_STORAGE_KEY = "sugbolingo_pirate_fleet_v1";
  let lastSeenPirateFleet = loadLastSeenPirateFleet();
  let pirateSinkCleanupTimer = null;

  function loadLastSeenPirateFleet() {
    try {
      const raw = sessionStorage.getItem(PIRATE_FLEET_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") return parsed;
      }
    } catch (e) {}
    return {};
  }

  function saveLastSeenPirateFleet() {
    try {
      sessionStorage.setItem(PIRATE_FLEET_STORAGE_KEY, JSON.stringify(lastSeenPirateFleet));
    } catch (e) {}
  }

  const PIRATE_WORDS_PER_SHIP = 50;

  function getPirateCountForDue(dueCount) {
    return dueCount > 0 ? Math.ceil(dueCount / PIRATE_WORDS_PER_SHIP) : 0;
  }

  let cb = null;
  let activeIslandIndex = 0;
  let zoomedUnitId = null;
  let currentViewBox = Object.assign({}, FALLBACK_VIEWBOX);
  let targetViewBox = Object.assign({}, FALLBACK_VIEWBOX);
  let animFrameId = null;
  let slideAnimClass = "";
  let keyboardBound = false;
  let modalBound = false;
  let headerZoomBound = false;
  let resizeBound = false;
  let resizeTimer = null;
  const islandBoundsCache = {};

  // Pointer gesture state (swipe between islands at overview, pan when zoomed)
  let pointerState = {
    active: false,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    dragging: false,
    mode: "none",
    startVb: null,
  };

  function getData() {
    return window.SUGBO_ARCHIPELAGO_DATA || { ISLANDS: [], UNITS_50: [] };
  }

  function getActiveIsland() {
    const { ISLANDS } = getData();
    return ISLANDS[activeIslandIndex] || ISLANDS[0] || null;
  }

  const SHIP_PAD_SCALE_BY_ISLAND = {
    bohol: 0.92,
    leyte: 0.72,
    negros: 0.72,
    cebu: 0.72,
    mindanao: 0.56,
  };

  // Target on-screen visual size relative to Bohol (1.00) across any viewport aspect ratio:
  // Bohol (1.00) > Leyte / Negros / Cebu (0.84) > Mindanao (0.68)
  const SHIP_VISUAL_RATIO_BY_ISLAND = {
    bohol: 1.0,
    leyte: 0.84,
    negros: 0.84,
    cebu: 0.84,
    mindanao: 0.68,
  };

  function getShipScaleForIsland(island) {
    if (!island) return 0.72;
    const ratio = SHIP_VISUAL_RATIO_BY_ISLAND[island.id] || 0.84;
    const { ISLANDS } = getData();
    const bohol = (ISLANDS && ISLANDS.find((isl) => isl.id === "bohol")) || island;
    const boholOv = getOverviewViewBox(bohol);
    const islOv = getOverviewViewBox(island);
    const boholScale = boholOv && Number.isFinite(boholOv.scale) ? boholOv.scale : 0.8;
    const islScale = islOv && Number.isFinite(islOv.scale) ? islOv.scale : boholScale;
    // Normalize rendered screen pixel size against Bohol's overview framing so
    // Bohol > Leyte/Negros/Cebu > Mindanao holds identically on mobile, tablet, and desktop.
    const baseRendered = Math.max(0.54, Math.min(1.06, 0.92 * boholScale));
    const computed = (baseRendered * ratio) / Math.max(0.25, islScale);
    return Number(Math.max(0.32, Math.min(1.15, computed)).toFixed(3));
  }

  function getIslandContentBounds(island) {
    if (!island) return { minX: 180, maxX: 620, minY: 40, maxY: 500, w: 440, h: 460, cx: 400, cy: 270 };
    if (islandBoundsCache[island.id]) return islandBoundsCache[island.id];

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    const scanPath = (d) => {
      const nums = (d || "").match(/-?\d+(\.\d+)?/g);
      if (!nums) return;
      for (let i = 0; i < nums.length - 1; i += 2) {
        const x = parseFloat(nums[i]);
        const y = parseFloat(nums[i + 1]);
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    };

    scanPath(island.coastPath);
    (island.satellitePaths || []).forEach(scanPath);

    if (!Number.isFinite(minX)) {
      minX = 180;
      maxX = 620;
      minY = 40;
      maxY = 500;
    }

    // Small reef & coastline breathing margin
    minX -= 10;
    maxX += 10;
    minY -= 10;
    maxY += 10;

    // Ensure strategic review ships also stay inside the framed bounds
    const docks = REVIEW_SHIPS_BY_ISLAND[island.id];
    const s = SHIP_PAD_SCALE_BY_ISLAND[island.id] || 0.72;
    if (docks) {
      const pts = [docks.onDemand].concat((docks.pirates || []).slice(0, 2));
      pts.forEach((pt) => {
        if (!pt) return;
        minX = Math.min(minX, pt.x - 36 * s);
        maxX = Math.max(maxX, pt.x + 36 * s);
        minY = Math.min(minY, pt.y - 36 * s);
        maxY = Math.max(maxY, pt.y + 44 * s);
      });
    }

    const bounds = {
      minX,
      maxX,
      minY,
      maxY,
      w: Math.max(120, maxX - minX),
      h: Math.max(120, maxY - minY),
      cx: (minX + maxX) / 2,
      cy: (minY + maxY) / 2,
    };
    islandBoundsCache[island.id] = bounds;
    return bounds;
  }

  function getOverviewViewBox(islandOverride) {
    const island = islandOverride || getActiveIsland();
    if (!island) return Object.assign({}, FALLBACK_VIEWBOX);

    const b = getIslandContentBounds(island);
    const vw = Math.max(320, window.innerWidth || 390);
    const vh = Math.max(420, window.innerHeight || 780);
    const isMobile = vw < 640;

    // Exact UI chrome safe margins so the island fills 100% of the visible ocean space
    // between the top glass progress bar and the bottom floating nav bar
    const padLeft = isMobile ? 6 : 20;
    const padRight = isMobile ? 6 : 20;
    const padTop = isMobile ? 142 : 138;
    const padBottom = isMobile ? 86 : 88;

    const availW = Math.max(180, vw - padLeft - padRight);
    const availH = Math.max(180, vh - padTop - padBottom);

    const scale = Math.min(availW / b.w, availH / b.h);
    const w = vw / scale;
    const h = vh / scale;
    const x = b.cx - (padLeft + availW / 2) / scale;
    const y = b.cy - (padTop + availH / 2) / scale;

    return { x, y, w, h, scale, padBottom };
  }

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatLessonTag(lessonNum) {
    const n = Math.max(1, Number(lessonNum) || 1);
    const u = Math.floor((n - 1) / 10) + 1;
    const lvl = ((n - 1) % 10) + 1;
    return `${u}-${lvl}`;
  }

  function buildSmoothPathFromPoints(points, maxSegmentIndex) {
    if (!points || points.length < 2) return "";
    const limit =
      typeof maxSegmentIndex === "number"
        ? Math.min(points.length - 1, maxSegmentIndex)
        : points.length - 1;
    if (limit <= 0) return "";
    const fmt = (n) => Number(n).toFixed(1);
    let d = `M ${fmt(points[0].x)},${fmt(points[0].y)}`;
    if (points.length === 2) return d + ` L ${fmt(points[1].x)},${fmt(points[1].y)}`;

    const tangents = points.map((p, i) => {
      if (i === 0) return { x: points[1].x - points[0].x, y: points[1].y - points[0].y };
      if (i === points.length - 1) {
        return { x: points[i].x - points[i - 1].x, y: points[i].y - points[i - 1].y };
      }
      const dx1 = p.x - points[i - 1].x;
      const dy1 = p.y - points[i - 1].y;
      const dx2 = points[i + 1].x - p.x;
      const dy2 = points[i + 1].y - p.y;
      const l1 = Math.hypot(dx1, dy1) || 1;
      const l2 = Math.hypot(dx2, dy2) || 1;
      let ux = dx1 / l1 + dx2 / l2;
      let uy = dy1 / l1 + dy2 / l2;
      let ul = Math.hypot(ux, uy);
      if (ul < 1e-4) {
        ux = -dy1 / l1;
        uy = dx1 / l1;
        ul = 1;
      }
      const avgL = (l1 + l2) * 0.5;
      return { x: (ux / ul) * avgL, y: (uy / ul) * avgL };
    });

    for (let i = 0; i < limit; i++) {
      const p1 = points[i];
      const p2 = points[i + 1];
      const segX = p2.x - p1.x;
      const segY = p2.y - p1.y;
      const segL = Math.hypot(segX, segY) || 1;
      const t1 = tangents[i];
      const t2 = tangents[i + 1];
      const t1L = Math.hypot(t1.x, t1.y) || 1;
      const t2L = Math.hypot(t2.x, t2.y) || 1;

      const h = segL * 0.37;
      let c1x = p1.x + (t1.x / t1L) * h;
      let c1y = p1.y + (t1.y / t1L) * h;
      let c2x = p2.x - (t2.x / t2L) * h;
      let c2y = p2.y - (t2.y / t2L) * h;

      const nx = -segY / segL;
      const ny = segX / segL;
      const dev1 = (c1x - p1.x) * nx + (c1y - p1.y) * ny;
      const dev2 = (c2x - p2.x) * nx + (c2y - p2.y) * ny;
      const maxDev = Math.max(Math.abs(dev1), Math.abs(dev2));
      if (maxDev < segL * 0.14) {
        const bowSign = i % 2 === 0 ? 1 : -1;
        const bow = (segL * 0.19 - maxDev) * bowSign;
        c1x += nx * bow;
        c1y += ny * bow;
        c2x += nx * bow;
        c2y += ny * bow;
      }

      d += ` C ${fmt(c1x)},${fmt(c1y)} ${fmt(c2x)},${fmt(c2y)} ${fmt(p2.x)},${fmt(p2.y)}`;
    }
    return d;
  }

  function getNodeRadiusForSubregion(sr) {
    const spacing = sr.nodeMinSpacing || 14;
    return Math.max(1.8, Math.min(6.4, spacing * 0.27));
  }

  function transformBoxForSubregion(sr) {
    const ov = getOverviewViewBox();
    const nodes = sr.mapLessonNodes || [];
    const nodeR = getNodeRadiusForSubregion(sr);

    // Frame tightly around the 10 lesson nodes + pills so the pathway maximizes screen space
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    if (nodes.length) {
      const padX = Math.max(7.5, nodeR * 2.15);
      const padTop = Math.max(6.5, nodeR * 1.85);
      const padBottom = Math.max(10.5, nodeR * 2.75);
      nodes.forEach((p) => {
        minX = Math.min(minX, p.x - padX);
        maxX = Math.max(maxX, p.x + padX);
        minY = Math.min(minY, p.y - padTop);
        maxY = Math.max(maxY, p.y + padBottom);
      });
      [sr.entryPoint, sr.exitPoint].forEach((ep) => {
        if (!ep) return;
        minX = Math.min(minX, ep.x - nodeR * 0.75);
        maxX = Math.max(maxX, ep.x + nodeR * 0.75);
        minY = Math.min(minY, ep.y - nodeR * 0.75);
        maxY = Math.max(maxY, ep.y + nodeR * 0.75);
      });
    } else {
      const [bx, by, bw, bh] = sr.zoomBox;
      minX = bx;
      maxX = bx + bw;
      minY = by;
      maxY = by + bh;
    }

    const contentW = Math.max(34, maxX - minX);
    const contentH = Math.max(34, maxY - minY);
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;

    const vw = Math.max(320, window.innerWidth || 390);
    const vh = Math.max(420, window.innerHeight || 780);
    const isMobile = vw < 640;

    // Maximize usable space between top glass progress bar and compact bottom unit bar + nav
    const padLeft = isMobile ? 10 : 28;
    const padRight = isMobile ? 10 : 28;
    const padTop = isMobile ? 140 : 136;
    const padBottom = isMobile ? 154 : 152;

    const availW = Math.max(180, vw - padLeft - padRight);
    const availH = Math.max(180, vh - padTop - padBottom);

    const scale = Math.min(availW / contentW, availH / contentH);
    const minW = Math.max(38, ov.w * 0.09);
    const w = Math.max(minW, Math.min(ov.w * 0.90, vw / scale));
    const effectiveScale = vw / w;
    const h = vh / effectiveScale;
    const x = cx - (padLeft + availW / 2) / effectiveScale;
    const y = cy - (padTop + availH / 2) / effectiveScale;
    return { x, y, w, h };
  }

  function clampViewBox(vb) {
    const ov = getOverviewViewBox();
    const aspect = ov.h / ov.w;
    const minW = Math.max(38, ov.w * 0.09);
    const w = Math.max(minW, Math.min(ov.w, vb.w));
    const h = w * aspect;
    const padX = ov.w * 0.22;
    const padY = ov.h * 0.22;
    const minX = ov.x - padX;
    const maxX = ov.x + ov.w + padX - w;
    const minY = ov.y - padY;
    const maxY = ov.y + ov.h + padY - h;
    const x = Math.max(minX, Math.min(maxX, vb.x));
    const y = Math.max(minY, Math.min(maxY, vb.y));
    return { x, y, w, h };
  }

  function applyViewBoxImmediate(vb, svgEl, skipReadout) {
    currentViewBox = clampViewBox(vb);
    const svg = svgEl || document.getElementById("archipelagoSvg");
    if (svg) {
      svg.setAttribute(
        "viewBox",
        `${currentViewBox.x.toFixed(1)} ${currentViewBox.y.toFixed(1)} ${currentViewBox.w.toFixed(1)} ${currentViewBox.h.toFixed(1)}`
      );
    }
    if (!skipReadout) updateZoomReadout();
  }

  function animateViewBoxTo(nextVb, durationMs = 260) {
    targetViewBox = clampViewBox(nextVb);
    const svg = document.getElementById("archipelagoSvg");
    if (animFrameId) {
      cancelAnimationFrame(animFrameId);
      animFrameId = null;
      if (svg) {
        svg.style.transform = "";
        svg.style.transformOrigin = "";
        svg.style.willChange = "";
        applyViewBoxImmediate(currentViewBox, svg, true);
      }
    }
    const reduced =
      window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || durationMs <= 0 || !svg) {
      if (svg) {
        svg.classList.remove("arch-camera-moving");
        svg.style.transform = "";
        svg.style.transformOrigin = "";
        svg.style.willChange = "";
      }
      applyViewBoxImmediate(targetViewBox, svg, false);
      return;
    }
    const startVb = { x: currentViewBox.x, y: currentViewBox.y, w: currentViewBox.w, h: currentViewBox.h };
    const dx = targetViewBox.x - startVb.x;
    const dy = targetViewBox.y - startVb.y;
    const dw = targetViewBox.w - startVb.w;
    const dh = targetViewBox.h - startVb.h;
    if (Math.abs(dx) < 0.2 && Math.abs(dy) < 0.2 && Math.abs(dw) < 0.2 && Math.abs(dh) < 0.2) {
      svg.classList.remove("arch-camera-moving");
      applyViewBoxImmediate(targetViewBox, svg, false);
      return;
    }

    const rect = svg.getBoundingClientRect();
    const pxW = rect.width || window.innerWidth || 390;
    const pxH = rect.height || window.innerHeight || 780;
    // Use pure GPU compositor transform when the zoom ratio stays moderate (unit-to-unit stepping & zoom buttons)
    const scaleRatio = startVb.w / Math.max(1, targetViewBox.w);
    const useGpuGlide = pxW > 0 && pxH > 0 && scaleRatio >= 0.45 && scaleRatio <= 2.35;

    svg.classList.add("arch-camera-moving");
    if (useGpuGlide) {
      svg.style.transformOrigin = "0 0";
      svg.style.willChange = "transform";
    }

    const startTime = performance.now();
    function step(now) {
      const t = Math.min(1, (now - startTime) / durationMs);
      const ease = 1 - Math.pow(1 - t, 3);
      const cur = {
        x: startVb.x + dx * ease,
        y: startVb.y + dy * ease,
        w: startVb.w + dw * ease,
        h: startVb.h + dh * ease,
      };
      if (t < 1 && useGpuGlide) {
        currentViewBox = cur;
        const sx = startVb.w / cur.w;
        const sy = startVb.h / cur.h;
        const txPx = ((startVb.x - cur.x) / cur.w) * pxW;
        const tyPx = ((startVb.y - cur.y) / cur.h) * pxH;
        svg.style.transform = `translate3d(${txPx.toFixed(2)}px, ${tyPx.toFixed(2)}px, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
      } else if (t < 1) {
        applyViewBoxImmediate(cur, svg, true);
      }
      if (t < 1) {
        animFrameId = requestAnimationFrame(step);
      } else {
        animFrameId = null;
        svg.style.transform = "";
        svg.style.transformOrigin = "";
        svg.style.willChange = "";
        applyViewBoxImmediate(targetViewBox, svg, false);
        svg.classList.remove("arch-camera-moving");
      }
    }
    animFrameId = requestAnimationFrame(step);
  }

  function updateZoomReadout() {
    const el = document.getElementById("mapZoomBadge");
    if (!el) return;
    const ov = getOverviewViewBox();
    const zoomPct = Math.round((ov.w / currentViewBox.w) * 100);
    el.textContent = `${zoomPct}%`;
  }

  function zoomByFactor(factor) {
    const ov = getOverviewViewBox();
    const aspect = ov.h / ov.w;
    const minW = Math.max(38, ov.w * 0.09);
    const cx = currentViewBox.x + currentViewBox.w / 2;
    const cy = currentViewBox.y + currentViewBox.h / 2;
    const nw = Math.max(minW, Math.min(ov.w, currentViewBox.w * factor));
    const nh = nw * aspect;
    animateViewBoxTo({ x: cx - nw / 2, y: cy - nh / 2, w: nw, h: nh }, 220);
  }

  function resetOverviewZoom() {
    zoomedUnitId = null;
    animateViewBoxTo(getOverviewViewBox(), 320);
    updateOnMapPathwayLayer();
    updateSubregionPanel();
    updateShipsVisibility();
  }

  function updateShipsVisibility() {
    const shipsLayer = document.getElementById("archipelagoShipsLayer");
    if (!shipsLayer) return;
    const hide = zoomedUnitId !== null;
    shipsLayer.style.display = hide ? "none" : "";
    shipsLayer.style.opacity = hide ? "0" : "1";
    shipsLayer.style.pointerEvents = hide ? "none" : "auto";
    const sinkLayer = document.getElementById("archipelagoSinkingShipsLayer");
    if (sinkLayer) {
      sinkLayer.style.display = hide ? "none" : "";
    }
    if (!hide) {
      const isl = getActiveIsland();
      if (isl) syncPirateFleetAndAnimateSinking(isl);
    }
  }

  // ===========================================================================
  // SVG ICON RENDERERS FOR SHIP SAILS (MATCHING ORIGINAL BUTTON SYMBOLS)
  // ===========================================================================
  function renderSailSymbolSvg(iconName, strokeColor) {
    const s = strokeColor || "#0f172a";
    switch (iconName) {
      case "repeat":
        return `
          <g fill="none" stroke="${s}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" transform="translate(-10,-10) scale(0.84)">
            <path d="m17 2 4 4-4 4"/>
            <path d="M3 11v-1a4 4 0 0 1 4-4h14"/>
            <path d="m7 22-4-4 4-4"/>
            <path d="M21 13v1a4 4 0 0 1-4 4H3"/>
          </g>
        `;
      case "gamepad-2":
        return `
          <g fill="none" stroke="${s}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" transform="translate(-10,-10) scale(0.84)">
            <line x1="6" x2="10" y1="11" y2="11"/>
            <line x1="8" x2="8" y1="9" y2="13"/>
            <line x1="15" x2="15.01" y1="12" y2="12"/>
            <line x1="18" x2="18.01" y1="10" y2="10"/>
            <path d="M17.32 5H6.68a4 4 0 0 0-3.978 3.59c-.006.052-.01.101-.017.152C2.604 9.416 2 14.456 2 16a3 3 0 0 0 3 3c1 0 1.5-.5 2-1l1.414-1.414A2 2 0 0 1 9.828 16h4.344a2 2 0 0 1 1.414.586L17 18c.5.5 1 1 2 1a3 3 0 0 0 3-3c0-1.545-.604-6.584-.685-7.258-.007-.05-.011-.1-.017-.151A4 4 0 0 0 17.32 5z"/>
          </g>
        `;
      case "library":
        return `
          <g fill="none" stroke="${s}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" transform="translate(-10,-10) scale(0.84)">
            <path d="m16 6 4 14"/>
            <path d="M12 6v14"/>
            <path d="M8 8v12"/>
            <path d="M4 4v16"/>
          </g>
        `;
      case "user-circle":
      default:
        return `
          <g fill="none" stroke="${s}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" transform="translate(-10,-10) scale(0.84)">
            <circle cx="12" cy="12" r="10"/>
            <circle cx="12" cy="10" r="3"/>
            <path d="M7 20.662V19a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v1.662"/>
          </g>
        `;
    }
  }

  // ===========================================================================
  // ===========================================================================
  // CULTURAL REVIEW BOAT & 15-VARIANT PIRATE ARMADA SVG RENDERERS + SINKING
  // ===========================================================================
  function renderPirateEmblemSvg(kind, cy = -13) {
    switch (kind) {
      case "kris_skull":
        return `
          <g transform="translate(0, ${cy})" pointer-events="none">
            <!-- Crossed wavy kris blades -->
            <path d="M-12,7 Q-8,2 -4,3 Q0,0 4,-3 Q8,-3 12,-7" fill="none" stroke="#e2e8f0" stroke-width="2.1" stroke-linecap="round"/>
            <path d="M-12,-7 Q-8,-3 -4,-3 Q0,0 4,3 Q8,2 12,7" fill="none" stroke="#e2e8f0" stroke-width="2.1" stroke-linecap="round"/>
            <circle cx="-11.5" cy="6.8" r="1.6" fill="#f59e0b"/>
            <circle cx="11.5" cy="6.8" r="1.6" fill="#f59e0b"/>
            <path d="M-6,-2.5 A6,5.8 0 1 1 6,-2.5 C6,0.4 4.4,1.9 3.8,3.2 L3.8,5.2 L-3.8,5.2 L-3.8,3.2 C-4.4,1.9 -6,0.4 -6,-2.5 Z" fill="#f8fafc" stroke="#0f172a" stroke-width="0.85"/>
            <circle cx="-2.2" cy="-1.6" r="1.7" fill="#dc2626"/>
            <circle cx="2.2" cy="-1.6" r="1.7" fill="#dc2626"/>
            <circle cx="-2.2" cy="-1.6" r="0.65" fill="#fef08a"/>
            <circle cx="2.2" cy="-1.6" r="0.65" fill="#fef08a"/>
            <line x1="-1.4" y1="3.4" x2="-1.4" y2="5.2" stroke="#0f172a" stroke-width="0.8"/>
            <line x1="1.4" y1="3.4" x2="1.4" y2="5.2" stroke="#0f172a" stroke-width="0.8"/>
          </g>
        `;
      case "eclipse_skull":
        return `
          <g transform="translate(0, ${cy})" pointer-events="none">
            <!-- Dark crimson eclipsed sun rays -->
            <g stroke="#f59e0b" stroke-width="1.4" stroke-linecap="round">
              <line x1="0" y1="-11.5" x2="0" y2="-8.2"/>
              <line x1="0" y1="8.2" x2="0" y2="11.5"/>
              <line x1="-11.5" y1="0" x2="-8.2" y2="0"/>
              <line x1="8.2" y1="0" x2="11.5" y2="0"/>
              <line x1="-8.2" y1="-8.2" x2="-5.8" y2="-5.8"/>
              <line x1="8.2" y1="-8.2" x2="5.8" y2="-5.8"/>
              <line x1="-8.2" y1="8.2" x2="-5.8" y2="5.8"/>
              <line x1="8.2" y1="8.2" x2="5.8" y2="5.8"/>
            </g>
            <circle r="7.5" fill="#991b1b" stroke="#fbbf24" stroke-width="1"/>
            <path d="M-5.2,-2 A5.2,5 0 1 1 5.2,-2 C5.2,0.5 3.8,1.8 3.2,2.9 L3.2,4.6 L-3.2,4.6 L-3.2,2.9 C-3.8,1.8 -5.2,0.5 -5.2,-2 Z" fill="#fef2f2" stroke="#0f172a" stroke-width="0.8"/>
            <circle cx="-1.9" cy="-1.3" r="1.5" fill="#dc2626"/>
            <circle cx="1.9" cy="-1.3" r="1.5" fill="#dc2626"/>
            <circle cx="-1.9" cy="-1.3" r="0.6" fill="#fef08a"/>
            <circle cx="1.9" cy="-1.3" r="0.6" fill="#fef08a"/>
          </g>
        `;
      case "carnival_skull":
        return `
          <g transform="translate(0, ${cy})" pointer-events="none">
            <!-- Fierce stylized dark carnival mask with crimson plumes -->
            <path d="M-9,-6 Q-5,-11 0,-8 Q5,-11 9,-6 L7,-2 L-7,-2 Z" fill="#dc2626" stroke="#fbbf24" stroke-width="0.85"/>
            <path d="M-7.5,-3 Q-8.5,3 0,7 Q8.5,3 7.5,-3 Q0,-6 -7.5,-3 Z" fill="#f8fafc" stroke="#0f172a" stroke-width="0.9"/>
            <path d="M-5.2,-1.5 L-1.5,-0.5 L-4.5,1.2 Z" fill="#dc2626"/>
            <path d="M5.2,-1.5 L1.5,-0.5 L4.5,1.2 Z" fill="#dc2626"/>
            <circle cx="-3.3" cy="-0.4" r="0.7" fill="#fef08a"/>
            <circle cx="3.3" cy="-0.4" r="0.7" fill="#fef08a"/>
            <path d="M-4,2.8 Q0,5.2 4,2.8" fill="none" stroke="#0f172a" stroke-width="1.2" stroke-linecap="round"/>
            <line x1="-1.5" y1="3.2" x2="-1.5" y2="4.8" stroke="#0f172a" stroke-width="0.8"/>
            <line x1="1.5" y1="3.2" x2="1.5" y2="4.8" stroke="#0f172a" stroke-width="0.8"/>
          </g>
        `;
      case "war_mask":
        return `
          <g transform="translate(0, ${cy})" pointer-events="none">
            <!-- Fierce nocturnal twin-eye horned mask -->
            <path d="M-8,-5 L-10.5,-10 L-4.5,-6.5 Z" fill="#f59e0b" stroke="#0f172a" stroke-width="0.7"/>
            <path d="M8,-5 L10.5,-10 L4.5,-6.5 Z" fill="#f59e0b" stroke="#0f172a" stroke-width="0.7"/>
            <path d="M-7.5,-4 Q0,-7.5 7.5,-4 L6.5,3.5 L0,7 L-6.5,3.5 Z" fill="#1e293b" stroke="#f87171" stroke-width="1.1"/>
            <circle cx="-3" cy="-1.2" r="2.3" fill="#dc2626" stroke="#fef08a" stroke-width="0.75"/>
            <circle cx="3" cy="-1.2" r="2.3" fill="#dc2626" stroke="#fef08a" stroke-width="0.75"/>
            <circle cx="-3" cy="-1.2" r="0.85" fill="#fef08a"/>
            <circle cx="3" cy="-1.2" r="0.85" fill="#fef08a"/>
            <polygon points="-3.8,3.2 -2,1.2 -0.6,3.4 0.8,1.2 2.2,3.4 3.8,3.2 0,5.5" fill="#f8fafc"/>
          </g>
        `;
      case "crowned_skull":
        return `
          <g transform="translate(0, ${cy})" pointer-events="none">
            <!-- Jagged crimson-gold crown atop skull -->
            <polygon points="-5.8,-6.5 -4.2,-11.2 -1.6,-8.2 0,-11.8 1.6,-8.2 4.2,-11.2 5.8,-6.5" fill="#f59e0b" stroke="#7f1d1d" stroke-width="0.8" stroke-linejoin="round"/>
            <path d="M-6.4,-2.5 A6.4,5.8 0 1 1 6.4,-2.5 C6.4,0.5 4.6,2.1 4,3.4 L4,5.5 L-4,5.5 L-4,3.4 C-4.6,2.1 -6.4,0.5 -6.4,-2.5 Z" fill="#ffffff" stroke="#0f172a" stroke-width="0.9"/>
            <circle cx="-2.3" cy="-1.5" r="1.8" fill="#dc2626"/>
            <circle cx="2.3" cy="-1.5" r="1.8" fill="#dc2626"/>
            <circle cx="-2.3" cy="-1.5" r="0.7" fill="#fef08a"/>
            <circle cx="2.3" cy="-1.5" r="0.7" fill="#fef08a"/>
            <line x1="-1.5" y1="3.6" x2="-1.5" y2="5.5" stroke="#0f172a" stroke-width="0.85"/>
            <line x1="0" y1="3.6" x2="0" y2="5.5" stroke="#0f172a" stroke-width="0.85"/>
            <line x1="1.5" y1="3.6" x2="1.5" y2="5.5" stroke="#0f172a" stroke-width="0.85"/>
          </g>
        `;
      case "raptor_skull":
        return `
          <g transform="translate(0, ${cy})" pointer-events="none">
            <!-- Flaring mythic winged crest & horned skull -->
            <path d="M-12,-4 Q-9,-10 -3,-6 L0,-9.5 L3,-6 Q9,-10 12,-4 Q7,-1 4,1 L-4,1 Q-7,-1 -12,-4 Z" fill="#db2777" stroke="#fde047" stroke-width="0.85"/>
            <path d="M-5.8,-1.8 A5.8,5.5 0 1 1 5.8,-1.8 C5.8,0.8 4.2,2.2 3.5,3.4 L3.5,5.3 L-3.5,5.3 L-3.5,3.4 C-4.2,2.2 -5.8,0.8 -5.8,-1.8 Z" fill="#fff1f2" stroke="#0f172a" stroke-width="0.85"/>
            <circle cx="-2.1" cy="-1" r="1.7" fill="#e11d48"/>
            <circle cx="2.1" cy="-1" r="1.7" fill="#e11d48"/>
            <circle cx="-2.1" cy="-1" r="0.65" fill="#fef08a"/>
            <circle cx="2.1" cy="-1" r="0.65" fill="#fef08a"/>
            <line x1="-1.3" y1="3.6" x2="-1.3" y2="5.3" stroke="#0f172a" stroke-width="0.8"/>
            <line x1="1.3" y1="3.6" x2="1.3" y2="5.3" stroke="#0f172a" stroke-width="0.8"/>
          </g>
        `;
      case "skull_bones":
      default:
        return `
          <g transform="translate(0, ${cy})" pointer-events="none">
            <line x1="-10.5" y1="6" x2="10.5" y2="-4" stroke="#f8fafc" stroke-width="2.3" stroke-linecap="round"/>
            <line x1="-10.5" y1="-4" x2="10.5" y2="6" stroke="#f8fafc" stroke-width="2.3" stroke-linecap="round"/>
            <circle cx="-11" cy="6.2" r="1.4" fill="#f8fafc"/>
            <circle cx="11" cy="-4.2" r="1.4" fill="#f8fafc"/>
            <circle cx="-11" cy="-4.2" r="1.4" fill="#f8fafc"/>
            <circle cx="11" cy="6.2" r="1.4" fill="#f8fafc"/>
            <path d="M-6.4,-2.4 A6.4,6 0 1 1 6.4,-2.4 C6.4,0.5 4.7,2 4.1,3.3 L4.1,5.5 L-4.1,5.5 L-4.1,3.3 C-4.7,2 -6.4,0.5 -6.4,-2.4 Z" fill="#ffffff" stroke="#0f172a" stroke-width="0.9"/>
            <circle cx="-2.4" cy="-1.5" r="1.8" fill="#dc2626"/>
            <circle cx="2.4" cy="-1.5" r="1.8" fill="#dc2626"/>
            <circle cx="-2.4" cy="-1.5" r="0.68" fill="#fef08a"/>
            <circle cx="2.4" cy="-1.5" r="0.68" fill="#fef08a"/>
            <polygon points="0,0.4 -1,2.1 1,2.1" fill="#0f172a"/>
            <line x1="-1.5" y1="3.6" x2="-1.5" y2="5.5" stroke="#0f172a" stroke-width="0.82"/>
            <line x1="0" y1="3.6" x2="0" y2="5.5" stroke="#0f172a" stroke-width="0.82"/>
            <line x1="1.5" y1="3.6" x2="1.5" y2="5.5" stroke="#0f172a" stroke-width="0.82"/>
          </g>
        `;
    }
  }

  function renderPirateVesselBodySvg(island, variantIdx, flip, includeSmoke) {
    const islandId = (island && island.id) || "cebu";
    const v = Math.abs(Number(variantIdx) || 0) % 3;
    const smokeHtml = includeSmoke
      ? `
        <g pointer-events="none">
          <circle cx="18" cy="9" r="3.4" fill="rgba(248, 113, 113, 0.55)" class="arch-pirate-smoke"/>
          <circle cx="23" cy="6" r="2.6" fill="rgba(51, 65, 85, 0.62)" class="arch-pirate-smoke" style="animation-delay: 0.9s"/>
          <circle cx="-11" cy="10" r="2.8" fill="rgba(51, 65, 85, 0.52)" class="arch-pirate-smoke" style="animation-delay: 1.6s"/>
        </g>
      `
      : "";

    let art = "";
    let emblem = "skull_bones";
    let emblemY = -13;

    if (islandId === "bohol") {
      if (v === 0) {
        // Bohol 0: Shadow Baroto Corsair — crab-claw black sail + spiked katig outrigger ram
        emblem = "skull_bones";
        emblemY = -12;
        art = `
          <!-- Spiked outrigger katig float & cross-booms -->
          <path d="M-24,13 L-34,17 L28,17 L36,11" fill="none" stroke="#7f1d1d" stroke-width="2" stroke-linecap="round"/>
          <path d="M-32,18 Q0,22 33,17" fill="none" stroke="#ef4444" stroke-width="2.2" stroke-linecap="round"/>
          <!-- Curved dark bamboo mast & crab-claw spars -->
          <path d="M-4,12 Q-6,-15 4,-39" fill="none" stroke="#1e293b" stroke-width="3" stroke-linecap="round"/>
          <path d="M-24,-22 Q0,-34 25,-34" fill="none" stroke="#991b1b" stroke-width="2.1" stroke-linecap="round"/>
          <!-- Ragged crab-claw obsidian sail with crimson woven rib lines -->
          <path d="M-23,-22 Q-21,-4 -15,6 L-6,2 L2,6 L11,1 L21,5 Q26,-15 24,-33 Q2,-27 -23,-22 Z" fill="#090d16" stroke="#ef4444" stroke-width="1.7" stroke-linejoin="round"/>
          <path d="M-19,-13 Q2,-18 22,-19" fill="none" stroke="rgba(16, 185, 129, 0.55)" stroke-width="1.2" stroke-dasharray="3 2"/>
          <path d="M-16,-4 Q2,-8 20,-9" fill="none" stroke="rgba(248, 113, 113, 0.55)" stroke-width="1.1"/>
          <!-- Blood-red streamer -->
          <path d="M4,-39 L22,-36 L15,-32 L22,-29 L3,-31 Z" fill="#dc2626" stroke="#fecaca" stroke-width="0.75"/>
          <!-- Upturned Baroto war hull with iron prow spike & hanging ember brazier -->
          <path d="M-36,1 Q-28,7 -14,7 L18,7 Q30,6 39,-3 Q31,17 14,19.5 L-17,19.5 Q-31,17 -36,1 Z" fill="#0f172a" stroke="#ef4444" stroke-width="1.35" stroke-linejoin="round"/>
          <path d="M-31,9 Q0,12 32,7" stroke="#dc2626" stroke-width="2.3" fill="none"/>
          <circle cx="35" cy="1" r="2.6" fill="#f97316" stroke="#fef08a" stroke-width="0.9"/>
          <circle cx="-11" cy="14" r="2.1" fill="#f97316" stroke="#fef08a" stroke-width="0.8"/>
          <circle cx="7" cy="14" r="2.1" fill="#f97316" stroke="#fef08a" stroke-width="0.8"/>
        `;
      } else if (v === 1) {
        // Bohol 1: Nocturnal Twin-Sail Abyssal Catamaran — twin pointed triangular sails + horned mask
        emblem = "war_mask";
        emblemY = -10;
        art = `
          <!-- Twin iron masts -->
          <line x1="-11" y1="11" x2="-14" y2="-36" stroke="#1e293b" stroke-width="2.6" stroke-linecap="round"/>
          <line x1="11" y1="11" x2="14" y2="-38" stroke="#1e293b" stroke-width="2.8" stroke-linecap="round"/>
          <!-- Aft jagged triangular black sail -->
          <path d="M-14,-34 L-31,3 L-18,0 L-10,4 L-4,-1 Z" fill="#111827" stroke="#f43f5e" stroke-width="1.5" stroke-linejoin="round"/>
          <!-- Fore tall jagged obsidian sail -->
          <path d="M14,-36 L-8,3 L4,0 L14,4 L28,1 Z" fill="#090d16" stroke="#ef4444" stroke-width="1.7" stroke-linejoin="round"/>
          <path d="M-4,-16 L19,-16" stroke="rgba(251, 191, 36, 0.65)" stroke-width="1.2"/>
          <!-- Twin fluttering crimson pennants -->
          <path d="M-14,-36 L-2,-33 L-13,-30 Z" fill="#dc2626"/>
          <path d="M14,-38 L29,-35 L15,-31 Z" fill="#dc2626" stroke="#fecaca" stroke-width="0.7"/>
          <!-- Coral-fanged double catamaran hull -->
          <path d="M-35,5 L-24,8 L24,8 L38,0 L31,14 L22,19 L-20,19 L-31,14 Z" fill="#0f172a" stroke="#ef4444" stroke-width="1.4" stroke-linejoin="round"/>
          <path d="M-28,12 L28,12" stroke="#10b981" stroke-width="1.5" opacity="0.75"/>
          <polygon points="34,3 43,0 35,9" fill="#991b1b" stroke="#fca5a5" stroke-width="0.8"/>
          <circle cx="-12" cy="14.5" r="2.2" fill="#fbbf24" stroke="#ef4444" stroke-width="0.9"/>
          <circle cx="0" cy="14.5" r="2.2" fill="#fbbf24" stroke="#ef4444" stroke-width="0.9"/>
          <circle cx="12" cy="14.5" r="2.2" fill="#fbbf24" stroke="#ef4444" stroke-width="0.9"/>
        `;
      } else {
        // Bohol 2: Loboc Dread War-Barge — armored iron river warship + kris skull
        emblem = "kris_skull";
        emblemY = -14;
        art = `
          <!-- Heavy central mast & armored crow's nest -->
          <line x1="0" y1="10" x2="0" y2="-40" stroke="#0f172a" stroke-width="3.4" stroke-linecap="round"/>
          <rect x="-7" y="-36" width="14" height="4.5" rx="1.5" fill="#1e293b" stroke="#ef4444" stroke-width="1"/>
          <line x1="-24" y1="-29" x2="24" y2="-29" stroke="#334155" stroke-width="2.4" stroke-linecap="round"/>
          <!-- Broad crenellated square battle sail -->
          <path d="M-23,-28 Q-25,-12 -22,3 L-13,0 L-5,4 L5,0 L14,4 L22,1 Q25,-12 23,-28 Z" fill="#090d16" stroke="#ef4444" stroke-width="1.7" stroke-linejoin="round"/>
          <path d="M-21,-23 L21,-23 M-21,-4 L21,-4" stroke="rgba(245, 158, 11, 0.55)" stroke-width="1.2"/>
          <!-- Masthead war banner -->
          <path d="M0,-41 L21,-38 L16,-34.5 L21,-31 L0,-33 Z" fill="#b91c1c" stroke="#fde047" stroke-width="0.8"/>
          <!-- Fortified barge hull with spiked prow ram & stern lantern pole -->
          <line x1="-30" y1="6" x2="-33" y2="-9" stroke="#475569" stroke-width="1.8"/>
          <circle cx="-33" cy="-10" r="2.5" fill="#f97316" stroke="#fef08a" stroke-width="0.8"/>
          <path d="M-34,3 L-26,3 L-26,7 L24,7 L37,2 L34,15 Q26,20 14,20 L-18,20 Q-30,19 -34,3 Z" fill="#0f172a" stroke="#ef4444" stroke-width="1.4" stroke-linejoin="round"/>
          <path d="M-30,10.5 L32,10.5" stroke="#dc2626" stroke-width="2.6"/>
          <circle cx="-15" cy="15" r="2.2" fill="#f97316" stroke="#fef08a" stroke-width="0.85"/>
          <circle cx="-5" cy="15" r="2.2" fill="#f97316" stroke="#fef08a" stroke-width="0.85"/>
          <circle cx="5" cy="15" r="2.2" fill="#f97316" stroke="#fef08a" stroke-width="0.85"/>
          <circle cx="15" cy="15" r="2.2" fill="#f97316" stroke="#fef08a" stroke-width="0.85"/>
        `;
      }
    } else if (islandId === "leyte") {
      if (v === 0) {
        // Leyte 0: Iron Pintados Balangay — dragon-scroll prow + tribal Pintados war-stripes
        emblem = "war_mask";
        emblemY = -13;
        art = `
          <!-- High curved dragon-scroll stern & prow -->
          <path d="M-35,-4 Q-39,-12 -31,-11 Q-32,-4 -28,6" fill="none" stroke="#dc2626" stroke-width="2.4" stroke-linecap="round"/>
          <path d="M35,-5 Q41,-13 32,-12 Q32,-4 28,6" fill="none" stroke="#f59e0b" stroke-width="2.4" stroke-linecap="round"/>
          <line x1="0" y1="11" x2="0" y2="-39" stroke="#0f172a" stroke-width="3.2" stroke-linecap="round"/>
          <line x1="-24" y1="-29" x2="24" y2="-29" stroke="#475569" stroke-width="2.3" stroke-linecap="round"/>
          <!-- Wide Pintados ragged sail with crimson-gold chevron bands -->
          <path d="M-23,-28 Q-26,-11 -21,4 L-11,1 L0,5 L11,1 L21,4 Q26,-11 23,-28 Z" fill="#090d16" stroke="#ef4444" stroke-width="1.75" stroke-linejoin="round"/>
          <path d="M-22,-23 L-15,-26 L-8,-23 L0,-26 L8,-23 L15,-26 L22,-23" fill="none" stroke="#fbbf24" stroke-width="1.4" stroke-linejoin="round"/>
          <path d="M-20,-2 L-13,-5 L-6,-2 L0,-5 L6,-2 L13,-5 L20,-2" fill="none" stroke="#ef4444" stroke-width="1.4" stroke-linejoin="round"/>
          <path d="M0,-40 L21,-36.5 L15,-33 L21,-30 L0,-32 Z" fill="#dc2626" stroke="#fde047" stroke-width="0.8"/>
          <!-- Planked balangay warship hull with Pintados tattoo sheer band -->
          <path d="M-34,1 Q-26,7 -14,7 L14,7 Q26,7 35,0 Q29,18 15,20 L-15,20 Q-29,18 -34,1 Z" fill="#0f172a" stroke="#ef4444" stroke-width="1.35" stroke-linejoin="round"/>
          <path d="M-28,11 L-20,9 L-12,12 L-4,9 L4,12 L12,9 L20,12 L28,9" fill="none" stroke="#fbbf24" stroke-width="1.6" stroke-linejoin="round"/>
          <circle cx="-12" cy="15.5" r="2.1" fill="#f97316" stroke="#fef08a" stroke-width="0.8"/>
          <circle cx="0" cy="16" r="2.1" fill="#f97316" stroke="#fef08a" stroke-width="0.8"/>
          <circle cx="12" cy="15.5" r="2.1" fill="#f97316" stroke="#fef08a" stroke-width="0.8"/>
        `;
      } else if (v === 1) {
        // Leyte 1: Storm-Lantern Oared Raiding Galley — sweeping battle oars + twin fin lateen sails
        emblem = "kris_skull";
        emblemY = -12;
        art = `
          <!-- Sweeping battle oars -->
          <g stroke="#991b1b" stroke-width="1.7" stroke-linecap="round">
            <line x1="-18" y1="15" x2="-24" y2="23"/>
            <line x1="-9" y1="16" x2="-14" y2="24"/>
            <line x1="0" y1="16" x2="-4" y2="24"/>
            <line x1="9" y1="16" x2="5" y2="24"/>
            <line x1="18" y1="15" x2="15" y2="23"/>
          </g>
          <!-- Twin slanted shark-fin lateen spars & black sails -->
          <line x1="-12" y1="10" x2="-10" y2="-33" stroke="#1e293b" stroke-width="2.4"/>
          <line x1="8" y1="10" x2="10" y2="-38" stroke="#1e293b" stroke-width="2.8"/>
          <path d="M-28,-18 L-6,-34 L-4,3 L-16,1 L-26,4 Z" fill="#111827" stroke="#f43f5e" stroke-width="1.5" stroke-linejoin="round"/>
          <path d="M-8,-22 L24,-38 L22,4 L10,1 L-2,4 Z" fill="#090d16" stroke="#ef4444" stroke-width="1.75" stroke-linejoin="round"/>
          <path d="M24,-38 L34,-34 L22,-31 Z" fill="#dc2626"/>
          <!-- Long low-slung galley hull with spiked bronze-red beak ram -->
          <polygon points="32,8 44,6 34,14" fill="#dc2626" stroke="#fde047" stroke-width="0.85"/>
          <path d="M-36,4 L-26,8 L26,8 L36,4 Q29,17 15,19 L-19,19 Q-31,17 -36,4 Z" fill="#0f172a" stroke="#ef4444" stroke-width="1.35" stroke-linejoin="round"/>
          <path d="M-30,11 L30,11" stroke="#38bdf8" stroke-width="1.5" opacity="0.7"/>
          <circle cx="29" cy="6" r="2.2" fill="#fbbf24" stroke="#ef4444" stroke-width="0.8"/>
        `;
      } else {
        // Leyte 2: Blood-Tide Twin-Sail Flagship — main + topsail + armored stern castle + crowned skull
        emblem = "crowned_skull";
        emblemY = -12;
        art = `
          <line x1="25" y1="6" x2="43" y2="-5" stroke="#475569" stroke-width="2.3" stroke-linecap="round"/>
          <polygon points="33,10 44,7 34,15" fill="#991b1b" stroke="#fca5a5" stroke-width="0.9"/>
          <line x1="0" y1="12" x2="0" y2="-40" stroke="#0f172a" stroke-width="3.2" stroke-linecap="round"/>
          <line x1="-23" y1="-29" x2="23" y2="-29" stroke="#334155" stroke-width="2.3" stroke-linecap="round"/>
          <line x1="-16" y1="-37" x2="16" y2="-37" stroke="#334155" stroke-width="1.7" stroke-linecap="round"/>
          <path d="M-15,-36 Q0,-38 15,-36 L17,-29 Q0,-31 -17,-29 Z" fill="#7f1d1d" stroke="#fbbf24" stroke-width="1.1"/>
          <path d="M-22,-28 Q-26,-12 -21,4 L-12,1 L-5,5 L2,1 L10,5 L20,3 Q26,-12 22,-28 Q0,-31 -22,-28 Z" fill="#090d16" stroke="#ef4444" stroke-width="1.8" stroke-linejoin="round"/>
          <path d="M0,-41 L20,-37.5 L14,-34 L20,-30.5 L0,-32 Z" fill="#dc2626" stroke="#fecaca" stroke-width="0.8"/>
          <!-- Raised stern castle hull -->
          <path d="M-36,-1 L-23,-1 L-20,7 L23,7 L36,1 Q29,18 14,20.5 L-20,20.5 Q-33,18 -36,-1 Z" fill="#0f172a" stroke="#ef4444" stroke-width="1.4" stroke-linejoin="round"/>
          <path d="M-32,8 Q0,12 32,8" stroke="#dc2626" stroke-width="2.4" fill="none"/>
          <rect x="-31" y="2" width="5" height="3.5" rx="0.8" fill="#fbbf24"/>
          <circle cx="-12" cy="14.5" r="2.2" fill="#f97316" stroke="#fef08a" stroke-width="0.85"/>
          <circle cx="0" cy="15.2" r="2.2" fill="#f97316" stroke="#fef08a" stroke-width="0.85"/>
          <circle cx="12" cy="14.5" r="2.2" fill="#f97316" stroke="#fef08a" stroke-width="0.85"/>
        `;
      }
    } else if (islandId === "negros") {
      if (v === 0) {
        // Negros 0: Shadow Paraw Interceptor — swift twin-outrigger jagged lateen + dark carnival mask
        emblem = "carnival_skull";
        emblemY = -12;
        art = `
          <!-- Sweeping dark paraw outrigger arcs -->
          <path d="M-28,17 Q0,23 32,16" fill="none" stroke="#f97316" stroke-width="2.1" stroke-linecap="round"/>
          <line x1="-16" y1="12" x2="-22" y2="18" stroke="#991b1b" stroke-width="1.8"/>
          <line x1="16" y1="12" x2="22" y2="18" stroke="#991b1b" stroke-width="1.8"/>
          <!-- Tall raked mast + sweeping lateen main & fore jib -->
          <line x1="-2" y1="12" x2="6" y2="-39" stroke="#1e293b" stroke-width="2.8" stroke-linecap="round"/>
          <path d="M5,-37 Q-18,-22 -27,4 L-15,1 L-6,5 L4,1 Z" fill="#090d16" stroke="#f97316" stroke-width="1.75" stroke-linejoin="round"/>
          <path d="M7,-35 Q22,-18 29,4 L18,1 L8,4 Z" fill="#1e1b2e" stroke="#ef4444" stroke-width="1.5" stroke-linejoin="round"/>
          <!-- Scorching diagonal carnival-flame stripe -->
          <path d="M-20,-8 L4,-18" stroke="#f59e0b" stroke-width="2" stroke-linecap="round"/>
          <path d="M6,-39 L24,-36 L14,-31 Z" fill="#f97316" stroke="#fef08a" stroke-width="0.7"/>
          <!-- Needle-bow racing dark paraw hull -->
          <path d="M-34,5 L-24,8 L24,8 L41,-2 Q31,16 14,18.5 L-18,18.5 Q-30,16 -34,5 Z" fill="#0f172a" stroke="#f97316" stroke-width="1.4" stroke-linejoin="round"/>
          <path d="M-29,11 Q0,14 33,8" stroke="#ef4444" stroke-width="2.2" fill="none"/>
          <circle cx="-10" cy="14" r="2.1" fill="#fbbf24" stroke="#dc2626" stroke-width="0.8"/>
          <circle cx="8" cy="14" r="2.1" fill="#fbbf24" stroke="#dc2626" stroke-width="0.8"/>
        `;
      } else if (v === 1) {
        // Negros 1: Kanlaon Cinder Sloop — volcanic-fissure basalt hull + blazing gaff sail
        emblem = "skull_bones";
        emblemY = -12;
        art = `
          <!-- Volcanic obsidian mast & gaff boom -->
          <line x1="-3" y1="12" x2="-3" y2="-39" stroke="#0f172a" stroke-width="3.2" stroke-linecap="round"/>
          <line x1="-3" y1="-34" x2="22" y2="-24" stroke="#475569" stroke-width="2.1" stroke-linecap="round"/>
          <line x1="-3" y1="-36" x2="-24" y2="-22" stroke="#475569" stroke-width="1.8" stroke-linecap="round"/>
          <!-- Charred gaff sail with magma-orange border -->
          <path d="M-22,-22 L-3,-34 L21,-24 Q24,-8 20,4 L10,1 L0,5 L-11,1 L-21,4 Q-24,-10 -22,-22 Z" fill="#12090d" stroke="#f97316" stroke-width="1.8" stroke-linejoin="round"/>
          <path d="M-18,-20 Q0,-26 18,-18" fill="none" stroke="#ef4444" stroke-width="1.4"/>
          <path d="M-3,-40 L15,-38 L10,-34 L17,-31 L-3,-33 Z" fill="#f97316" stroke="#fef08a" stroke-width="0.75"/>
          <!-- Heavy volcanic hull with glowing magma fissures -->
          <path d="M-35,2 L-27,7 L24,7 L37,0 Q30,18 15,20.5 L-19,20.5 Q-32,18 -35,2 Z" fill="#111827" stroke="#f97316" stroke-width="1.45" stroke-linejoin="round"/>
          <path d="M-24,11 L-14,15 L-5,10 L4,16 L14,11 L24,15" fill="none" stroke="#f97316" stroke-width="1.8" stroke-linejoin="round"/>
          <circle cx="-14" cy="15" r="2.1" fill="#fef08a" stroke="#ea580c" stroke-width="0.8"/>
          <circle cx="4" cy="15.5" r="2.1" fill="#fef08a" stroke="#ea580c" stroke-width="0.8"/>
          <circle cx="20" cy="14" r="2.1" fill="#fef08a" stroke="#ea580c" stroke-width="0.8"/>
        `;
      } else {
        // Negros 2: Crimson Brigantine — twin square sails + fiery gold trim + crowned skull
        emblem = "crowned_skull";
        emblemY = -12;
        art = `
          <!-- Twin masts -->
          <line x1="-11" y1="11" x2="-11" y2="-36" stroke="#0f172a" stroke-width="2.6"/>
          <line x1="10" y1="11" x2="10" y2="-40" stroke="#0f172a" stroke-width="3"/>
          <line x1="-24" y1="-26" x2="1" y2="-26" stroke="#334155" stroke-width="1.9"/>
          <line x1="-4" y1="-31" x2="25" y2="-31" stroke="#334155" stroke-width="2.2"/>
          <!-- Aft square dark sail -->
          <path d="M-23,-25 Q-25,-11 -21,3 L-11,1 L-1,3 Q1,-11 -1,-25 Z" fill="#18121e" stroke="#f59e0b" stroke-width="1.45" stroke-linejoin="round"/>
          <!-- Main fore square obsidian sail -->
          <path d="M-3,-30 Q-6,-12 -2,4 L9,1 L21,4 Q26,-12 23,-30 Z" fill="#090d16" stroke="#ef4444" stroke-width="1.75" stroke-linejoin="round"/>
          <path d="M10,-40 L27,-36.5 L20,-33 L27,-30 L10,-32 Z" fill="#dc2626" stroke="#fde047" stroke-width="0.8"/>
          <!-- Armored brig hull with gilded-amber stern rail -->
          <path d="M-35,1 L-24,1 L-21,7 L24,7 L38,1 Q30,18 15,20.5 L-19,20.5 Q-32,18 -35,1 Z" fill="#0f172a" stroke="#f59e0b" stroke-width="1.35" stroke-linejoin="round"/>
          <path d="M-31,9.5 Q0,12.5 32,8.5" stroke="#dc2626" stroke-width="2.4" fill="none"/>
          <circle cx="-13" cy="14.5" r="2.2" fill="#f97316" stroke="#fef08a" stroke-width="0.85"/>
          <circle cx="0" cy="15" r="2.2" fill="#f97316" stroke="#fef08a" stroke-width="0.85"/>
          <circle cx="13" cy="14.5" r="2.2" fill="#f97316" stroke="#fef08a" stroke-width="0.85"/>
        `;
      }
    } else if (islandId === "cebu") {
      if (v === 0) {
        // Cebu 0: Dread Karakoa Warship — crescent war-prow, fighting platform with shields + eclipsed sun skull
        emblem = "eclipse_skull";
        emblemY = -13;
        art = `
          <!-- Sweeping crescent war prow & stern spire -->
          <path d="M-35,-3 Q-39,-14 -29,-12 Q-31,-3 -27,7" fill="none" stroke="#e11d48" stroke-width="2.6" stroke-linecap="round"/>
          <path d="M35,-4 Q42,-15 31,-13 Q32,-3 28,7" fill="none" stroke="#facc15" stroke-width="2.6" stroke-linecap="round"/>
          <!-- Karakoa burulan fighting platform with round war shields -->
          <line x1="-22" y1="11" x2="22" y2="11" stroke="#facc15" stroke-width="1.6"/>
          <circle cx="-16" cy="11" r="2.7" fill="#991b1b" stroke="#fde047" stroke-width="0.9"/>
          <circle cx="-6" cy="11.5" r="2.7" fill="#991b1b" stroke="#fde047" stroke-width="0.9"/>
          <circle cx="6" cy="11.5" r="2.7" fill="#991b1b" stroke="#fde047" stroke-width="0.9"/>
          <circle cx="16" cy="11" r="2.7" fill="#991b1b" stroke="#fde047" stroke-width="0.9"/>
          <!-- Mast & arched royal-rogue obsidian sail -->
          <line x1="0" y1="10" x2="0" y2="-40" stroke="#0f172a" stroke-width="3.2" stroke-linecap="round"/>
          <path d="M-24,-28 Q0,-33 24,-28" fill="none" stroke="#facc15" stroke-width="2.2" stroke-linecap="round"/>
          <path d="M-23,-27 Q-26,-11 -21,4 L-11,1 L0,5 L11,1 L21,4 Q26,-11 23,-27 Q0,-31 -23,-27 Z" fill="#090d16" stroke="#e11d48" stroke-width="1.8" stroke-linejoin="round"/>
          <path d="M0,-41 L21,-37.5 L15,-34 L21,-30.5 L0,-32.5 Z" fill="#e11d48" stroke="#fde047" stroke-width="0.85"/>
          <!-- Crescent karakoa hull -->
          <path d="M-34,2 Q-25,7 -14,7 L14,7 Q25,7 35,1 Q28,18 14,20 L-14,20 Q-28,18 -34,2 Z" fill="#0f172a" stroke="#e11d48" stroke-width="1.4" stroke-linejoin="round"/>
          <path d="M-26,16 Q0,18 26,16" stroke="#dc2626" stroke-width="2" fill="none"/>
        `;
      } else if (v === 1) {
        // Cebu 1: Ironclad Harbor Galleon Marauder — lofty ornate stern castle + full topsail & bowsprit
        emblem = "skull_bones";
        emblemY = -12;
        art = `
          <!-- Sharp iron bowsprit & fore-jib -->
          <line x1="25" y1="6" x2="44" y2="-7" stroke="#475569" stroke-width="2.4" stroke-linecap="round"/>
          <path d="M3,-34 L38,-5 L22,5 L8,2 Z" fill="rgba(30, 41, 59, 0.85)" stroke="#ef4444" stroke-width="1.2"/>
          <polygon points="33,10 44,7 34,15" fill="#991b1b" stroke="#fca5a5" stroke-width="0.9"/>
          <!-- Mast & double-tier square sails -->
          <line x1="-2" y1="12" x2="-2" y2="-40" stroke="#0f172a" stroke-width="3.2"/>
          <line x1="-24" y1="-29" x2="20" y2="-29" stroke="#334155" stroke-width="2.3"/>
          <line x1="-16" y1="-37" x2="12" y2="-37" stroke="#334155" stroke-width="1.7"/>
          <path d="M-15,-36 Q-2,-38 11,-36 L13,-29 Q-2,-31 -17,-29 Z" fill="#1e293b" stroke="#ef4444" stroke-width="1.2"/>
          <path d="M-23,-28 Q-26,-12 -22,4 L-12,1 L-3,5 L7,1 L18,4 Q23,-12 19,-28 Q-2,-31 -23,-28 Z" fill="#090d16" stroke="#ef4444" stroke-width="1.8" stroke-linejoin="round"/>
          <path d="M-2,-41 L18,-37.5 L12,-34 L18,-30.5 L-2,-32 Z" fill="#dc2626" stroke="#fecaca" stroke-width="0.8"/>
          <!-- Tall ornate stern-castle galleon hull -->
          <path d="M-36,-4 L-21,-4 L-18,7 L23,7 L36,1 Q29,18 14,20.5 L-20,20.5 Q-33,18 -36,-4 Z" fill="#0f172a" stroke="#ef4444" stroke-width="1.4" stroke-linejoin="round"/>
          <rect x="-32" y="-1" width="4" height="3.5" rx="0.7" fill="#fbbf24"/>
          <rect x="-26" y="-1" width="4" height="3.5" rx="0.7" fill="#fbbf24"/>
          <path d="M-32,9.5 Q0,12.5 32,8" stroke="#dc2626" stroke-width="2.5" fill="none"/>
          <circle cx="-13" cy="14.5" r="2.3" fill="#f97316" stroke="#fef08a" stroke-width="0.85"/>
          <circle cx="0" cy="15.2" r="2.3" fill="#f97316" stroke="#fef08a" stroke-width="0.85"/>
          <circle cx="13" cy="14.5" r="2.3" fill="#f97316" stroke="#fef08a" stroke-width="0.85"/>
        `;
      } else {
        // Cebu 2: Crimson Kraken Caravel — tentacle-scroll prow + twin angled war sails + crowned skull
        emblem = "crowned_skull";
        emblemY = -12;
        art = `
          <!-- Coiled iron kraken-tentacle prow ornament -->
          <path d="M31,4 Q43,-1 40,-9 Q36,-13 33,-8 Q32,-4 36,-4" fill="none" stroke="#f43f5e" stroke-width="2.4" stroke-linecap="round"/>
          <!-- Twin caravel masts with vertical war-striped sails -->
          <line x1="-13" y1="11" x2="-13" y2="-33" stroke="#1e293b" stroke-width="2.4"/>
          <line x1="7" y1="11" x2="7" y2="-39" stroke="#0f172a" stroke-width="3"/>
          <path d="M-26,-16 L-10,-33 L-6,3 L-18,1 L-26,4 Z" fill="#1e1b2e" stroke="#e11d48" stroke-width="1.5" stroke-linejoin="round"/>
          <path d="M-8,-28 Q-11,-11 -7,4 L3,1 L13,5 L23,2 Q27,-12 22,-29 Q7,-32 -8,-28 Z" fill="#090d16" stroke="#e11d48" stroke-width="1.75" stroke-linejoin="round"/>
          <line x1="-1" y1="-28" x2="-1" y2="2" stroke="rgba(225, 29, 72, 0.5)" stroke-width="2"/>
          <line x1="15" y1="-28" x2="15" y2="2" stroke="rgba(225, 29, 72, 0.5)" stroke-width="2"/>
          <path d="M7,-40 L25,-36.5 L19,-33 L25,-30 L7,-32 Z" fill="#e11d48" stroke="#fecaca" stroke-width="0.8"/>
          <!-- Deep curved caravel hull -->
          <path d="M-34,3 L-25,7 L24,7 L35,2 Q28,18 14,20 L-18,20 Q-31,18 -34,3 Z" fill="#0f172a" stroke="#e11d48" stroke-width="1.4" stroke-linejoin="round"/>
          <path d="M-29,10 Q0,13 30,9" stroke="#facc15" stroke-width="1.8" fill="none"/>
          <circle cx="-11" cy="15" r="2.2" fill="#f97316" stroke="#fef08a" stroke-width="0.85"/>
          <circle cx="3" cy="15.5" r="2.2" fill="#f97316" stroke="#fef08a" stroke-width="0.85"/>
          <circle cx="16" cy="14.5" r="2.2" fill="#f97316" stroke="#fef08a" stroke-width="0.85"/>
        `;
      }
    } else {
      // Mindanao (mindanao)
      if (v === 0) {
        // Mindanao 0: Shadow Vinta Corsair — dark chevron rectangular vinta sail + okir prow + outriggers
        emblem = "war_mask";
        emblemY = -13;
        art = `
          <!-- Dark swept katig outrigger -->
          <path d="M-32,17 Q0,22 33,16" fill="none" stroke="#ec4899" stroke-width="2" stroke-linecap="round"/>
          <line x1="-16" y1="12" x2="-23" y2="18" stroke="#991b1b" stroke-width="1.8"/>
          <line x1="16" y1="12" x2="23" y2="18" stroke="#991b1b" stroke-width="1.8"/>
          <!-- Tall tripod vinta mast & twin tattered sambulayang streamers -->
          <line x1="0" y1="11" x2="0" y2="-39" stroke="#1e293b" stroke-width="2.8"/>
          <line x1="-24" y1="-29" x2="24" y2="-33" stroke="#9d174d" stroke-width="2.2" stroke-linecap="round"/>
          <path d="M0,-39 L22,-36 L14,-32 L21,-29 L0,-32 Z" fill="#db2777" stroke="#fde047" stroke-width="0.75"/>
          <!-- Iconic rectangular-arched dark vinta sail with crimson/violet/gold razor chevrons -->
          <path d="M-23,-28 L23,-32 Q25,-12 22,3 L12,0 L2,4 L-9,0 L-21,3 Q-25,-12 -23,-28 Z" fill="#0d0814" stroke="#ef4444" stroke-width="1.75" stroke-linejoin="round"/>
          <path d="M-22,-22 L-11,-26 L0,-22 L11,-26 L22,-23" fill="none" stroke="#a855f7" stroke-width="2"/>
          <path d="M-22,-15 L-11,-19 L0,-15 L11,-19 L22,-16" fill="none" stroke="#ef4444" stroke-width="1.8"/>
          <path d="M-21,-3 L-10,-7 L0,-3 L10,-7 L21,-4" fill="none" stroke="#f59e0b" stroke-width="1.6"/>
          <!-- Sculpted okir-curled dark vinta hull -->
          <path d="M-36,0 Q-31,7 -17,7 L18,7 Q31,6 39,-3 Q31,17 15,19 L-17,19 Q-31,17 -36,0 Z" fill="#0f172a" stroke="#ec4899" stroke-width="1.35" stroke-linejoin="round"/>
          <path d="M-30,10 Q0,13 32,8" stroke="#dc2626" stroke-width="2.2" fill="none"/>
          <circle cx="-11" cy="14" r="2.1" fill="#f97316" stroke="#fef08a" stroke-width="0.8"/>
          <circle cx="11" cy="14" r="2.1" fill="#f97316" stroke="#fef08a" stroke-width="0.8"/>
        `;
      } else if (v === 1) {
        // Mindanao 1: Dread Lanong War-Galley — twin war towers, sweeping oars, bow lantaka cannon + kris skull
        emblem = "kris_skull";
        emblemY = -13;
        art = `
          <!-- Sweeping dark lanong war oars -->
          <g stroke="#9d174d" stroke-width="1.7" stroke-linecap="round">
            <line x1="-18" y1="15" x2="-24" y2="23"/>
            <line x1="-6" y1="16" x2="-11" y2="24"/>
            <line x1="6" y1="16" x2="2" y2="24"/>
            <line x1="18" y1="15" x2="15" y2="23"/>
          </g>
          <!-- Bow bronze-red lantaka swivel cannon -->
          <line x1="28" y1="5" x2="43" y2="0" stroke="#f59e0b" stroke-width="2.8" stroke-linecap="round"/>
          <circle cx="43.5" cy="-0.2" r="2.1" fill="#ef4444" stroke="#fef08a" stroke-width="0.8"/>
          <!-- Twin masts & angular obsidian war sails -->
          <line x1="-12" y1="10" x2="-12" y2="-34" stroke="#0f172a" stroke-width="2.6"/>
          <line x1="9" y1="10" x2="9" y2="-40" stroke="#0f172a" stroke-width="3.1"/>
          <path d="M-25,-24 L-1,-32 L-2,3 L-14,1 L-24,3 Z" fill="#181024" stroke="#a855f7" stroke-width="1.5" stroke-linejoin="round"/>
          <path d="M-4,-28 L25,-36 L22,4 L10,1 L-2,4 Z" fill="#090d16" stroke="#ef4444" stroke-width="1.8" stroke-linejoin="round"/>
          <path d="M-2,-23 L23,-30" stroke="#fbbf24" stroke-width="1.4"/>
          <path d="M9,-40 L27,-37 L20,-33 L27,-30 L9,-33 Z" fill="#dc2626" stroke="#fde047" stroke-width="0.8"/>
          <!-- Armored twin-towered lanong hull -->
          <path d="M-36,0 L-25,0 L-22,7 L23,7 L27,1 L36,1 Q29,18 15,20 L-19,20 Q-32,18 -36,0 Z" fill="#0f172a" stroke="#ef4444" stroke-width="1.4" stroke-linejoin="round"/>
          <path d="M-31,10 Q0,13 31,9" stroke="#a855f7" stroke-width="2.1" fill="none"/>
          <circle cx="-12" cy="14.5" r="2.1" fill="#f97316" stroke="#fef08a" stroke-width="0.8"/>
          <circle cx="0" cy="15" r="2.1" fill="#f97316" stroke="#fef08a" stroke-width="0.8"/>
          <circle cx="12" cy="14.5" r="2.1" fill="#f97316" stroke="#fef08a" stroke-width="0.8"/>
        `;
      } else {
        // Mindanao 2: Dark Sarimanok Marauder — flaring feathered stern crest, talon prow + raptor skull
        emblem = "raptor_skull";
        emblemY = -12;
        art = `
          <!-- Flaring crimson-violet feathered stern tail crest -->
          <path d="M-31,5 Q-42,-4 -36,-14 Q-32,-6 -26,-11 Q-28,-2 -23,5 Z" fill="#be185d" stroke="#fde047" stroke-width="1.1" stroke-linejoin="round"/>
          <!-- Razor talon-hook prow -->
          <path d="M31,4 Q43,-2 41,-10 Q36,-6 31,-3 Z" fill="#dc2626" stroke="#fde047" stroke-width="1" stroke-linejoin="round"/>
          <!-- Central mast & sweeping layered dark diamond-banded sail -->
          <line x1="0" y1="11" x2="0" y2="-40" stroke="#0f172a" stroke-width="3.2"/>
          <path d="M-23,-29 Q0,-34 23,-29" fill="none" stroke="#fde047" stroke-width="2.2"/>
          <path d="M-22,-28 Q-26,-12 -21,4 L-11,0 L0,5 L11,0 L21,4 Q26,-12 22,-28 Q0,-32 -22,-28 Z" fill="#0d0714" stroke="#db2777" stroke-width="1.8" stroke-linejoin="round"/>
          <polygon points="-14,-18 -8,-23 -2,-18 -8,-13" fill="rgba(219, 39, 119, 0.55)" stroke="#fde047" stroke-width="0.8"/>
          <polygon points="2,-18 8,-23 14,-18 8,-13" fill="rgba(168, 85, 247, 0.55)" stroke="#fde047" stroke-width="0.8"/>
          <path d="M0,-41 L21,-37.5 L15,-34 L21,-30.5 L0,-32.5 Z" fill="#be185d" stroke="#fde047" stroke-width="0.85"/>
          <!-- Sculpted dark marauder hull -->
          <path d="M-34,3 L-25,7 L24,7 L35,2 Q28,18 14,20.5 L-18,20.5 Q-31,18 -34,3 Z" fill="#0f172a" stroke="#db2777" stroke-width="1.4" stroke-linejoin="round"/>
          <path d="M-29,10 Q0,13 30,9" stroke="#f59e0b" stroke-width="2" fill="none"/>
          <circle cx="-13" cy="14.5" r="2.2" fill="#f97316" stroke="#fef08a" stroke-width="0.85"/>
          <circle cx="0" cy="15.2" r="2.2" fill="#f97316" stroke="#fef08a" stroke-width="0.85"/>
          <circle cx="13" cy="14.5" r="2.2" fill="#f97316" stroke="#fef08a" stroke-width="0.85"/>
        `;
      }
    }

    return `<g transform="scale(${flip}, 1)">${smokeHtml}${art}</g>${renderPirateEmblemSvg(emblem, emblemY)}`;
  }

  function renderReviewBoatBodySvg(island, flip, accent) {
    const islandId = (island && island.id) || "cebu";
    let art = "";

    if (islandId === "bohol") {
      // Bohol: Loboc Baroto & Woven Buri-Palm Outrigger
      art = `
        <!-- Graceful bamboo katig outrigger -->
        <line x1="-15" y1="13" x2="-23" y2="19" stroke="#fde68a" stroke-width="1.6" stroke-linecap="round"/>
        <line x1="15" y1="13" x2="23" y2="19" stroke="#fde68a" stroke-width="1.6" stroke-linecap="round"/>
        <path d="M-29,18 Q0,23 30,17" fill="none" stroke="#fef3c7" stroke-width="2.1" stroke-linecap="round"/>
        <!-- Curved bamboo mast & woven buri crab-claw sail -->
        <path d="M-3,12 Q-5,-14 3,-36" fill="none" stroke="#fef3c7" stroke-width="2.4" stroke-linecap="round"/>
        <path d="M-21,-22 Q0,-33 22,-31 Q23,-11 19,5 Q0,2 -19,6 Q-22,-9 -21,-22 Z" fill="rgba(254, 249, 231, 0.96)" stroke="#a7f3d0" stroke-width="1.4" stroke-linejoin="round"/>
        <!-- Subtle emerald & amber woven palm diamond band -->
        <path d="M-20,-10 L-12,-14 L-4,-10 L4,-14 L12,-10 L19,-13" fill="none" stroke="#10b981" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M-19,-2 Q0,-5 19,-3" fill="none" stroke="#f59e0b" stroke-width="1.6" stroke-linecap="round"/>
        <!-- Emerald pennant -->
        <path d="M3,-36 L17,-32.5 L3,-29 Z" fill="#10b981" stroke="#ffffff" stroke-width="0.75"/>
        <!-- Pointed baroto dugout hull with warm glowing prow lantern -->
        <path d="M-32,3 Q-24,8 -13,8 L15,8 Q25,8 34,1 Q26,18 12,19.5 L-15,19.5 Q-27,18 -32,3 Z" fill="#114b3f" stroke="#a7f3d0" stroke-width="1.35" stroke-linejoin="round"/>
        <path d="M-27,11.5 Q0,14 28,10.5" stroke="#34d399" stroke-width="1.9" fill="none" stroke-linecap="round"/>
        <circle cx="31" cy="4.5" r="2.3" fill="#fef08a" stroke="#f59e0b" stroke-width="0.85"/>
      `;
    } else if (islandId === "leyte") {
      // Leyte: Pintados Balangay Voyaging Boat
      art = `
        <!-- Ornate curved balangay stern & prow finials -->
        <path d="M-32,2 Q-36,-7 -28,-6 Q-28,1 -25,8" fill="none" stroke="#fbbf24" stroke-width="2" stroke-linecap="round"/>
        <path d="M32,1 Q37,-8 29,-7 Q29,1 26,8" fill="none" stroke="#38bdf8" stroke-width="2" stroke-linecap="round"/>
        <!-- Mast, yardarm & billowing square voyaging sail -->
        <line x1="0" y1="11" x2="0" y2="-37" stroke="#e2e8f0" stroke-width="2.4" stroke-linecap="round"/>
        <line x1="-22" y1="-27" x2="22" y2="-27" stroke="#fde68a" stroke-width="2" stroke-linecap="round"/>
        <path d="M-21,-26 Q-24,-10 -20,6 Q0,3 20,6 Q24,-10 21,-26 Q0,-29 -21,-26 Z" fill="rgba(255, 253, 245, 0.96)" stroke="#bae6fd" stroke-width="1.35" stroke-linejoin="round"/>
        <!-- Pintados sky-blue & gold geometric wave trim -->
        <path d="M-20,-20 L-12,-23 L-4,-20 L4,-23 L12,-20 L20,-23" fill="none" stroke="#0ea5e9" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M-19,0 L-11,-3 L-3,0 L5,-3 L13,0 L19,-2" fill="none" stroke="#f59e0b" stroke-width="1.7" stroke-linejoin="round"/>
        <!-- Twin sky-and-gold streamers -->
        <path d="M0,-37 L16,-34 L11,-31.5 L16,-29 L0,-30.5 Z" fill="#0ea5e9" stroke="#ffffff" stroke-width="0.7"/>
        <!-- Plank-built indigo balangay hull with golden trim -->
        <path d="M-31,4 Q-23,8 -12,8 L12,8 Q23,8 32,3 Q26,18 13,20 L-13,20 Q-26,18 -31,4 Z" fill="#0c3a5e" stroke="#bae6fd" stroke-width="1.35" stroke-linejoin="round"/>
        <path d="M-26,12 Q0,14.5 26,12" stroke="#fbbf24" stroke-width="1.8" fill="none" stroke-linecap="round"/>
        <circle cx="-11" cy="16" r="1.4" fill="#bae6fd"/>
        <circle cx="0" cy="16.4" r="1.4" fill="#bae6fd"/>
        <circle cx="11" cy="16" r="1.4" fill="#bae6fd"/>
      `;
    } else if (islandId === "negros") {
      // Negros: Negrense Paraw Twin-Sail Clipper
      art = `
        <!-- Graceful bamboo paraw outrigger -->
        <line x1="-14" y1="13" x2="-21" y2="18.5" stroke="#fed7aa" stroke-width="1.5"/>
        <line x1="14" y1="13" x2="21" y2="18.5" stroke="#fed7aa" stroke-width="1.5"/>
        <path d="M-28,18 Q0,22.5 29,17" fill="none" stroke="#fef3c7" stroke-width="2" stroke-linecap="round"/>
        <!-- Soaring raked mast & twin luminous paraw sails -->
        <line x1="-1" y1="11" x2="5" y2="-37" stroke="#f1f5f9" stroke-width="2.3" stroke-linecap="round"/>
        <!-- Main sweeping lateen sail -->
        <path d="M4,-35 Q-18,-20 -25,6 Q-10,3 3,6 Z" fill="rgba(255, 250, 240, 0.96)" stroke="#fde68a" stroke-width="1.35" stroke-linejoin="round"/>
        <!-- Forward jib sail -->
        <path d="M6,-33 Q20,-16 27,5 Q15,3 6,6 Z" fill="rgba(254, 243, 199, 0.90)" stroke="#ffffff" stroke-width="1.25" stroke-linejoin="round"/>
        <!-- Festive sunburst amber & coral diagonal stripes -->
        <path d="M-20,-5 L2,-14" stroke="#f97316" stroke-width="2.4" stroke-linecap="round"/>
        <path d="M-22,1 L2,-7" stroke="#f59e0b" stroke-width="1.8" stroke-linecap="round"/>
        <path d="M7,-11 L21,-6" stroke="#fb923c" stroke-width="1.9" stroke-linecap="round"/>
        <!-- Sunburst ribbon pennant -->
        <path d="M5,-37 L19,-34 L12,-31 L5,-31 Z" fill="#f97316" stroke="#ffffff" stroke-width="0.7"/>
        <!-- Sleek racing paraw hull -->
        <path d="M-31,7 L24,7 L36,0 Q28,17 12,19 L-16,19 Q-27,17 -31,7 Z" fill="#1e3a5f" stroke="#fed7aa" stroke-width="1.35" stroke-linejoin="round"/>
        <path d="M-26,11.5 Q0,13.5 30,8.5" stroke="#fbbf24" stroke-width="1.9" fill="none" stroke-linecap="round"/>
      `;
    } else if (islandId === "cebu") {
      // Cebu: Sinulog Royal Karakoa Galleon
      art = `
        <!-- Slender mast, yardarms & double-tier Sinulog sails -->
        <line x1="-1" y1="11" x2="-1" y2="-38" stroke="#fef3c7" stroke-width="2.4" stroke-linecap="round"/>
        <line x1="-1" y1="-32" x2="29" y2="5" stroke="rgba(254, 240, 138, 0.65)" stroke-width="1.1"/>
        <!-- Fore bowsprit -->
        <line x1="23" y1="6" x2="36" y2="-2" stroke="#fde68a" stroke-width="1.9" stroke-linecap="round"/>
        <!-- Crisp topsail -->
        <path d="M-13,-34 Q-1,-36 11,-34 L13,-27 Q-1,-29 -15,-27 Z" fill="rgba(255, 251, 235, 0.94)" stroke="#fecdd3" stroke-width="1.15"/>
        <!-- Billowing royal mainsail -->
        <path d="M-21,-26 Q-24,-10 -20,6 Q-1,3 18,6 Q22,-10 19,-26 Q-1,-29 -21,-26 Z" fill="rgba(255, 255, 255, 0.97)" stroke="#fecdd3" stroke-width="1.35" stroke-linejoin="round"/>
        <!-- Sinulog rose-crimson & golden sun crest bands -->
        <path d="M-20,-20 Q-1,-23 18,-20" stroke="#e11d48" stroke-width="2.2" fill="none"/>
        <path d="M-19,0 Q-1,-3 17,0" stroke="#facc15" stroke-width="2.1" fill="none"/>
        <circle cx="-1" cy="-10" r="4.5" fill="rgba(250, 204, 21, 0.28)" stroke="#f59e0b" stroke-width="1.1"/>
        <!-- Royal crimson-gold masthead swallowtail -->
        <path d="M-1,-38 L16,-35 L11,-32.5 L16,-30 L-1,-31.5 Z" fill="#e11d48" stroke="#fde047" stroke-width="0.75"/>
        <!-- Elevated royal galleon/karakoa hull with golden stern castle -->
        <path d="M-33,1 L-21,1 L-18,7 L23,7 L33,2 Q26,18 12,20 L-18,20 Q-30,18 -33,1 Z" fill="#2c1230" stroke="#fde68a" stroke-width="1.35" stroke-linejoin="round"/>
        <rect x="-29" y="3.5" width="4.5" height="3" rx="0.7" fill="#fde047"/>
        <path d="M-29,11 Q0,13.5 29,9.5" stroke="#fb7185" stroke-width="2" fill="none" stroke-linecap="round"/>
      `;
    } else {
      // Mindanao: Iconic Twin-Outrigger Mindanao Vinta (Lepa-Lepa) with Rainbow Geometric Sail
      art = `
        <!-- Sweeping bamboo katig outrigger -->
        <line x1="-15" y1="13" x2="-22" y2="18.5" stroke="#f5d0fe" stroke-width="1.5"/>
        <line x1="15" y1="13" x2="22" y2="18.5" stroke="#f5d0fe" stroke-width="1.5"/>
        <path d="M-29,18 Q0,23 30,17" fill="none" stroke="#fdf4ff" stroke-width="2" stroke-linecap="round"/>
        <!-- Mast, angled yardarm & festive sambulayang streamers -->
        <line x1="0" y1="11" x2="0" y2="-38" stroke="#fdf4ff" stroke-width="2.3" stroke-linecap="round"/>
        <line x1="-22" y1="-27" x2="22" y2="-31" stroke="#fde047" stroke-width="2" stroke-linecap="round"/>
        <path d="M0,-38 L17,-35 L11,-32 L17,-29.5 L0,-31.5 Z" fill="#ec4899" stroke="#fde047" stroke-width="0.75"/>
        <!-- Iconic rectangular-arched Vinta rainbow geometric sail -->
        <path d="M-21,-26 L21,-30 Q23,-11 20,5 Q0,2 -20,5 Q-23,-11 -21,-26 Z" fill="#ffffff" stroke="#f5d0fe" stroke-width="1.35" stroke-linejoin="round"/>
        <!-- Vivid Mindanao Vinta horizontal rainbow & diamond stripes -->
        <path d="M-20,-22 L20,-25.5" stroke="#ec4899" stroke-width="3.2"/>
        <path d="M-21,-16.5 L21,-19.5" stroke="#f59e0b" stroke-width="3"/>
        <path d="M-21,-11 L21,-13.5" stroke="#14b8a6" stroke-width="3"/>
        <path d="M-21,-5.5 L20,-7.5" stroke="#a855f7" stroke-width="3"/>
        <path d="M-19,-0.5 L19,-2" stroke="#f43f5e" stroke-width="2.6"/>
        <!-- Sculpted Okir-curled Mindanao Vinta hull -->
        <path d="M-33,2 Q-25,8 -13,8 L15,8 Q26,7 35,0 Q27,18 13,19.5 L-15,19.5 Q-28,18 -33,2 Z" fill="#2e1042" stroke="#f5d0fe" stroke-width="1.35" stroke-linejoin="round"/>
        <path d="M-28,11.5 Q0,14 29,10" stroke="#f472b6" stroke-width="1.9" fill="none" stroke-linecap="round"/>
        <circle cx="-12" cy="15.2" r="1.4" fill="#fde047"/>
        <circle cx="0" cy="15.8" r="1.4" fill="#fde047"/>
        <circle cx="12" cy="15.2" r="1.4" fill="#fde047"/>
      `;
    }

    return `<g transform="scale(${flip}, 1)">${art}</g>`;
  }

  function renderPirateRecoveryTorchSvg(islandId, slotIdx, flip) {
    const glowId = `pirateTorchGlow_${islandId}_${slotIdx}`;
    const side = flip < 0 ? -1 : 1;
    const tx = side * 30;
    const ty = -14;
    const tilt = side * 12;

    return `
      <g class="arch-pirate-recovery-torch" transform="translate(${tx}, ${ty})" pointer-events="none">
        <defs>
          <radialGradient id="${glowId}" cx="50%" cy="46%" r="50%">
            <stop offset="0%" stop-color="#fef9c3" stop-opacity="0.96"/>
            <stop offset="35%" stop-color="#fde047" stop-opacity="0.72"/>
            <stop offset="70%" stop-color="#f97316" stop-opacity="0.30"/>
            <stop offset="100%" stop-color="#f97316" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <!-- Bright warm golden torchlight aura -->
        <circle cx="0" cy="-12" r="24" fill="url(#${glowId})" class="arch-torch-halo"/>
        <g transform="rotate(${tilt})">
          <!-- Carved dark-wood & brass maritime torch sconce -->
          <path d="M-2.8,2 L2.8,2 L1.7,17.5 C1.5,18.7 -1.5,18.7 -1.7,17.5 Z" fill="#7c2d12" stroke="#451a03" stroke-width="1.1" stroke-linejoin="round"/>
          <line x1="-2.1" y1="7.5" x2="2.1" y2="7.5" stroke="#fbbf24" stroke-width="1.4" stroke-linecap="round"/>
          <line x1="-1.8" y1="12.5" x2="1.8" y2="12.5" stroke="#d97706" stroke-width="1.2" stroke-linecap="round"/>
          <!-- Flared iron & brass brazier cup -->
          <path d="M-6.4,-4.5 L6.4,-4.5 L4.2,2.4 L-4.2,2.4 Z" fill="#b45309" stroke="#fef08a" stroke-width="1.1" stroke-linejoin="round"/>
          <rect x="-6.8" y="-5.6" width="13.6" height="2.4" rx="1.1" fill="#f59e0b" stroke="#78350f" stroke-width="0.85"/>
          <!-- Layered luminous animated torch flame -->
          <g class="arch-torch-flame">
            <path d="M0,-26.5 C5.4,-20.5 8.8,-14.8 7.5,-8.5 C6.5,-4.4 3.4,-3.2 0,-3.2 C-3.4,-3.2 -6.5,-4.4 -7.5,-8.5 C-8.8,-14.8 -5.4,-20.5 0,-26.5 Z" fill="#ea580c" stroke="#fed7aa" stroke-width="0.7"/>
            <path d="M0,-22.5 C3.8,-17.8 5.9,-13.2 5.0,-8.5 C4.3,-5.4 2.3,-4.2 0,-4.2 C-2.3,-4.2 -4.3,-5.4 -5.0,-8.5 C-5.9,-13.2 -3.8,-17.8 0,-22.5 Z" fill="#facc15"/>
            <path d="M0,-17.2 C2.1,-14.0 3.1,-10.8 2.5,-7.8 C2.0,-5.9 1.1,-5.0 0,-5.0 C-1.1,-5.0 -2.0,-5.9 -2.5,-7.8 C-3.1,-10.8 -2.1,-14.0 0,-17.2 Z" fill="#fefce8"/>
          </g>
          <!-- Gentle rising golden embers -->
          <circle cx="-3.5" cy="-21" r="1.5" fill="#fef08a" class="arch-torch-spark" style="--spark-dx: -3px; animation-delay: 0s;"/>
          <circle cx="3.8" cy="-19" r="1.3" fill="#fde047" class="arch-torch-spark" style="--spark-dx: 4px; animation-delay: 0.72s;"/>
          <circle cx="0.5" cy="-24" r="1.15" fill="#ffffff" class="arch-torch-spark" style="--spark-dx: 1.5px; animation-delay: 1.25s;"/>
        </g>
      </g>
    `;
  }

  function renderCulturalShipSvg(island, ship, dockPos, totalIslandDueCount) {
    const culture = island.shipCulture;
    const accent = (island.oceanTheme && island.oceanTheme.accent) || "#38bdf8";
    const x = dockPos.x;
    const y = dockPos.y;
    const flip = dockPos.dir < 0 ? -1 : 1;
    const delay = ship.delay || "0s";
    const isDueShip = Boolean(ship.isDueShip);
    const shipScale = getShipScaleForIsland(island);

    if (isDueShip) {
      const shipDue = Number.isFinite(ship.shipDueCount) ? ship.shipDueCount : totalIslandDueCount;
      const shipCapacity = Number.isFinite(ship.shipCapacity) && ship.shipCapacity > 0
        ? ship.shipCapacity
        : PIRATE_WORDS_PER_SHIP;
      const hpRatio = Math.max(0, Math.min(1, shipDue / shipCapacity));
      const hpBarW = 54;
      const hpBarH = 9;
      const hpFillW = hpRatio > 0 ? Math.max(4.5, hpBarW * hpRatio) : 0;
      const slotIdx = Number.isFinite(ship.slotIdx) ? ship.slotIdx : 0;
      const shipIdAttr = ship.shipId ? ` data-pirate-ship-id="${escapeHtml(ship.shipId)}"` : "";
      const hpGradId = `pirateHpGrad_${island.id}_${slotIdx}`;
      const hpClipId = `pirateHpClip_${island.id}_${slotIdx}`;
      const hasRecoveryTorch = Boolean(ship.hasRecoveryTorch);
      const isSecondStepTarget = Boolean(ship.isSecondStepTarget);
      const torchAttr = hasRecoveryTorch ? ` data-recovery-torch="true"` : "";

      const ariaText = hasRecoveryTorch
        ? `Inspect Streak Recovery Torch pirate ship threatening ${escapeHtml(island.name)}: ${shipDue} of ${shipCapacity} HP remaining. Sink this ship to capture the torch.`
        : isSecondStepTarget
          ? `Inspect pirate ship threatening ${escapeHtml(island.name)}: ${shipDue} of ${shipCapacity} HP remaining. Step 2 of 2: sink to restore your streak.`
          : `Inspect pirate ship threatening ${escapeHtml(island.name)}: ${shipDue} of ${shipCapacity} HP remaining`;

      const ctaFill = hasRecoveryTorch
        ? "rgba(180, 83, 9, 0.96)"
        : isSecondStepTarget
          ? "rgba(194, 65, 12, 0.96)"
          : "rgba(153, 27, 27, 0.94)";
      const ctaStroke = (hasRecoveryTorch || isSecondStepTarget) ? "#fde047" : "#fca5a5";
      const ctaTextFill = (hasRecoveryTorch || isSecondStepTarget) ? "#fefce8" : "#fef2f2";
      const ctaLabel = hasRecoveryTorch
        ? "🔥 RECOVER!"
        : isSecondStepTarget
          ? "🔥 STEP 2/2!"
          : "⚔ DEFEND!";

      // Crimson siege trajectory arc from pirate bow to nearest island shoreline
      let siegeArcHtml = "";
      if (Number.isFinite(dockPos.aimX) && Number.isFinite(dockPos.aimY)) {
        const bowX = x + flip * 24 * shipScale;
        const bowY = y - 2 * shipScale;
        const ax = dockPos.aimX;
        const ay = dockPos.aimY;
        const midX = (bowX + ax) / 2;
        const midY = Math.min(bowY, ay) - 18;
        siegeArcHtml = `
          <g class="arch-pirate-siege" pointer-events="none">
            <path d="M ${bowX.toFixed(1)},${bowY.toFixed(1)} Q ${midX.toFixed(1)},${midY.toFixed(1)} ${ax.toFixed(1)},${ay.toFixed(1)}"
                  fill="none" stroke="rgba(239, 68, 68, 0.72)" stroke-width="1.8" stroke-dasharray="5 5" stroke-linecap="round"
                  class="arch-pirate-aim"/>
            <g transform="translate(${ax.toFixed(1)}, ${ay.toFixed(1)})">
              <circle r="7.5" fill="rgba(220, 38, 38, 0.22)" stroke="rgba(248, 113, 113, 0.9)" stroke-width="1.3" class="arch-pirate-impact"/>
              <circle r="2.6" fill="#ef4444" stroke="#fef2f2" stroke-width="0.9"/>
            </g>
          </g>
        `;
      }

      return `
        ${siegeArcHtml}
        <g class="arch-ship-btn cursor-pointer" data-ship-tab="review" data-ship-kind="due" data-ship-island="${island.id}" data-pirate-slot="${slotIdx}"${shipIdAttr}${torchAttr} role="button" tabindex="0" aria-label="${ariaText}" transform="translate(${x}, ${y}) scale(${shipScale})">
          <defs>
            <linearGradient id="${hpGradId}" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stop-color="#dc2626"/>
              <stop offset="55%" stop-color="#f43f5e"/>
              <stop offset="100%" stop-color="#f59e0b"/>
            </linearGradient>
            <clipPath id="${hpClipId}">
              <rect x="${(-hpBarW / 2).toFixed(1)}" y="${(-hpBarH / 2).toFixed(1)}" width="${hpBarW}" height="${hpBarH}" rx="${(hpBarH / 2).toFixed(1)}"/>
            </clipPath>
          </defs>
          <g class="arch-pirate-prowl" style="animation-delay: ${delay}">
            ${hasRecoveryTorch ? `<circle cx="0" cy="-6" r="52" fill="rgba(251, 191, 36, 0.14)" stroke="rgba(253, 224, 71, 0.92)" stroke-width="2.1" stroke-dasharray="8 4" class="arch-torch-halo" pointer-events="none"/>` : ""}
            <!-- Pulsing crimson threat aura & side target reticle ticks -->
            <circle cx="0" cy="-6" r="46" fill="rgba(220, 38, 38, 0.20)" stroke="rgba(248, 113, 113, 0.88)" stroke-width="1.9" stroke-dasharray="7 5" class="arch-pirate-aura" pointer-events="none"/>
            <g stroke="${hasRecoveryTorch ? "rgba(254, 240, 138, 0.95)" : "rgba(254, 202, 202, 0.85)"}" stroke-width="1.5" stroke-linecap="round" pointer-events="none">
              <line x1="-49" y1="-6" x2="-42" y2="-6"/>
              <line x1="42" y1="-6" x2="49" y2="-6"/>
            </g>
            <!-- Dark turbulent crimson-tinted wake -->
            <ellipse cx="0" cy="22" rx="35" ry="6.8" fill="rgba(127, 29, 29, 0.36)" class="arch-wake-pulse"/>
            <path d="M-27,23 Q-10,26.5 0,23.5 Q12,21 27,23.5" stroke="rgba(252, 165, 165, 0.6)" stroke-width="1.5" fill="none" stroke-linecap="round"/>
            <circle cx="0" cy="-6" r="52" fill="transparent"/>
            ${renderPirateVesselBodySvg(island, slotIdx, flip, true)}
            ${hasRecoveryTorch ? renderPirateRecoveryTorchSvg(island.id, slotIdx, flip) : ""}
            <!-- Compact Pirate Ship HP Bar -->
            <g transform="translate(0, -49)" pointer-events="none">
              <rect x="${(-hpBarW / 2 - 1.5).toFixed(1)}" y="${(-hpBarH / 2 - 1.5).toFixed(1)}" width="${(hpBarW + 3).toFixed(1)}" height="${(hpBarH + 3).toFixed(1)}" rx="${((hpBarH + 3) / 2).toFixed(1)}" fill="rgba(15, 6, 10, 0.92)" stroke="${hasRecoveryTorch ? "#fde047" : "#fca5a5"}" stroke-width="1.25"/>
              <g clip-path="url(#${hpClipId})">
                <rect x="${(-hpBarW / 2).toFixed(1)}" y="${(-hpBarH / 2).toFixed(1)}" width="${hpBarW}" height="${hpBarH}" fill="rgba(69, 10, 18, 0.72)"/>
                ${hpFillW > 0 ? `<rect x="${(-hpBarW / 2).toFixed(1)}" y="${(-hpBarH / 2).toFixed(1)}" width="${hpFillW.toFixed(1)}" height="${hpBarH}" fill="url(#${hpGradId})"/>
                <rect x="${(-hpBarW / 2).toFixed(1)}" y="${(-hpBarH / 2).toFixed(1)}" width="${hpFillW.toFixed(1)}" height="${(hpBarH * 0.4).toFixed(1)}" fill="rgba(255, 255, 255, 0.24)"/>` : ""}
              </g>
            </g>
            <!-- Urgent Threat / Streak Recovery Call-to-Action Pill -->
            <g transform="translate(0, 36)">
              <rect x="-48" y="-11" width="96" height="22" rx="11" fill="${ctaFill}" stroke="${ctaStroke}" stroke-width="${hasRecoveryTorch ? "1.6" : "1.35"}"/>
              <text text-anchor="middle" y="3.4" fill="${ctaTextFill}" font-size="9.6" font-weight="900" letter-spacing="0.03em" font-family="Plus Jakarta Sans, sans-serif">${ctaLabel}</text>
            </g>
          </g>
        </g>
      `;
    }

    // Culturally Distinct On-Demand Review Vessel for this island
    const culturalBoatArt = renderReviewBoatBodySvg(island, flip, accent);

    return `
      <g class="arch-ship-btn cursor-pointer" data-ship-tab="review" data-ship-kind="ondemand" data-ship-island="${island.id}" role="button" tabindex="0" aria-label="Review ${escapeHtml(island.name)} words on demand (${escapeHtml(culture.name)})" transform="translate(${x}, ${y}) scale(${shipScale})">
        <g class="arch-ship-bob" style="animation-delay: ${delay}">
          <!-- Delicate ocean sheen ripple under hull -->
          <ellipse cx="0" cy="22" rx="30" ry="5.5" fill="rgba(186, 230, 253, 0.22)" class="arch-wake-pulse"/>
          <path d="M-22,23 Q-8,25.5 0,23.5 Q10,21.5 22,23.5" stroke="rgba(224, 242, 254, 0.52)" stroke-width="1.3" fill="none" stroke-linecap="round"/>
          <circle cx="0" cy="-4" r="44" fill="transparent"/>
          ${culturalBoatArt}
          <!-- Compact frosted-glass review emblem positioned cleanly off the sail -->
          <g transform="translate(24, -27)">
            <circle r="9.5" fill="rgba(8, 38, 66, 0.90)" stroke="rgba(186, 230, 253, 0.92)" stroke-width="1.4"/>
            <g transform="scale(0.74)">${renderSailSymbolSvg("repeat", "#ffffff")}</g>
          </g>
          <!-- Sleek Liquid-Glass Label Pill -->
          <g transform="translate(0, 35)">
            <rect x="-36" y="-10" width="72" height="20" rx="10" fill="rgba(8, 36, 64, 0.78)" stroke="rgba(186, 230, 253, 0.62)" stroke-width="1.15"/>
            <text text-anchor="middle" y="3.3" fill="#f0f9ff" font-size="10.2" font-weight="800" letter-spacing="0.02em" font-family="Plus Jakarta Sans, sans-serif">${escapeHtml(ship.label)}</text>
          </g>
        </g>
      </g>
    `;
  }

  function renderSinkingPirateShipSvg(island, dockPos, slotIdx) {
    const x = dockPos.x;
    const y = dockPos.y;
    const flip = dockPos.dir < 0 ? -1 : 1;
    const shipScale = getShipScaleForIsland(island);
    const waterClipId = `pirateSinkClip_${island.id}_${slotIdx}`;

    return `
      <g class="arch-ship-sinking" data-sunk-ship="${slotIdx}" pointer-events="none" transform="translate(${x}, ${y}) scale(${shipScale})">
        <defs>
          <clipPath id="${waterClipId}">
            <rect x="-65" y="-65" width="130" height="87"/>
          </clipPath>
        </defs>
        <!-- Expanding sea splash rings at waterline -->
        <ellipse cx="0" cy="21" rx="34" ry="8" fill="none" stroke="rgba(224, 242, 254, 0.92)" stroke-width="2.4" class="arch-sink-splash"/>
        <ellipse cx="0" cy="21" rx="22" ry="5.5" fill="none" stroke="rgba(125, 211, 252, 0.85)" stroke-width="1.8" class="arch-sink-splash" style="animation-delay: 0.45s"/>
        <!-- Ship submerging cleanly beneath the ocean waterline -->
        <g clip-path="url(#${waterClipId})">
          <g class="arch-sink-hull">
            ${renderPirateVesselBodySvg(island, slotIdx, flip, false)}
          </g>
        </g>
        <!-- Impact burst flash -->
        <g class="arch-sink-flash">
          <circle cx="0" cy="4" r="24" fill="rgba(251, 191, 36, 0.72)"/>
          <polygon points="0,-24 6,-7 23,-9 10,3 19,19 2,11 -12,21 -8,4 -23,-6 -6,-7" fill="#fef08a" stroke="#ef4444" stroke-width="1.4" stroke-linejoin="round"/>
        </g>
        <!-- Rising sea bubbles from sunken wreck -->
        <circle cx="-12" cy="18" r="3.4" fill="rgba(224, 242, 254, 0.85)" class="arch-sink-bubble" style="animation-delay: 0.55s"/>
        <circle cx="6" cy="16" r="4.2" fill="rgba(186, 230, 253, 0.85)" class="arch-sink-bubble" style="animation-delay: 0.78s"/>
        <circle cx="16" cy="19" r="2.8" fill="rgba(224, 242, 254, 0.82)" class="arch-sink-bubble" style="animation-delay: 1.02s"/>
        <circle cx="-4" cy="17" r="3.1" fill="rgba(186, 230, 253, 0.82)" class="arch-sink-bubble" style="animation-delay: 1.24s"/>
        <!-- Celebratory floating accomplishment badge -->
        <g class="arch-sink-banner" transform="translate(0, -18)">
          <rect x="-54" y="-12" width="108" height="24" rx="12" fill="rgba(6, 78, 59, 0.94)" stroke="#fde047" stroke-width="1.6"/>
          <text text-anchor="middle" y="3.8" fill="#fef9c3" font-size="10.2" font-weight="900" letter-spacing="0.02em" font-family="Plus Jakarta Sans, sans-serif">☠ PIRATE SUNK!</text>
        </g>
      </g>
    `;
  }

  function syncPirateFleetAndAnimateSinking(island) {
    if (!island) return;
    const isOverviewVisible =
      document.body.classList.contains("on-learn-map") && zoomedUnitId === null;
    if (!isOverviewVisible) return;

    const docks = REVIEW_SHIPS_BY_ISLAND[island.id] || { pirates: [] };
    const pirateSlots = docks.pirates || [];
    const islandDueCount = cb && cb.getDueCount ? cb.getDueCount(island.id) : 0;
    const pirateFleet = cb && typeof cb.getPirateShips === "function" ? cb.getPirateShips(island.id) : null;
    const currentLogical = Array.isArray(pirateFleet) ? pirateFleet.length : getPirateCountForDue(islandDueCount);
    const currentVisual = Math.min(pirateSlots.length, currentLogical);

    const prev = lastSeenPirateFleet[island.id];
    const hasAnySrs = Boolean(cb && cb.getState && Object.keys((cb.getState().srs) || {}).length > 0);
    if (hasAnySrs && prev && Number.isFinite(prev.logicalCount) && currentLogical < prev.logicalCount) {
      const sinkLayer = document.getElementById("archipelagoSinkingShipsLayer");
      if (sinkLayer && pirateSlots.length) {
        const sunkIndices = [];
        if (currentVisual < prev.visualCount) {
          for (let i = currentVisual; i < prev.visualCount && i < pirateSlots.length; i++) {
            sunkIndices.push(i);
          }
        } else {
          sunkIndices.push(pirateSlots.length - 1);
        }
        sinkLayer.innerHTML = sunkIndices
          .map((idx) => renderSinkingPirateShipSvg(island, pirateSlots[idx], idx))
          .join("");
        sinkLayer.style.display = "";

        if (window.SugboFX) {
          if (typeof window.SugboFX.pirateSink === "function") {
            window.SugboFX.pirateSink();
          } else if (typeof window.SugboFX.splash === "function") {
            window.SugboFX.splash();
          }
          if (typeof window.SugboFX.confetti === "function") {
            window.SugboFX.confetti(48);
          }
        }
        const defeatedNum = prev.logicalCount - currentLogical;
        if (cb && typeof cb.showToast === "function") {
          cb.showToast(
            defeatedNum === 1
              ? `Pirate ship sunk off ${island.name}!`
              : `${defeatedNum} pirate ships sunk off ${island.name}!`
          );
        }

        if (pirateSinkCleanupTimer) clearTimeout(pirateSinkCleanupTimer);
        pirateSinkCleanupTimer = setTimeout(() => {
          const el = document.getElementById("archipelagoSinkingShipsLayer");
          if (el) el.innerHTML = "";
          pirateSinkCleanupTimer = null;
        }, 2650);
      }
    }

    lastSeenPirateFleet[island.id] = {
      logicalCount: currentLogical,
      visualCount: currentVisual,
    };
    saveLastSeenPirateFleet();
  }

  // ===========================================================================
  // MINIATURE CULTURAL LANDMARK SVG ICONS
  // ===========================================================================
  function renderLandmarkGlyph(icon) {
    switch (icon) {
      case "hills":
        return `
          <path d="M-10,6 Q-5,-6 0,6 Z" fill="#92400e"/>
          <path d="M-2,6 Q4,-8 10,6 Z" fill="#b45309"/>
          <path d="M-6,7 Q0,-4 6,7 Z" fill="#d97706"/>
        `;
      case "tarsier":
        return `
          <circle cx="0" cy="1" r="7.5" fill="#a16207"/>
          <circle cx="-3.2" cy="0" r="3" fill="#fef9c3"/>
          <circle cx="3.2" cy="0" r="3" fill="#fef9c3"/>
          <circle cx="-3.2" cy="0" r="1.5" fill="#1e293b"/>
          <circle cx="3.2" cy="0" r="1.5" fill="#1e293b"/>
        `;
      case "monument":
        return `
          <rect x="-7" y="4" width="14" height="3.5" rx="1" fill="#b45309"/>
          <path d="M-4,4 L-2,-6 L2,-6 L4,4 Z" fill="#f59e0b"/>
          <circle cx="0" cy="-7" r="2.2" fill="#fef08a"/>
        `;
      case "river":
        return `
          <path d="M-9,3 Q-4,-1 0,3 Q4,7 9,3" stroke="#38bdf8" stroke-width="2.8" fill="none" stroke-linecap="round"/>
          <path d="M-6,-2 L6,-2 L4,2 L-4,2 Z" fill="#d97706"/>
        `;
      case "bridge":
        return `
          <path d="M-10,5 L10,5" stroke="#e2e8f0" stroke-width="2.2"/>
          <path d="M-9,5 Q0,-7 9,5" stroke="#f97316" stroke-width="2.2" fill="none"/>
          <line x1="-4" y1="5" x2="-4" y2="0" stroke="#fdba74" stroke-width="1.3"/>
          <line x1="4" y1="5" x2="4" y2="0" stroke="#fdba74" stroke-width="1.3"/>
        `;
      case "lake":
        return `
          <ellipse cx="0" cy="2" rx="8.5" ry="5" fill="#0284c7" stroke="#bae6fd" stroke-width="1.5"/>
          <path d="M-4,2 Q0,0 4,2" stroke="#e0f2fe" stroke-width="1.3" fill="none"/>
        `;
      case "palm":
        return `
          <path d="M-1,7 Q0,1 2,-4" stroke="#92400e" stroke-width="2.2" fill="none"/>
          <path d="M2,-4 Q-4,-8 -8,-4 M2,-4 Q6,-9 9,-4 M2,-4 Q0,-10 5,-8" stroke="#16a34a" stroke-width="2" fill="none" stroke-linecap="round"/>
        `;
      case "drum":
        return `
          <rect x="-6" y="-5" width="12" height="11" rx="2.5" fill="#dc2626" stroke="#fde047" stroke-width="1.4"/>
          <path d="M-5,-2 L0,4 L5,-2" stroke="#fde047" stroke-width="1.5" fill="none"/>
        `;
      case "volcano":
        return `
          <path d="M-9,7 L-3,-5 L3,-5 L9,7 Z" fill="#57534e"/>
          <path d="M-3,-5 L0,-2 L3,-5 Z" fill="#f97316"/>
          <circle cx="1" cy="-8" r="2.2" fill="#e2e8f0" class="arch-smoke"/>
        `;
      case "university":
        return `
          <path d="M-8,6 L8,6 L8,-1 L-8,-1 Z" fill="#fef3c7" stroke="#b45309" stroke-width="1.2"/>
          <polygon points="-9,-1 0,-7 9,-1" fill="#d97706"/>
          <rect x="-2" y="1" width="4" height="5" fill="#92400e"/>
        `;
      case "turtle":
        return `
          <ellipse cx="0" cy="1" rx="7" ry="5.5" fill="#059669" stroke="#a7f3d0" stroke-width="1.2"/>
          <circle cx="8" cy="1" r="2.2" fill="#10b981"/>
        `;
      case "dolphin":
        return `
          <path d="M-8,4 Q-2,-7 8,1 Q2,1 -2,6 Z" fill="#0284c7" stroke="#bae6fd" stroke-width="1.2"/>
        `;
      case "cross":
        return `
          <rect x="-2" y="-8" width="4" height="16" rx="1" fill="#f59e0b" stroke="#78350f" stroke-width="1"/>
          <rect x="-7" y="-4" width="14" height="4" rx="1" fill="#f59e0b" stroke="#78350f" stroke-width="1"/>
        `;
      case "waterfall":
        return `
          <path d="M-6,-7 L6,-7 L8,7 L-8,7 Z" fill="#0284c7"/>
          <path d="M-3,-6 L-3,6 M0,-6 L0,6 M3,-6 L3,6" stroke="#bae6fd" stroke-width="1.6" stroke-dasharray="3 2"/>
        `;
      case "guitar":
        return `
          <circle cx="-3" cy="3" r="4.5" fill="#d97706" stroke="#78350f" stroke-width="1.2"/>
          <circle cx="-3" cy="3" r="1.4" fill="#451a03"/>
          <line x1="0" y1="0" x2="7" y2="-7" stroke="#78350f" stroke-width="2.4" stroke-linecap="round"/>
        `;
      case "crown":
        return `
          <path d="M-8,5 L-7,-4 L-2,1 L0,-6 L2,1 L7,-4 L8,5 Z" fill="#facc15" stroke="#b45309" stroke-width="1.2"/>
        `;
      case "eagle":
        return `
          <path d="M-10,-1 Q-4,-7 0,-1 Q4,-7 10,-1 Q4,3 0,6 Q-4,3 -10,-1 Z" fill="#78350f" stroke="#fde68a" stroke-width="1.1"/>
          <circle cx="0" cy="-2" r="2.2" fill="#fef3c7"/>
        `;
      case "durian":
        return `
          <ellipse cx="0" cy="1" rx="6.5" ry="7.5" fill="#65a30d" stroke="#365314" stroke-width="1.4"/>
          <path d="M-4,-2 L4,4 M4,-2 L-4,4" stroke="#d9f99d" stroke-width="1.2"/>
        `;
      case "church":
        return `
          <rect x="-6.5" y="0" width="13" height="7" rx="1" fill="#fde68a" stroke="#92400e" stroke-width="1.2"/>
          <polygon points="-7.5,0 0,-5.5 7.5,0" fill="#b45309"/>
          <line x1="0" y1="-9" x2="0" y2="-4.5" stroke="#92400e" stroke-width="1.5" stroke-linecap="round"/>
          <line x1="-2.2" y1="-7.2" x2="2.2" y2="-7.2" stroke="#92400e" stroke-width="1.4" stroke-linecap="round"/>
          <path d="M-2,7 L-2,3.2 A2,2 0 0 1 2,3.2 L2,7 Z" fill="#78350f"/>
        `;
      case "beach":
        return `
          <circle cx="4" cy="-4.5" r="3" fill="#f59e0b"/>
          <path d="M-9,3.5 Q-4,0.5 0,3.5 Q4,6.5 9,3.5" stroke="#0284c7" stroke-width="2.2" fill="none" stroke-linecap="round"/>
          <path d="M-8,6.5 Q0,4 8,6.5" stroke="#eab308" stroke-width="2.2" fill="none" stroke-linecap="round"/>
        `;
      case "mask":
        return `
          <path d="M-7.5,-2 Q-7.5,-7 0,-7 Q7.5,-7 7.5,-2 Q7.5,5.5 0,7.5 Q-7.5,5.5 -7.5,-2 Z" fill="#ec4899" stroke="#fde047" stroke-width="1.4"/>
          <ellipse cx="-2.8" cy="-1.2" rx="1.7" ry="1.2" fill="#ffffff"/>
          <ellipse cx="2.8" cy="-1.2" rx="1.7" ry="1.2" fill="#ffffff"/>
          <path d="M-3.5,2.6 Q0,5.2 3.5,2.6" stroke="#fef08a" stroke-width="1.5" fill="none" stroke-linecap="round"/>
        `;
      case "weave":
        return `
          <rect x="-7" y="-6.5" width="14" height="13" rx="2" fill="#991b1b" stroke="#fbbf24" stroke-width="1.3"/>
          <polygon points="0,-4.5 4.5,0 0,4.5 -4.5,0" fill="#f59e0b" stroke="#fef3c7" stroke-width="1"/>
          <circle cx="0" cy="0" r="1.4" fill="#7f1d1d"/>
        `;
      case "wave":
        return `
          <path d="M-9,5 Q-4,-7 4,-5 Q7,-4 6,-1 Q4,1 2,-1 Q-1,-3 -1,2 Q2,5 9,4" fill="none" stroke="#0284c7" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M-6,6.5 Q1,3.5 8,6.5" fill="none" stroke="#38bdf8" stroke-width="1.6" stroke-linecap="round"/>
        `;
      case "fish":
        return `
          <path d="M-6,0 Q0,-6 7,0 Q0,6 -6,0 Z" fill="#0284c7" stroke="#bae6fd" stroke-width="1.1"/>
          <polygon points="-5,0 -9.5,-3.8 -9.5,3.8" fill="#0369a1"/>
          <circle cx="3.2" cy="-0.8" r="1.1" fill="#ffffff"/>
        `;
      case "mosque":
        return `
          <path d="M-7,6.5 L7,6.5 L7,1 L-7,1 Z" fill="#fef3c7" stroke="#b45309" stroke-width="1.1"/>
          <path d="M-5.5,1 Q-5.5,-5.5 0,-7.5 Q5.5,-5.5 5.5,1 Z" fill="#f59e0b" stroke="#92400e" stroke-width="1.1"/>
          <rect x="-8.5" y="-3" width="2" height="9.5" rx="0.8" fill="#d97706"/>
          <rect x="6.5" y="-3" width="2" height="9.5" rx="0.8" fill="#d97706"/>
        `;
      case "pineapple":
        return `
          <path d="M-3,-4.5 L0,-9 L3,-4.5 M-4.5,-3.5 L-1.5,-7.5 M4.5,-3.5 L1.5,-7.5" stroke="#16a34a" stroke-width="1.7" fill="none" stroke-linecap="round"/>
          <ellipse cx="0" cy="2" rx="5.5" ry="6" fill="#f59e0b" stroke="#92400e" stroke-width="1.2"/>
          <path d="M-3.5,0 L3.5,4 M3.5,0 L-3.5,4" stroke="#fef3c7" stroke-width="1"/>
        `;
      case "ship":
        return `
          <path d="M-8.5,2.5 L8.5,2.5 L6,6.5 L-6,6.5 Z" fill="#7c2d12" stroke="#fbbf24" stroke-width="1"/>
          <line x1="0" y1="2.5" x2="0" y2="-7.5" stroke="#78350f" stroke-width="1.5"/>
          <path d="M0,-6.8 Q6.5,-3 5.5,1.5 L0,1.5 Z" fill="#fef3c7" stroke="#d97706" stroke-width="1"/>
        `;
      case "raft":
        return `
          <ellipse cx="0" cy="1" rx="7.5" ry="4.5" fill="#ea580c" stroke="#fed7aa" stroke-width="1.5"/>
          <line x1="-5" y1="-5" x2="5" y2="6.5" stroke="#1e293b" stroke-width="1.6" stroke-linecap="round"/>
          <line x1="5" y1="-5" x2="-5" y2="6.5" stroke="#1e293b" stroke-width="1.6" stroke-linecap="round"/>
        `;
      case "cave":
        return `
          <path d="M-8.5,6.5 L-8.5,0 Q-8.5,-7.5 0,-7.5 Q8.5,-7.5 8.5,0 L8.5,6.5 Z" fill="#57534e" stroke="#a8a29e" stroke-width="1.1"/>
          <path d="M-4.8,6.5 L-4.8,1 Q-4.8,-3.5 0,-3.5 Q4.8,-3.5 4.8,1 L4.8,6.5 Z" fill="#0ea5e9"/>
          <path d="M-4.5,4.5 Q0,2.8 4.5,4.5" stroke="#bae6fd" stroke-width="1.2" fill="none"/>
        `;
      case "vinta":
      default:
        return `
          <polygon points="-6,4 0,-7 7,4" fill="#ec4899" stroke="#ffffff" stroke-width="1"/>
          <path d="M-8,5 Q0,8 8,5" stroke="#f59e0b" stroke-width="2" fill="none"/>
        `;
    }
  }

  // ===========================================================================
  // RENDER ACTIVE ISLAND FULL-SCREEN SVG MAP + LIQUID GLASS HUD
  // ===========================================================================
  function getIslandProgress(island) {
    let unitsConquered = 0;
    let lessonsDone = 0;
    const totalUnits = island.subregions.length;
    const totalLessons = totalUnits * 10;
    island.subregions.forEach((sr) => {
      if (cb.isUnitCompleted(sr.unitId)) unitsConquered++;
      const p = cb.getUnitProgress(sr.unitId);
      lessonsDone += p.done;
    });
    return { unitsConquered, totalUnits, lessonsDone, totalLessons };
  }

  function buildIslandSvgHtml(island) {
    const theme = island.oceanTheme;
    const clipId = `islandClip_${island.id}`;
    const dueCount = cb.getDueCount ? cb.getDueCount(island.id) : 0;
    const reviewDocks = REVIEW_SHIPS_BY_ISLAND[island.id] || {
      onDemand: { x: 185, y: 260, dir: 1 },
      pirates: [{ x: 615, y: 360, dir: -1, aimX: 560, aimY: 340 }],
    };
    const isDenseIsland = island.id === "cebu" || island.id === "mindanao";

    // Precompute unit states so fills and line borders stay perfectly synchronized
    const unitStateById = {};
    island.subregions.forEach((sr) => {
      unitStateById[sr.unitId] = {
        completed: cb.isUnitCompleted(sr.unitId),
        unlocked: cb.isUnitUnlocked(sr.unitId),
        prog: cb.getUnitProgress(sr.unitId),
      };
    });

    // 1. Seamless stroke-free territory fills (one continuous unified island — NOT chunky separate shapes!)
    const subregionsFillHtml = island.subregions
      .map((sr) => {
        const st = unitStateById[sr.unitId];
        const isSelected = zoomedUnitId === sr.unitId;

        let fillUrl = "url(#gradLocked)";
        let seamFill = "#b2c1d1";
        let stateClass = "subregion-locked";
        if (st.completed) {
          fillUrl = sr.isCapital ? "url(#gradCapitalConquered)" : "url(#gradConquered)";
          seamFill = sr.isCapital ? "#f59e0b" : "#22c55e";
          stateClass = "subregion-conquered";
        } else if (st.unlocked) {
          fillUrl = sr.isCapital ? "url(#gradCapitalActive)" : "url(#gradActive)";
          seamFill = sr.isCapital ? "#f59e0b" : "#10b981";
          stateClass = "subregion-active";
        }

        const ariaState = st.completed
          ? "Conquered"
          : st.unlocked
            ? `Unlocked, ${st.prog.done} of 10 lessons done`
            : `Locked, complete Unit ${sr.unitId - 1} first`;

        return `
          <g class="arch-subregion ${stateClass} ${isSelected ? "subregion-selected" : ""} cursor-pointer"
             data-unit-id="${sr.unitId}"
             role="button"
             tabindex="0"
             aria-label="Unit ${sr.unitId} (${ariaState})">
            <!-- Seamless land tint with zero shape outline; tiny matching 0.8px overlap prevents subpixel seams -->
            <path d="${sr.path}" fill="${fillUrl}" stroke="${seamFill}" stroke-width="0.8" stroke-linejoin="round" class="subregion-poly"/>
          </g>
        `;
      })
      .join("");

    // 2. Clean shared internal dividing LINES only (strictly between adjacent units — never coastline loops!)
    const borderLinesHtml = (island.borderLines || [])
      .map((bl) => {
        const stA = unitStateById[bl.a] || {};
        const stB = unitStateById[bl.b] || {};
        const isFrontier = (stA.unlocked || stB.unlocked) && !(stA.completed && stB.completed);
        const bothDone = stA.completed && stB.completed;
        const lineStroke = bothDone
          ? "rgba(254, 249, 195, 0.78)"
          : isFrontier
            ? "rgba(255, 255, 255, 0.90)"
            : "rgba(51, 65, 85, 0.56)";
        const underStroke =
          bothDone || isFrontier ? "rgba(15, 23, 42, 0.36)" : "rgba(248, 250, 252, 0.35)";
        const dash = bothDone ? "none" : isFrontier ? "5.5 3.5" : "4 3.5";

        return `
          <path d="${bl.d}" fill="none" stroke="${underStroke}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="${bl.d}" fill="none" stroke="${lineStroke}" stroke-width="1.4" ${dash !== "none" ? `stroke-dasharray="${dash}"` : ""} stroke-linecap="round" stroke-linejoin="round"/>
        `;
      })
      .join("");

    // 3. Clean circular overview markers displaying ONLY the unit number ("1", "2", ..., "50")
    const markersHtml = island.subregions
      .map((sr) => {
        const st = unitStateById[sr.unitId];
        const isActiveFrontier = st.unlocked && !st.completed;
        const r = isDenseIsland ? 10.5 : 12.5;
        const fontSize = isDenseIsland ? (sr.unitId >= 10 ? 9.2 : 9.8) : sr.unitId >= 10 ? 10.5 : 11.2;

        const bgFill = st.completed
          ? "#f59e0b"
          : st.unlocked
            ? "#16a34a"
            : "rgba(15, 23, 42, 0.72)";
        const rimColor = sr.isCapital
          ? "#fde047"
          : st.completed
            ? "#fef9c3"
            : st.unlocked
              ? "#ffffff"
              : "rgba(226, 232, 240, 0.62)";
        const textColor = st.completed ? "#451a03" : st.unlocked ? "#ffffff" : "#e2e8f0";

        // Subtle miniature gold star dot on the capital unit (without any text banner!)
        const capitalStarDot = sr.isCapital
          ? `<g transform="translate(0, ${-(r + 5.5)})">
               <polygon points="0,-4.5 1.3,-1.4 4.6,-1.4 2,0.8 3,4 0,2 -3,4 -2,0.8 -4.6,-1.4 -1.3,-1.4"
                        fill="#fde047" stroke="#92400e" stroke-width="0.7"/>
             </g>`
          : "";

        return `
          <g class="arch-subregion-marker cursor-pointer" data-unit-id="${sr.unitId}" transform="translate(${sr.cx}, ${sr.cy})">
            ${
              isActiveFrontier
                ? `<circle r="${(r + 4.5).toFixed(1)}" fill="none" stroke="#fef08a" stroke-width="2.2" class="arch-frontier-ring" pointer-events="none"/>`
                : ""
            }
            ${capitalStarDot}
            <g>
              <circle cy="1.8" r="${r}" fill="rgba(15, 23, 42, 0.28)" pointer-events="none"/>
              <circle r="${r}" fill="${bgFill}" stroke="${rimColor}" stroke-width="${sr.isCapital ? 2 : 1.5}"/>
              <text x="0" y="${(fontSize * 0.35).toFixed(1)}" text-anchor="middle" fill="${textColor}" font-size="${fontSize}" font-weight="900" font-family="Plus Jakarta Sans, sans-serif">${sr.unitId}</text>
            </g>
          </g>
        `;
      })
      .join("");

    // 4. Clickable animated cultural landmarks (tagged by unitId so zoomed view displays only that subregion's markers)
    const overviewLandmarkScale = isDenseIsland
      ? 0.78
      : island.id === "bohol"
        ? 0.94
        : 0.86;
    const overviewScaleAttr = `scale(${overviewLandmarkScale.toFixed(2)})`;
    const minUnitClear = isDenseIsland ? 19.5 : 22;
    const minPairClear = isDenseIsland ? 18.0 : 21.0;
    const placedOverviewMarks = [];
    const landmarksHtml = island.landmarks
      .map((lm, idx) => {
        let lx = lm.x;
        let ly = lm.y;
        for (let pass = 0; pass < 2; pass++) {
          island.subregions.forEach((sr) => {
            const dx = lx - sr.cx;
            const dy = ly - sr.cy;
            const dist = Math.hypot(dx, dy);
            if (dist < minUnitClear) {
              const ang = dist > 0.1 ? Math.atan2(dy, dx) : idx * 1.4;
              lx = sr.cx + Math.cos(ang) * (minUnitClear + 1);
              ly = sr.cy + Math.sin(ang) * (minUnitClear + 1);
            }
          });
          placedOverviewMarks.forEach((pm) => {
            const dx = lx - pm.x;
            const dy = ly - pm.y;
            const dist = Math.hypot(dx, dy);
            if (dist < minPairClear) {
              const ang = dist > 0.1 ? Math.atan2(dy, dx) : idx * 1.9;
              lx = pm.x + Math.cos(ang) * (minPairClear + 0.8);
              ly = pm.y + Math.sin(ang) * (minPairClear + 0.8);
            }
          });
        }
        placedOverviewMarks.push({ x: lx, y: ly });
        const unitIdAttr = lm.unitId != null ? String(lm.unitId) : "";
        return `
          <g class="arch-landmark cursor-pointer"
             data-landmark-id="${escapeHtml(lm.id)}"
             data-landmark-unit="${unitIdAttr}"
             data-overview-x="${lx.toFixed(1)}"
             data-overview-y="${ly.toFixed(1)}"
             data-overview-scale="${overviewScaleAttr}"
             data-zoom-x="${Number(lm.x).toFixed(1)}"
             data-zoom-y="${Number(lm.y).toFixed(1)}"
             style="transition: opacity 0.22s ease"
             role="button"
             tabindex="0"
             aria-label="Explore culture: ${escapeHtml(lm.name)}"
             transform="translate(${lx.toFixed(1)}, ${ly.toFixed(1)})">
            <g class="arch-landmark-scale" transform="${overviewScaleAttr}">
              <g class="arch-landmark-float" style="animation-delay: ${(idx * 0.45).toFixed(2)}s">
                <circle r="18" fill="transparent"/>
                <circle cy="1.8" r="11" fill="rgba(15, 23, 42, 0.28)" pointer-events="none"/>
                <circle r="11" fill="rgba(255,255,255,0.95)" stroke="#f59e0b" stroke-width="1.6"/>
                <g transform="scale(0.86)">${renderLandmarkGlyph(lm.icon)}</g>
                <title>${escapeHtml(lm.name)} — Tap to discover local culture</title>
              </g>
            </g>
          </g>
        `;
      })
      .join("");

    // 5. Floating Review Ships around the island:
    //    - Ship 1 ALWAYS floats around the island for on-demand word review of that island's words
    //    - Threatening Pirate Ships: up to 50 uniquely assigned due words per ship
    const reviewShipsList = [
      {
        tab: "review",
        label: "Review",
        icon: "repeat",
        delay: "0s",
        isDueShip: false,
        dockPos: reviewDocks.onDemand,
      },
    ];
    const pirateSlots = reviewDocks.pirates || [];
    const pirateFleet = cb && typeof cb.getPirateShips === "function" ? cb.getPirateShips(island.id) : null;
    const recoveryStatus = cb && typeof cb.getStreakRecoveryStatus === "function"
      ? cb.getStreakRecoveryStatus()
      : null;
    if (Array.isArray(pirateFleet)) {
      const visualPirateCount = Math.min(pirateSlots.length, pirateFleet.length);
      for (let pIdx = 0; pIdx < visualPirateCount; pIdx++) {
        const shipData = pirateFleet[pIdx];
        const hasRecoveryTorch = Boolean(
          recoveryStatus &&
          recoveryStatus.active &&
          recoveryStatus.stage === "available" &&
          recoveryStatus.torchShipId &&
          shipData.id === recoveryStatus.torchShipId
        );
        const isSecondStepTarget = Boolean(
          recoveryStatus &&
          recoveryStatus.active &&
          recoveryStatus.stage === "ship_sunk" &&
          recoveryStatus.requiresSecondShip &&
          shipData.id !== recoveryStatus.sunkShipId
        );
        reviewShipsList.push({
          tab: "review",
          label: hasRecoveryTorch ? "Recover!" : "Defend!",
          icon: "repeat",
          delay: `${(0.7 * (pIdx + 1)).toFixed(1)}s`,
          isDueShip: true,
          slotIdx: pIdx,
          shipId: shipData.id,
          shipDueCount: shipData.remaining,
          shipCapacity: shipData.capacity,
          hasRecoveryTorch,
          isSecondStepTarget,
          dockPos: pirateSlots[pIdx],
        });
      }
    } else {
      const logicalPirateCount = getPirateCountForDue(dueCount);
      const visualPirateCount = Math.min(pirateSlots.length, logicalPirateCount);
      for (let pIdx = 0; pIdx < visualPirateCount; pIdx++) {
        const shipDueCount =
          pIdx < visualPirateCount - 1
            ? PIRATE_WORDS_PER_SHIP
            : Math.max(1, dueCount - PIRATE_WORDS_PER_SHIP * (visualPirateCount - 1));
        reviewShipsList.push({
          tab: "review",
          label: "Defend!",
          icon: "repeat",
          delay: `${(0.7 * (pIdx + 1)).toFixed(1)}s`,
          isDueShip: true,
          slotIdx: pIdx,
          shipId: null,
          shipDueCount,
          shipCapacity: PIRATE_WORDS_PER_SHIP,
          dockPos: pirateSlots[pIdx],
        });
      }
    }
    const shipsHtml = reviewShipsList
      .map((ship) => renderCulturalShipSvg(island, ship, ship.dockPos, dueCount))
      .join("");

    // 6. Real satellite islets (Panglao, Lapinig, Biliran, Panaon, Limasawa, Apo, Mactan, Olango, Bantayan, Camotes, Malapascua, Samal, Camiguin, Dinagat, Siargao, Basilan, etc.)
    const satellitesHtml = (island.satellitePaths || [])
      .map(
        (p) => `
        <path d="${p}" fill="${theme.reef}" stroke="${theme.reef}" stroke-width="6.5" stroke-linejoin="round" opacity="0.24"/>
        <path d="${p}" fill="#fde68a" stroke="#fef3c7" stroke-width="2.1" stroke-linejoin="round"/>
        <path d="${p}" fill="#34d399" stroke="#065f46" stroke-width="0.85" stroke-linejoin="round"/>
      `
      )
      .join("");

    // 7. Subtle topographic elevation contour bands computed from real inland relief
    const elevationHtml = (island.elevationPaths || [])
      .map((p, idx) => {
        const fillOpacity = idx === 0 ? "0.08" : "0.11";
        const strokeOpacity = idx === 0 ? "0.22" : "0.28";
        return `<path d="${p}" fill="rgba(255,255,255,${fillOpacity})" stroke="rgba(255,255,255,${strokeOpacity})" stroke-width="0.9" stroke-linejoin="round" pointer-events="none"/>`;
      })
      .join("");

    const ov = getOverviewViewBox(island);
    const compassX = (ov.x + ov.w - 30 / ov.scale).toFixed(1);
    const compassY = (ov.y + ov.h - (ov.padBottom + 28) / ov.scale).toFixed(1);

    return `
      <svg id="archipelagoSvg"
           viewBox="${currentViewBox.x.toFixed(1)} ${currentViewBox.y.toFixed(1)} ${currentViewBox.w.toFixed(1)} ${currentViewBox.h.toFixed(1)}"
           preserveAspectRatio="xMidYMid meet"
           overflow="visible"
           class="w-full h-full select-none block touch-none"
           role="img"
           aria-label="${escapeHtml(island.name)} interactive Cebuano learning island map">
        <defs>
          <radialGradient id="oceanGrad_${island.id}" cx="50%" cy="44%" r="65%">
            <stop offset="0%" stop-color="${theme.shallow}"/>
            <stop offset="48%" stop-color="${theme.mid}"/>
            <stop offset="100%" stop-color="${theme.deep}"/>
          </radialGradient>

          <linearGradient id="gradConquered" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#84cc16"/>
            <stop offset="55%" stop-color="#22c55e"/>
            <stop offset="100%" stop-color="#15803d"/>
          </linearGradient>

          <linearGradient id="gradCapitalConquered" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#fde047"/>
            <stop offset="55%" stop-color="#f59e0b"/>
            <stop offset="100%" stop-color="#b45309"/>
          </linearGradient>

          <linearGradient id="gradActive" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#4ade80"/>
            <stop offset="100%" stop-color="#059669"/>
          </linearGradient>

          <linearGradient id="gradCapitalActive" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#fcd34d"/>
            <stop offset="100%" stop-color="#ea580c"/>
          </linearGradient>

          <linearGradient id="gradLocked" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#dce5ee"/>
            <stop offset="100%" stop-color="#a4b5c8"/>
          </linearGradient>

          <radialGradient id="terrainSheen" cx="38%" cy="30%" r="72%">
            <stop offset="0%" stop-color="rgba(255,255,255,0.22)"/>
            <stop offset="58%" stop-color="rgba(255,255,255,0.03)"/>
            <stop offset="100%" stop-color="rgba(15,23,42,0.16)"/>
          </radialGradient>

          <clipPath id="${clipId}">
            <path d="${island.coastPath}"/>
          </clipPath>
        </defs>

        <!-- Oversized Full-Bleed Ocean Canvas -->
        <rect x="-2400" y="-2000" width="5600" height="4800" fill="url(#oceanGrad_${island.id})"/>

        <!-- Animated Ocean Wave Shimmers -->
        <g class="arch-waves-layer" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="2" stroke-linecap="round" pointer-events="none">
          <path class="arch-wave-1" d="M-190,118 Q-158,108 -126,118 T-62,118"/>
          <path class="arch-wave-2" d="M840,126 Q874,116 908,126 T976,126"/>
          <path class="arch-wave-1" d="M-140,468 Q-106,458 -72,468 T-4,468"/>
          <path class="arch-wave-2" d="M830,456 Q864,446 898,456 T966,456"/>
          <path class="arch-wave-1" d="M40,92 Q68,82 96,92 T152,92"/>
          <path class="arch-wave-2" d="M625,98 Q655,88 685,98 T745,98"/>
          <path class="arch-wave-1" d="M44,322 Q72,312 100,322 T156,322"/>
          <path class="arch-wave-2" d="M644,328 Q676,318 708,328 T772,328"/>
          <path class="arch-wave-1" d="M62,534 Q96,524 130,534 T198,534"/>
          <path class="arch-wave-2" d="M608,538 Q642,528 676,538 T744,538"/>
          <path class="arch-wave-1" d="M312,642 Q348,632 384,642 T456,642"/>
        </g>

        <!-- Subtle Nautical Compass Rose (bottom-right open sea above bottom nav) -->
        <g transform="translate(${compassX}, ${compassY}) scale(${(0.85 / Math.max(0.75, ov.scale)).toFixed(2)})" opacity="0.26" pointer-events="none">
          <circle r="20" fill="none" stroke="#ffffff" stroke-width="1.2"/>
          <polygon points="0,-18 3.6,-3.6 0,-7 -3.6,-3.6" fill="#ffffff"/>
          <polygon points="0,18 3.6,3.6 0,7 -3.6,3.6" fill="#bae6fd"/>
          <polygon points="-18,0 -3.6,-3.6 -7,0 -3.6,3.6" fill="#bae6fd"/>
          <polygon points="18,0 3.6,-3.6 7,0 3.6,3.6" fill="#bae6fd"/>
          <text x="0" y="-22" text-anchor="middle" fill="#ffffff" font-size="8" font-weight="800" font-family="Plus Jakarta Sans, sans-serif">N</text>
        </g>

        <!-- DOTTED SEA TRANSPORT ROUTES (for non-adjacent consecutive units connected by water, e.g. Cebu 32 -> 33) -->
        <g id="archipelagoSeaRoutesLayer">
          ${(island.seaConnections || [])
            .map((sc) => {
              const fromDone = cb.isUnitCompleted(sc.fromUnit);
              const toUnlocked = cb.isUnitUnlocked(sc.toUnit);
              const lineCol = fromDone || toUnlocked ? "#fde047" : "rgba(255, 255, 255, 0.92)";
              const fp = sc.ferryPoint || { x: 0, y: 0, angle: 0 };
              const fPort = sc.fromPort || { x: 0, y: 0 };
              const tPort = sc.toPort || { x: 0, y: 0 };
              return `
                <g class="arch-sea-route cursor-pointer" data-sea-from="${sc.fromUnit}" data-sea-to="${sc.toUnit}" role="button" tabindex="0" aria-label="Sea transport route from Unit ${sc.fromUnit} to Unit ${sc.toUnit} (${escapeHtml(sc.label)})">
                  <!-- Soft aqua route glow -->
                  <path d="${sc.path}" fill="none" stroke="rgba(186, 230, 253, 0.34)" stroke-width="5.5" stroke-linecap="round"/>
                  <!-- Animated dotted water-transport line -->
                  <path d="${sc.path}" fill="none" stroke="${lineCol}" stroke-width="2.2" stroke-dasharray="2.5 5.5" stroke-linecap="round" class="arch-sea-dash"/>
                  <!-- Departure & arrival harbor buoys -->
                  <circle cx="${fPort.x}" cy="${fPort.y}" r="3.4" fill="${lineCol}" stroke="#0f172a" stroke-width="0.9"/>
                  <circle cx="${tPort.x}" cy="${tPort.y}" r="3.4" fill="${lineCol}" stroke="#0f172a" stroke-width="0.9"/>
                  <!-- Miniature Ferry Icon sailing along the dotted sea route -->
                  <g transform="translate(${fp.x}, ${fp.y})">
                    <circle cy="1.8" r="11" fill="rgba(15, 23, 42, 0.30)" pointer-events="none"/>
                    <circle r="11" fill="rgba(8, 47, 73, 0.82)" stroke="${lineCol}" stroke-width="1.4"/>
                    <path d="M-6,2 L6,2 L4,5.5 L-4,5.5 Z" fill="#fef3c7"/>
                    <path d="M-3,1.5 L-3,-3.5 L3,-3.5 L3,1.5 Z" fill="#ffffff"/>
                    <path d="M-1,-3.5 L-1,-6 L2.5,-4.7 L-1,-3.5 Z" fill="#f59e0b"/>
                    <title>Water transport: Unit ${sc.fromUnit} to Unit ${sc.toUnit} (${escapeHtml(sc.label)})</title>
                  </g>
                </g>
              `;
            })
            .join("")}
        </g>

        <!-- HIGH-DETAIL REAL PHILIPPINE ISLAND LANDMASS (NAMRIA/PSA COASTLINE), REEF, SATELLITE ISLETS & LINE-ONLY UNIT BORDERS -->
        <g id="archipelagoLandGroup">
          <!-- Outer turquoise tropical shoal ring (calibrated so fine bays & coves stay crisp) -->
          <path d="${island.coastPath}" fill="${theme.reef}" stroke="${theme.reef}" stroke-width="19" stroke-linejoin="round" stroke-linecap="round" opacity="0.18" class="arch-reef-breathe"/>
          <!-- Inner shallow aqua coral reef shelf -->
          <path d="${island.coastPath}" fill="${theme.reef}" stroke="${theme.reef}" stroke-width="8.5" stroke-linejoin="round" stroke-linecap="round" opacity="0.30"/>
          <!-- Fast zero-blur coastal depth drop shadow (replaces expensive SVG feDropShadow Gaussian blur) -->
          <path d="${island.coastPath}" transform="translate(0, 7)" fill="rgba(4, 34, 59, 0.32)" stroke="rgba(4, 34, 59, 0.22)" stroke-width="8" stroke-linejoin="round" stroke-linecap="round" pointer-events="none"/>
          <!-- Fine warm golden sandy coastline rim -->
          <path d="${island.coastPath}" fill="#fde68a" stroke="#fef3c7" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round"/>
          <!-- Real Satellite Islets -->
          ${satellitesHtml}
          <!-- Unified base landmass -->
          <path d="${island.coastPath}" fill="#cbd5e1"/>
          <!-- Seamless territory fills + topographic relief + line-only internal borders clipped cleanly to real coastline -->
          <g clip-path="url(#${clipId})">
            ${subregionsFillHtml}
            <!-- Subtle inland topographic elevation relief contours -->
            <g class="arch-elevation-relief" pointer-events="none">
              ${elevationHtml}
            </g>
            <!-- Line-only shared unit border lines (never tracing the coastline!) -->
            <g class="arch-unit-borders" pointer-events="none">
              ${borderLinesHtml}
            </g>
            <!-- Subtle sunlit elevation sheen across the entire unified island -->
            <path d="${island.coastPath}" fill="url(#terrainSheen)" pointer-events="none"/>
          </g>
          <!-- Crisp single outer shoreline contour -->
          <path d="${island.coastPath}" fill="none" stroke="rgba(15, 23, 42, 0.44)" stroke-width="1.25" stroke-linejoin="round" pointer-events="none"/>
          <!-- Interactive Cultural Landmarks -->
          <g class="arch-landmarks-layer" style="transition: opacity 0.25s ease">
            ${landmarksHtml}
          </g>
          <!-- Clean numbered unit circles ("1", "2", ... "50") -->
          <g class="arch-markers-layer">
            ${markersHtml}
          </g>
          <!-- ON-ISLAND ZOOMED SUBREGION LESSON PATHWAY (appears directly on the island when a unit is pressed!) -->
          <g id="archipelagoActivePathwayLayer"></g>
        </g>

        <!-- FLOATING REVIEW SHIPS AROUND THE ISLAND (On-demand island boat + 1 pirate ship per 20 island due words) -->
        <g id="archipelagoShipsLayer" style="transition: opacity 0.25s ease">
          ${shipsHtml}
        </g>
        <!-- SINKING PIRATE SHIPS CELEBRATION LAYER -->
        <g id="archipelagoSinkingShipsLayer" pointer-events="none"></g>

        <!-- Animated Drifting Clouds -->
        <g pointer-events="none" opacity="0.38">
          <g class="arch-cloud-1" transform="translate(154, 48)">
            <ellipse cx="0" cy="0" rx="26" ry="9" fill="#ffffff"/>
            <ellipse cx="16" cy="3" rx="18" ry="7" fill="#ffffff"/>
            <ellipse cx="-14" cy="4" rx="16" ry="7" fill="#ffffff"/>
          </g>
          <g class="arch-cloud-2" transform="translate(646, 56)">
            <ellipse cx="0" cy="0" rx="22" ry="8.5" fill="#ffffff"/>
            <ellipse cx="-15" cy="3" rx="15" ry="6.5" fill="#ffffff"/>
          </g>
        </g>

        <!-- Clickable Animated Seagulls -->
        <g class="arch-seagull-btn cursor-pointer" role="button" tabindex="0" aria-label="Hear seagull">
          <g class="arch-gull-1" transform="translate(194, 92)">
            <circle r="20" fill="transparent"/>
            <path d="M-11,2 Q-5,-5 0,0 Q5,-5 11,2" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round"/>
          </g>
          <g class="arch-gull-2" transform="translate(608, 102)">
            <circle r="20" fill="transparent"/>
            <path d="M-9,2 Q-4,-4 0,0 Q4,-4 9,2" fill="none" stroke="#f8fafc" stroke-width="2" stroke-linecap="round"/>
          </g>
        </g>
      </svg>
    `;
  }

  // ===========================================================================
  // ON-ISLAND ZOOMED ADVENTURE PATHWAY (ACTIVE SUBREGION + TRANSLUCENT SURROUNDING PATHS)
  // ===========================================================================
  function buildOnIslandPathwaySvg(island, sr, opts) {
    const isInteractive = !opts || opts.interactive !== false;
    const { UNITS_50 } = getData();
    const unit = UNITS_50.find((u) => u.id === sr.unitId);
    if (!unit || !sr.mapLessonNodes || !sr.mapLessonNodes.length) return "";

    const state = cb.getState();
    const nextGlobalLesson = cb.getNextLessonNumber();
    const unitUnlocked = cb.isUnitUnlocked(sr.unitId);
    const nodes = sr.mapLessonNodes;

    // Scale node radius & strokes proportionally to subregion spacing so nodes never overlap
    const nodeR = getNodeRadiusForSubregion(sr);
    const hitR = Math.max(nodeR * 1.65, 5.6);
    const trailW = Math.max(1.15, nodeR * 0.40);
    const fontSz = Math.max(2.2, nodeR * 0.84);
    const tagFontSz = Math.max(1.9, nodeR * 0.62);

    // Clean border-crossing junction dots (surrounding real trails connect right at these points!)
    let borderJunctionsHtml = "";
    const prevSr = island.subregions.find((s) => s.unitId === sr.unitId - 1);
    const nextSr = island.subregions.find((s) => s.unitId === sr.unitId + 1);
    const hasSeaFromPrev = (island.seaConnections || []).some((sc) => sc.toUnit === sr.unitId);
    const hasSeaToNext = (island.seaConnections || []).some((sc) => sc.fromUnit === sr.unitId);

    if (isInteractive) {
      if (prevSr && !hasSeaFromPrev && sr.entryPoint) {
        borderJunctionsHtml += `
          <circle cx="${sr.entryPoint.x}" cy="${sr.entryPoint.y}" r="${(nodeR * 0.42).toFixed(1)}"
                  fill="#ffffff" stroke="rgba(15,23,42,0.55)" stroke-width="${(trailW * 0.35).toFixed(1)}" pointer-events="none"/>
        `;
      } else if (hasSeaFromPrev && sr.entryPoint) {
        borderJunctionsHtml += `
          <circle cx="${sr.entryPoint.x}" cy="${sr.entryPoint.y}" r="${(nodeR * 0.54).toFixed(1)}"
                  fill="#fde047" stroke="#0f172a" stroke-width="${(trailW * 0.4).toFixed(1)}" pointer-events="none"/>
        `;
      }

      if (nextSr && !hasSeaToNext && sr.exitPoint) {
        borderJunctionsHtml += `
          <circle cx="${sr.exitPoint.x}" cy="${sr.exitPoint.y}" r="${(nodeR * 0.42).toFixed(1)}"
                  fill="#ffffff" stroke="rgba(15,23,42,0.55)" stroke-width="${(trailW * 0.35).toFixed(1)}" pointer-events="none"/>
        `;
      } else if (hasSeaToNext && sr.exitPoint) {
        borderJunctionsHtml += `
          <circle cx="${sr.exitPoint.x}" cy="${sr.exitPoint.y}" r="${(nodeR * 0.54).toFixed(1)}"
                  fill="#fde047" stroke="#0f172a" stroke-width="${(trailW * 0.4).toFixed(1)}" pointer-events="none"/>
        `;
      }
    }

    // Completed trail overlay along the winding on-island path (exact slice of full curvy unit spline)
    let highestDoneIdx = -1;
    for (let i = 0; i < 10; i++) {
      if (state.completedLessons[unit.startLesson + i]) highestDoneIdx = i;
    }
    const fullTrailPts = [];
    if (sr.entryPoint) fullTrailPts.push(sr.entryPoint);
    for (let i = 0; i < nodes.length; i++) fullTrailPts.push(nodes[i]);
    if (sr.exitPoint) fullTrailPts.push(sr.exitPoint);
    const doneSegCount =
      highestDoneIdx >= 0
        ? (sr.entryPoint ? 1 : 0) + highestDoneIdx + (highestDoneIdx === 9 && sr.exitPoint ? 1 : 0)
        : 0;
    const doneTrailPath =
      doneSegCount >= 1 ? buildSmoothPathFromPoints(fullTrailPts, doneSegCount) : "";

    // Build all 10 stepping-stone lesson nodes directly on the island
    const nodesHtml = nodes
      .map((pt, idx) => {
        const lessonNum = unit.startLesson + idx;
        const levelLabel = `${sr.unitId}-${idx + 1}`;
        const done = state.completedLessons[lessonNum];
        const unlocked = cb.isLessonUnlocked(lessonNum);
        const isCurrent = unlocked && !done && lessonNum === nextGlobalLesson;
        const isFinalCapital = sr.isCapital && idx === 9;

        let fill = "rgba(15, 23, 42, 0.84)";
        let stroke = "rgba(226, 232, 240, 0.72)";
        let innerSvg = `
          <g transform="scale(${(nodeR / 9.2).toFixed(2)})" fill="none" stroke="#cbd5e1" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" pointer-events="none">
            <rect x="-4.5" y="-1" width="9" height="6.5" rx="1.5"/>
            <path d="M-2.7,-1 V-3.2 A2.7,2.7 0 0 1 2.7,-3.2 V-1"/>
          </g>
        `;

        if (done) {
          fill = "#f59e0b";
          stroke = "#fef9c3";
          innerSvg = `
            <path d="M${(-nodeR * 0.36).toFixed(2)},${(nodeR * 0.04).toFixed(2)} L${(-nodeR * 0.08).toFixed(2)},${(nodeR * 0.32).toFixed(2)} L${(nodeR * 0.38).toFixed(2)},${(-nodeR * 0.28).toFixed(2)}"
                  fill="none" stroke="#451a03" stroke-width="${(nodeR * 0.28).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round" pointer-events="none"/>
          `;
        } else if (isCurrent) {
          fill = "#58cc02";
          stroke = "#ffffff";
          innerSvg = `
            <polygon points="${(-nodeR * 0.22).toFixed(2)},${(-nodeR * 0.36).toFixed(2)} ${(nodeR * 0.42).toFixed(2)},0 ${(-nodeR * 0.22).toFixed(2)},${(nodeR * 0.36).toFixed(2)}"
                     fill="#ffffff" pointer-events="none"/>
          `;
        } else if (unlocked) {
          fill = "#16a34a";
          stroke = "#ffffff";
          innerSvg = `
            <text x="0" y="${(fontSz * 0.35).toFixed(2)}" text-anchor="middle" fill="#ffffff" font-size="${fontSz.toFixed(2)}" font-weight="900" font-family="Plus Jakarta Sans, sans-serif" pointer-events="none">${idx + 1}</text>
          `;
        }

        const pillW = Math.max(nodeR * 2.45, tagFontSz * (levelLabel.length * 0.64 + 0.95));
        const pillH = Math.max(nodeR * 0.9, tagFontSz * 1.42);
        const pillY = nodeR + pillH * 0.7;
        const pillBg = isCurrent
          ? "#15803d"
          : done
            ? "#b45309"
            : unlocked
              ? "rgba(15, 23, 42, 0.78)"
              : "rgba(15, 23, 42, 0.62)";

        const capitalStar = isFinalCapital
          ? `<g transform="translate(0, ${(-nodeR - nodeR * 0.55).toFixed(2)}) scale(${(nodeR / 6.2).toFixed(2)})" pointer-events="none">
               <polygon points="0,-4.5 1.3,-1.4 4.6,-1.4 2,0.8 3,4 0,2 -3,4 -2,0.8 -4.6,-1.4 -1.3,-1.4"
                        fill="#fde047" stroke="#92400e" stroke-width="0.7"/>
             </g>`
          : "";

        if (!isInteractive) {
          return `
            <g class="arch-surrounding-lesson-node" transform="translate(${pt.x}, ${pt.y})" pointer-events="none">
              ${capitalStar}
              <circle r="${nodeR.toFixed(2)}" fill="${fill}" stroke="${stroke}" stroke-width="${Math.max(0.65, nodeR * 0.2).toFixed(2)}"/>
              ${innerSvg}
              <g transform="translate(0, ${pillY.toFixed(2)})">
                <rect x="${(-pillW / 2).toFixed(2)}" y="${(-pillH / 2).toFixed(2)}" width="${pillW.toFixed(2)}" height="${pillH.toFixed(2)}" rx="${(pillH / 2).toFixed(2)}" fill="${pillBg}" stroke="rgba(255,255,255,0.36)" stroke-width="${Math.max(0.35, nodeR * 0.07).toFixed(2)}"/>
                <text x="0" y="${(tagFontSz * 0.35).toFixed(2)}" text-anchor="middle" fill="#ffffff" font-size="${tagFontSz.toFixed(2)}" font-weight="800" font-family="Plus Jakarta Sans, sans-serif">${levelLabel}</text>
              </g>
            </g>
          `;
        }

        return `
          <g class="arch-map-lesson-node cursor-pointer"
             data-path-lesson="${lessonNum}"
             data-unlocked="${unlocked ? "1" : "0"}"
             role="button"
             tabindex="0"
             aria-label="Level ${levelLabel}${done ? `, completed ${done.bestAcc}%` : unlocked ? ", unlocked, tap to start" : `, locked, complete Level ${formatLessonTag(lessonNum - 1)} first`}"
             transform="translate(${pt.x}, ${pt.y})">
            <circle r="${hitR.toFixed(1)}" fill="transparent"/>
            ${
              isCurrent
                ? `<circle r="${(nodeR * 1.48).toFixed(2)}" fill="none" stroke="#fef08a" stroke-width="${(trailW * 0.72).toFixed(2)}" class="arch-frontier-ring" pointer-events="none"/>`
                : ""
            }
            ${capitalStar}
            <circle cy="${(nodeR * 0.16).toFixed(2)}" r="${nodeR.toFixed(2)}" fill="rgba(15, 23, 42, 0.30)" pointer-events="none"/>
            <circle r="${nodeR.toFixed(2)}" fill="${fill}" stroke="${stroke}" stroke-width="${Math.max(0.8, nodeR * 0.22).toFixed(2)}"/>
            ${innerSvg}
            <g transform="translate(0, ${pillY.toFixed(2)})" pointer-events="none">
              <rect x="${(-pillW / 2).toFixed(2)}" y="${(-pillH / 2).toFixed(2)}" width="${pillW.toFixed(2)}" height="${pillH.toFixed(2)}" rx="${(pillH / 2).toFixed(2)}" fill="${pillBg}" stroke="rgba(255,255,255,0.42)" stroke-width="${Math.max(0.4, nodeR * 0.08).toFixed(2)}"/>
              <text x="0" y="${(tagFontSz * 0.35).toFixed(2)}" text-anchor="middle" fill="#ffffff" font-size="${tagFontSz.toFixed(2)}" font-weight="800" font-family="Plus Jakarta Sans, sans-serif">${levelLabel}</text>
            </g>
          </g>
        `;
      })
      .join("");

    const trailStrokeColor = unitUnlocked ? "rgba(255, 255, 255, 0.94)" : "rgba(226, 232, 240, 0.76)";

    return `
      <g class="arch-onmap-trail-group" data-trail-unit="${sr.unitId}">
        ${borderJunctionsHtml}
        <!-- Soft dark shadow beneath the winding adventure trail -->
        <path d="${sr.mapTrailPath}" fill="none" stroke="rgba(15, 23, 42, 0.44)" stroke-width="${(trailW * 1.72).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round" pointer-events="none"/>
        <!-- Main continuous winding pathway mapped onto the island -->
        <path d="${sr.mapTrailPath}" fill="none" stroke="${trailStrokeColor}" stroke-width="${trailW.toFixed(2)}" stroke-dasharray="${(trailW * 1.5).toFixed(1)} ${(trailW * 1.4).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round" pointer-events="none"/>
        ${
          doneTrailPath
            ? `<path d="${doneTrailPath}" fill="none" stroke="#fde047" stroke-width="${(trailW * 1.25).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round" pointer-events="none"/>`
            : ""
        }
        <!-- 10 Lesson Nodes -->
        ${nodesHtml}
      </g>
    `;
  }

  function updateOnMapPathwayLayer() {
    const svg = document.getElementById("archipelagoSvg");
    const layer = document.getElementById("archipelagoActivePathwayLayer");
    if (!svg || !layer) return;

    const island = getActiveIsland();
    const landmarksLayer = svg.querySelector(".arch-landmarks-layer");
    const markersLayer = svg.querySelector(".arch-markers-layer");

    if (!island || zoomedUnitId === null) {
      layer.style.display = "none";
      if (landmarksLayer) {
        landmarksLayer.style.opacity = "1";
        landmarksLayer.style.pointerEvents = "auto";
        landmarksLayer.querySelectorAll(".arch-landmark").forEach((el) => {
          el.style.display = "";
          el.style.opacity = "1";
          el.style.pointerEvents = "auto";
          const ox = el.dataset.overviewX;
          const oy = el.dataset.overviewY;
          if (ox && oy) el.setAttribute("transform", `translate(${ox}, ${oy})`);
          const scaleEl = el.querySelector(".arch-landmark-scale");
          if (scaleEl) {
            if (el.dataset.overviewScale) scaleEl.setAttribute("transform", el.dataset.overviewScale);
            else scaleEl.removeAttribute("transform");
          }
        });
      }
      if (markersLayer) {
        markersLayer.style.display = "";
        markersLayer.style.opacity = "1";
        markersLayer.style.pointerEvents = "auto";
      }
      return;
    }

    const sr = island.subregions.find((s) => s.unitId === zoomedUnitId);
    if (!sr) {
      layer.style.display = "none";
      return;
    }

    // Show ONLY the cultural markers belonging to the zoomed subregion, scaled proportionally to its lesson nodes
    if (landmarksLayer) {
      landmarksLayer.style.opacity = "1";
      landmarksLayer.style.pointerEvents = "auto";
      const nodeR = getNodeRadiusForSubregion(sr);
      const zoomScale = Math.max(0.28, Math.min(0.85, (nodeR * 1.15) / 11));
      const scaleAttr = `scale(${zoomScale.toFixed(2)})`;
      landmarksLayer.querySelectorAll(".arch-landmark").forEach((el) => {
        const belongsHere = Number(el.dataset.landmarkUnit) === zoomedUnitId;
        if (belongsHere) {
          el.style.display = "";
          el.style.opacity = "1";
          el.style.pointerEvents = "auto";
          const zx = el.dataset.zoomX;
          const zy = el.dataset.zoomY;
          if (zx && zy) el.setAttribute("transform", `translate(${zx}, ${zy})`);
          const scaleEl = el.querySelector(".arch-landmark-scale");
          if (scaleEl) scaleEl.setAttribute("transform", scaleAttr);
        } else {
          el.style.display = "none";
          el.style.opacity = "0";
          el.style.pointerEvents = "none";
        }
      });
    }
    if (markersLayer) {
      markersLayer.style.display = "none";
      markersLayer.style.opacity = "0";
      markersLayer.style.pointerEvents = "none";
    }

    layer.style.display = "";

    // Build surrounding pathways ONCE per island and cache in DOM so unit-to-unit stepping is O(1)
    if (layer.dataset.builtIsland !== island.id) {
      const surroundingUnitsHtml = island.subregions
        .map(
          (otherSr) =>
            `<g class="arch-surrounding-unit" data-surrounding-unit="${otherSr.unitId}">${buildOnIslandPathwaySvg(island, otherSr, { interactive: false })}</g>`
        )
        .join("");
      layer.innerHTML = `
        <g class="arch-surrounding-pathways" opacity="0.34" pointer-events="none">
          ${surroundingUnitsHtml}
        </g>
        <g class="arch-active-pathway"></g>
      `;
      layer.dataset.builtIsland = island.id;
      layer.dataset.prevActiveUnit = "";
    }

    // Hide only the newly active unit's dimmed copy and restore the previously active unit's dimmed copy
    const prevUnit = layer.dataset.prevActiveUnit;
    if (prevUnit && Number(prevUnit) !== zoomedUnitId) {
      const prevEl = layer.querySelector(`.arch-surrounding-unit[data-surrounding-unit="${prevUnit}"]`);
      if (prevEl) prevEl.style.display = "";
    }
    const currDimEl = layer.querySelector(`.arch-surrounding-unit[data-surrounding-unit="${zoomedUnitId}"]`);
    if (currDimEl) currDimEl.style.display = "none";
    layer.dataset.prevActiveUnit = String(zoomedUnitId);

    // Swap ONLY the 10 interactive nodes for the newly active unit (clicks handled via single delegated listener)
    const activeGroup = layer.querySelector(".arch-active-pathway");
    if (activeGroup) {
      activeGroup.innerHTML = buildOnIslandPathwaySvg(island, sr, { interactive: true });
    }
  }

  // ===========================================================================
  // COMPACT FLOATING UNIT CONTROL BAR (replaces the old tall modal pathway card)
  // ===========================================================================
  function buildCompactUnitBarHtml(island, sr) {
    const { ISLANDS, UNITS_50 } = getData();
    const unit = UNITS_50.find((u) => u.id === sr.unitId);
    if (!unit) return "";

    const prog = cb.getUnitProgress(sr.unitId);
    const unitDone = cb.isUnitCompleted(sr.unitId);
    const unitUnlocked = cb.isUnitUnlocked(sr.unitId);
    const nextGlobalLesson = cb.getNextLessonNumber();
    const activeUnitId = Math.min(50, Math.max(1, Math.ceil(nextGlobalLesson / 10)));

    // Find next playable lesson inside this unit (or first lesson if all 10 conquered)
    let actionLesson = unit.startLesson;
    if (unitUnlocked) {
      const state = cb.getState();
      for (let l = unit.startLesson; l <= unit.endLesson; l++) {
        if (!state.completedLessons[l] && cb.isLessonUnlocked(l)) {
          actionLesson = l;
          break;
        }
      }
    }

    const prevIsland = ISLANDS[island.index - 1] || null;
    const nextIsland = ISLANDS[island.index + 1] || null;
    const prevUnitId = sr.unitId > island.unitStart
      ? sr.unitId - 1
      : prevIsland
        ? prevIsland.unitEnd
        : null;
    const nextUnitId = sr.unitId < island.unitEnd
      ? sr.unitId + 1
      : nextIsland
        ? nextIsland.unitStart
        : null;
    const prevCrossIsland = sr.unitId === island.unitStart && !!prevIsland;
    const nextCrossIsland = sr.unitId === island.unitEnd && !!nextIsland;
    const prevLabel = prevUnitId
      ? prevCrossIsland
        ? `${prevIsland.name} · Unit ${prevUnitId}`
        : `Unit ${prevUnitId}`
      : "";
    const nextLabel = nextUnitId
      ? nextCrossIsland
        ? `${nextIsland.name} · Unit ${nextUnitId}`
        : `Unit ${nextUnitId}`
      : "";
    const hasSeaToNext = (island.seaConnections || []).some((sc) => sc.fromUnit === sr.unitId);
    const hasSeaFromPrev = (island.seaConnections || []).some((sc) => sc.toUnit === sr.unitId);

    const statusBadge = !unitUnlocked
      ? `<span class="text-[10px] font-extrabold text-amber-200 whitespace-nowrap">Locked &middot; Preview</span>`
      : unitDone
        ? `<span class="text-[10px] font-extrabold text-amber-300 whitespace-nowrap">&starf; ${prog.done}/10 Conquered</span>`
        : `<span class="text-[10px] font-extrabold text-emerald-200 whitespace-nowrap">${prog.done}/10 Lessons</span>`;

    const unitGr = window.SugboGrammar && typeof window.SugboGrammar.getUnitGrammar === "function"
      ? window.SugboGrammar.getUnitGrammar(sr.unitId)
      : null;

    const seaHint = hasSeaToNext
      ? `Ferry to U${sr.unitId + 1}`
      : hasSeaFromPrev
        ? `Ferry from U${sr.unitId - 1}`
        : "";
    const grammarSubtitle = unitGr
      ? `${escapeHtml(unitGr.shortTitle)}`
      : "";
    const combinedSubtitle = [grammarSubtitle, seaHint].filter(Boolean).join(" &bull; ");

    const iconArrowLeft = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 19-7-7 7-7"/><path d="M19 12H5"/></svg>`;
    const iconChevLeft = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>`;
    const iconChevRight = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>`;
    const iconBook = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>`;
    const iconPlay = `<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" stroke="none" aria-hidden="true" class="shrink-0"><polygon points="6 3 20 12 6 21 6 3"/></svg>`;

    return `
      <div class="pointer-events-auto liquid-glass-ocean rounded-2xl sm:rounded-full px-2.5 sm:px-3.5 py-2 flex items-center justify-between gap-2 w-full shadow-xl">
        <div class="flex items-center gap-1.5 min-w-0">
          <button type="button" id="archZoomOutBtn" aria-label="Back to ${escapeHtml(island.name)} overview" title="Back to ${escapeHtml(island.name)} map"
                  class="liquid-glass-btn w-8 h-8 rounded-full flex items-center justify-center shrink-0">
            ${iconArrowLeft}
          </button>

          <div class="min-w-0">
            <div class="flex items-center gap-1.5 min-w-0">
              <span class="text-xs sm:text-sm font-black text-white leading-tight whitespace-nowrap">Unit ${sr.unitId}${sr.isCapital ? " &starf;" : ""}</span>
              ${statusBadge}
            </div>
            ${
              combinedSubtitle
                ? `<div class="text-[10px] sm:text-[11px] font-semibold text-white/85 truncate leading-tight mt-0.5">${combinedSubtitle}</div>`
                : ""
            }
          </div>
        </div>

        <div class="flex items-center gap-1 shrink-0">
          ${
            unitGr
              ? `<button type="button" id="archUnitGrammarBtn" data-grammar-unit="${sr.unitId}" data-grammar-lesson="${actionLesson}"
                         aria-label="Unit ${sr.unitId} Grammar Lessons" title="Unit ${sr.unitId} Grammar Lessons: ${escapeHtml(unitGr.shortTitle)}"
                         class="liquid-glass-btn w-7 h-7 sm:w-auto sm:px-2.5 sm:h-7 rounded-full flex items-center justify-center gap-1 text-[11px] font-extrabold text-white">
                   ${iconBook}
                   <span class="hidden sm:inline">Grammar</span>
                 </button>`
              : ""
          }
          ${
            prevUnitId
              ? `<button type="button" class="arch-step-unit-btn liquid-glass-btn w-7 h-7 rounded-full flex items-center justify-center" data-step-unit="${prevUnitId}" aria-label="${escapeHtml(prevLabel)}" title="${escapeHtml(prevLabel)}">
                   ${iconChevLeft}
                 </button>`
              : ""
          }
          ${
            nextUnitId
              ? `<button type="button" class="arch-step-unit-btn liquid-glass-btn w-7 h-7 rounded-full flex items-center justify-center" data-step-unit="${nextUnitId}" aria-label="${escapeHtml(nextLabel)}" title="${escapeHtml(nextLabel)}">
                   ${iconChevRight}
                 </button>`
              : ""
          }
          ${
            !unitUnlocked
              ? `<button type="button" id="archUnitPrimaryBtn" data-jump-unit="${activeUnitId}"
                         class="duo-btn px-3 py-1.5 rounded-full bg-amber-500 hover:bg-amber-400 text-white font-extrabold text-[11px] border-b-[3px] border-amber-700 whitespace-nowrap min-h-[32px] ml-0.5">
                   Go to U${activeUnitId}
                 </button>`
              : `<button type="button" id="archUnitPrimaryBtn" data-start-lesson="${actionLesson}"
                         class="duo-btn px-3 py-1.5 rounded-full bg-[#58cc02] hover:bg-[#4ec000] text-white font-extrabold text-[11px] border-b-[3px] border-[#3d8f02] flex items-center gap-1 whitespace-nowrap min-h-[32px] ml-0.5">
                   ${iconPlay}
                   <span>${formatLessonTag(actionLesson)}</span>
                 </button>`
          }
        </div>
      </div>
    `;
  }

  function updateSubregionPanel() {
    const slot = document.getElementById("archSubregionOverlay");
    if (!slot) return;
    const { ISLANDS } = getData();
    const island = ISLANDS[activeIslandIndex];
    if (!island || zoomedUnitId === null) {
      slot.innerHTML = "";
      slot.classList.add("hidden");
      return;
    }
    const sr = island.subregions.find((s) => s.unitId === zoomedUnitId);
    if (!sr) {
      slot.innerHTML = "";
      slot.classList.add("hidden");
      return;
    }
    slot.innerHTML = buildCompactUnitBarHtml(island, sr);
    slot.classList.remove("hidden");

    const zoomOutBtn = document.getElementById("archZoomOutBtn");
    if (zoomOutBtn) {
      zoomOutBtn.addEventListener("click", () => {
        if (window.SugboFX) window.SugboFX.click();
        resetOverviewZoom();
      });
    }

    const grammarBtn = document.getElementById("archUnitGrammarBtn");
    if (grammarBtn) {
      grammarBtn.addEventListener("click", () => {
        if (window.SugboFX) window.SugboFX.click();
        const uid = Number(grammarBtn.dataset.grammarUnit);
        const lNum = Number(grammarBtn.dataset.grammarLesson);
        if (cb && typeof cb.openGrammarGuide === "function") {
          cb.openGrammarGuide(uid, lNum || null);
        }
      });
    }

    slot.querySelectorAll(".arch-step-unit-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const uid = Number(btn.dataset.stepUnit);
        if (uid) focusUnitOnMap(uid);
      });
    });

    const primaryBtn = document.getElementById("archUnitPrimaryBtn");
    if (primaryBtn) {
      primaryBtn.addEventListener("click", () => {
        if (primaryBtn.dataset.jumpUnit) {
          focusUnitOnMap(Number(primaryBtn.dataset.jumpUnit));
          return;
        }
        const lNum = Number(primaryBtn.dataset.startLesson);
        if (lNum) {
          if (window.SugboFX) window.SugboFX.whoosh();
          cb.startLesson(lNum);
        }
      });
    }
  }

  // ===========================================================================
  // CULTURAL DISCOVERY MODAL
  // ===========================================================================
  function openCulturalModal(island, landmark) {
    const modal = document.getElementById("culturalModal");
    if (!modal) return;

    document.getElementById("culturalIslandBadge").textContent = `${island.name} • ${landmark.region}`;
    document.getElementById("culturalTitle").textContent = landmark.name;
    document.getElementById("culturalSummary").textContent = landmark.summary;
    const cebEl = document.getElementById("culturalPhraseCeb");
    if (cebEl) {
      if (window.SugboSentenceGloss && typeof window.SugboSentenceGloss.renderClickableSentence === "function") {
        cebEl.innerHTML = window.SugboSentenceGloss.renderClickableSentence(landmark.phraseCeb, {
          en: landmark.phraseEn || "",
          tl: landmark.phraseTl || "",
        });
      } else {
        cebEl.textContent = landmark.phraseCeb;
      }
    }
    document.getElementById("culturalPhraseEn").textContent = landmark.phraseEn;
    document.getElementById("culturalPhraseTl").textContent = landmark.phraseTl;

    modal.classList.remove("hidden");
    if (window.SugboFX) window.SugboFX.landmarkChime();
  }

  function bindCulturalModalOnce() {
    if (modalBound) return;
    modalBound = true;
    const modal = document.getElementById("culturalModal");
    const closeBtn = document.getElementById("closeCulturalModal");
    const doneBtn = document.getElementById("dismissCulturalModalBtn");
    if (closeBtn && modal) {
      closeBtn.addEventListener("click", () => modal.classList.add("hidden"));
    }
    if (doneBtn && modal) {
      doneBtn.addEventListener("click", () => modal.classList.add("hidden"));
    }
    if (modal) {
      modal.addEventListener("click", (e) => {
        if (e.target.id === "culturalModal") modal.classList.add("hidden");
      });
    }
  }

  // ===========================================================================
  // ISLAND SWITCHING, SUBREGION ZOOM & POINTER GESTURES
  // ===========================================================================
  function goToIsland(nextIndex, direction) {
    const { ISLANDS } = getData();
    if (nextIndex < 0 || nextIndex >= ISLANDS.length || nextIndex === activeIslandIndex) return;
    zoomedUnitId = null;
    activeIslandIndex = nextIndex;
    const ov = getOverviewViewBox(ISLANDS[activeIslandIndex]);
    currentViewBox = { x: ov.x, y: ov.y, w: ov.w, h: ov.h };
    targetViewBox = { x: ov.x, y: ov.y, w: ov.w, h: ov.h };
    slideAnimClass = direction > 0 ? "arch-slide-from-right" : "arch-slide-from-left";
    if (window.SugboFX) {
      window.SugboFX.sailWhoosh();
      if (Math.random() < 0.45) {
        setTimeout(() => window.SugboFX && window.SugboFX.seagull(true), 240);
      }
    }
    render();
  }

  function openSubregion(unitId, opts) {
    const { ISLANDS } = getData();
    const island = ISLANDS[activeIslandIndex];
    if (!island) return;
    const sr = island.subregions.find((s) => s.unitId === unitId);
    if (!sr) return;

    const isUnlocked = cb.isUnitUnlocked(unitId);
    zoomedUnitId = unitId;
    const box = transformBoxForSubregion(sr);
    if (window.SugboFX && !(opts && opts.silentSound)) {
      if (isUnlocked) window.SugboFX.conquerChime();
      else window.SugboFX.click();
    }
    updateOnMapPathwayLayer();
    updateSubregionPanel();
    updateShipsVisibility();
    animateViewBoxTo(box, 260);
  }

  function focusUnitOnMap(unitId) {
    const { ISLANDS } = getData();
    const targetIsland = ISLANDS.find((isl) => unitId >= isl.unitStart && unitId <= isl.unitEnd);
    if (!targetIsland) return;
    const crossedIsland = targetIsland.index !== activeIslandIndex;
    if (crossedIsland) {
      const dir = targetIsland.index > activeIslandIndex ? 1 : -1;
      activeIslandIndex = targetIsland.index;
      slideAnimClass = dir > 0 ? "arch-slide-from-right" : "arch-slide-from-left";
      const targetSr = targetIsland.subregions.find((s) => s.unitId === unitId);
      if (targetSr) {
        zoomedUnitId = unitId;
        const box = clampViewBox(transformBoxForSubregion(targetSr));
        currentViewBox = { x: box.x, y: box.y, w: box.w, h: box.h };
        targetViewBox = { x: box.x, y: box.y, w: box.w, h: box.h };
      } else {
        zoomedUnitId = null;
      }
      if (window.SugboFX) window.SugboFX.sailWhoosh();
      render();
      return;
    }
    openSubregion(unitId, { silentSound: false });
  }

  function focusActiveProgress() {
    if (!cb) return;
    const { ISLANDS } = getData();
    const nextL = cb.getNextLessonNumber();
    const nextUnitId = Math.min(50, Math.max(1, Math.ceil(nextL / 10)));
    const isl = ISLANDS.find((i) => nextUnitId >= i.unitStart && nextUnitId <= i.unitEnd);
    if (isl) {
      activeIslandIndex = isl.index;
    }
    zoomedUnitId = null;
    const ov = getOverviewViewBox(isl || ISLANDS[activeIslandIndex]);
    currentViewBox = { x: ov.x, y: ov.y, w: ov.w, h: ov.h };
    targetViewBox = { x: ov.x, y: ov.y, w: ov.w, h: ov.h };
  }

  function wireMapInteractions(island) {
    const viewport = document.getElementById("archipelagoViewport");
    const svg = document.getElementById("archipelagoSvg");
    if (!viewport || !svg) return;

    const pathwayLayer = document.getElementById("archipelagoActivePathwayLayer");
    if (pathwayLayer) {
      const handleNodeActivate = (e) => {
        if (pointerState.dragging) return;
        const nodeEl = e.target.closest(".arch-map-lesson-node");
        if (!nodeEl) return;
        e.stopPropagation();
        const lessonNum = Number(nodeEl.dataset.pathLesson);
        if (!cb.isLessonUnlocked(lessonNum)) {
          if (window.SugboFX) window.SugboFX.lockedThud();
          cb.showToast(`Complete Lesson ${formatLessonTag(lessonNum - 1)} first to unlock Lesson ${formatLessonTag(lessonNum)}!`);
          return;
        }
        if (window.SugboFX) window.SugboFX.whoosh();
        cb.startLesson(lessonNum);
      };
      pathwayLayer.addEventListener("click", handleNodeActivate);
      pathwayLayer.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          const nodeEl = e.target.closest(".arch-map-lesson-node");
          if (!nodeEl) return;
          e.preventDefault();
          handleNodeActivate(e);
        }
      });
    }

    svg.querySelectorAll(".arch-subregion, .arch-subregion-marker").forEach((el) => {
      const handler = (e) => {
        if (pointerState.dragging) return;
        e.stopPropagation();
        const unitId = Number(el.dataset.unitId);
        if (unitId) openSubregion(unitId);
      };
      el.addEventListener("click", handler);
      el.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handler(e);
        }
      });
    });

    svg.querySelectorAll(".arch-sea-route").forEach((el) => {
      const handler = (e) => {
        if (pointerState.dragging) return;
        e.stopPropagation();
        const fromU = Number(el.dataset.seaFrom);
        const toU = Number(el.dataset.seaTo);
        const target = zoomedUnitId === toU ? fromU : toU;
        if (window.SugboFX) window.SugboFX.sailWhoosh();
        if (target) openSubregion(target);
      };
      el.addEventListener("click", handler);
      el.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handler(e);
        }
      });
    });

    svg.querySelectorAll(".arch-landmark").forEach((el) => {
      const handler = (e) => {
        if (pointerState.dragging) return;
        e.stopPropagation();
        const lmId = el.dataset.landmarkId;
        const lm = island.landmarks.find((l) => l.id === lmId);
        if (lm) openCulturalModal(island, lm);
      };
      el.addEventListener("click", handler);
      el.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handler(e);
        }
      });
    });

    svg.querySelectorAll(".arch-ship-btn").forEach((el) => {
      const handler = (e) => {
        if (pointerState.dragging) return;
        e.stopPropagation();
        const tab = el.dataset.shipTab;
        const kind = el.dataset.shipKind || "ondemand";
        const isPirateShip = kind === "due" || kind === "pirate" || el.dataset.pirateSlot !== undefined;
        const shipIslandId = el.dataset.shipIsland || island.id;
        const shipId = el.dataset.pirateShipId || null;
        const slotIdx = el.dataset.pirateSlot !== undefined ? Number(el.dataset.pirateSlot) : null;
        let origin = null;
        if (e && Number.isFinite(e.clientX) && Number.isFinite(e.clientY) && (e.clientX !== 0 || e.clientY !== 0)) {
          origin = { x: e.clientX, y: e.clientY };
        } else if (typeof el.getBoundingClientRect === "function") {
          const r = el.getBoundingClientRect();
          origin = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        }
        if (cb && typeof cb.startIslandReview === "function") {
          cb.startIslandReview(
            shipIslandId,
            isPirateShip ? "pirate" : kind,
            origin,
            isPirateShip ? { shipId, slotIdx } : null
          );
        } else {
          if (window.SugboFX) {
            if (isPirateShip && typeof window.SugboFX.pirateHorn === "function") {
              window.SugboFX.pirateHorn();
            } else {
              window.SugboFX.boatBell();
            }
          }
          if (tab && cb && cb.openTab) {
            cb.openTab(tab);
          }
        }
      };
      el.addEventListener("click", handler);
      el.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handler(e);
        }
      });
    });

    svg.querySelectorAll(".arch-seagull-btn").forEach((el) => {
      el.addEventListener("click", (e) => {
        if (pointerState.dragging) return;
        e.stopPropagation();
        if (window.SugboFX) window.SugboFX.seagull(false);
      });
    });

    viewport.addEventListener(
      "wheel",
      (e) => {
        if (e.target.closest("#archSubregionOverlay")) return;
        e.preventDefault();
        const factor = e.deltaY < 0 ? 0.84 : 1.18;
        zoomByFactor(factor);
      },
      { passive: false }
    );

    svg.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      const ov = getOverviewViewBox(island);
      const isOverview = currentViewBox.w >= ov.w * 0.94 && zoomedUnitId === null;
      const rect = svg.getBoundingClientRect();
      pointerState = {
        active: true,
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        dragging: false,
        mode: isOverview ? "swipe" : "pan",
        startVb: Object.assign({}, currentViewBox),
        rectW: rect.width || window.innerWidth || 390,
        rectH: rect.height || window.innerHeight || 780,
      };
    });

    svg.addEventListener("pointermove", (e) => {
      if (!pointerState.active) return;
      const dx = e.clientX - pointerState.startX;
      const dy = e.clientY - pointerState.startY;
      if (!pointerState.dragging && Math.hypot(dx, dy) > 10) {
        pointerState.dragging = true;
        svg.classList.add("arch-camera-moving");
      }
      if (!pointerState.dragging) return;

      if (pointerState.mode === "swipe") {
        const clampedDx = Math.max(-110, Math.min(110, dx));
        svg.style.transform = `translate3d(${(clampedDx * 0.45).toFixed(1)}px, 0, 0)`;
      } else if (pointerState.mode === "pan") {
        if (pointerState.rectW > 0 && pointerState.rectH > 0) {
          const uniformScale = Math.max(
            pointerState.startVb.w / pointerState.rectW,
            pointerState.startVb.h / pointerState.rectH
          );
          applyViewBoxImmediate({
            x: pointerState.startVb.x - dx * uniformScale,
            y: pointerState.startVb.y - dy * uniformScale,
            w: pointerState.startVb.w,
            h: pointerState.startVb.h,
          }, svg, true);
        }
      }
    });

    const endPointer = (e) => {
      if (!pointerState.active) return;
      const dx = e.clientX - pointerState.startX;
      const wasSwipe = pointerState.mode === "swipe" && pointerState.dragging;
      const wasPan = pointerState.mode === "pan" && pointerState.dragging;
      svg.style.transform = "";
      if (!animFrameId) svg.classList.remove("arch-camera-moving");
      if (wasPan) updateZoomReadout();
      pointerState.active = false;
      setTimeout(() => {
        pointerState.dragging = false;
      }, 30);

      if (wasSwipe) {
        const { ISLANDS } = getData();
        if (dx < -52 && activeIslandIndex < ISLANDS.length - 1) {
          goToIsland(activeIslandIndex + 1, 1);
        } else if (dx > 52 && activeIslandIndex > 0) {
          goToIsland(activeIslandIndex - 1, -1);
        }
      }
    };

    svg.addEventListener("pointerup", endPointer);
    svg.addEventListener("pointercancel", endPointer);
    svg.addEventListener("pointerleave", endPointer);
  }

  function bindGlobalKeyboardOnce() {
    if (keyboardBound) return;
    keyboardBound = true;
    document.addEventListener("keydown", (e) => {
      if (!cb || cb.getState().activeTab !== "learn") return;
      const tag = document.activeElement && document.activeElement.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      const culturalModal = document.getElementById("culturalModal");
      if (culturalModal && !culturalModal.classList.contains("hidden")) {
        if (e.key === "Escape") culturalModal.classList.add("hidden");
        return;
      }

      if (e.key === "Escape" && zoomedUnitId !== null) {
        resetOverviewZoom();
        return;
      }
      if (zoomedUnitId === null) {
        const { ISLANDS } = getData();
        if (e.key === "ArrowRight" && activeIslandIndex < ISLANDS.length - 1) {
          goToIsland(activeIslandIndex + 1, 1);
        } else if (e.key === "ArrowLeft" && activeIslandIndex > 0) {
          goToIsland(activeIslandIndex - 1, -1);
        }
      }
    });
  }

  // ===========================================================================
  // MAIN FULL-SCREEN RENDER ENTRYPOINT
  // ===========================================================================
  function render() {
    const stage = document.getElementById("archipelagoStage");
    if (!stage || !cb) return;

    const { ISLANDS } = getData();
    const island = ISLANDS[activeIslandIndex] || ISLANDS[0];
    if (!island) return;

    const prog = getIslandProgress(island);
    const pct = prog.totalLessons > 0 ? Math.round((prog.lessonsDone / prog.totalLessons) * 100) : 0;
    const nextL = cb.getNextLessonNumber();
    const slideCls = slideAnimClass;
    slideAnimClass = "";
    if (zoomedUnitId === null) {
      const ov = getOverviewViewBox(island);
      currentViewBox = { x: ov.x, y: ov.y, w: ov.w, h: ov.h };
      targetViewBox = { x: ov.x, y: ov.y, w: ov.w, h: ov.h };
    }

    stage.innerHTML = `
      <!-- 100% FULL-SCREEN EDGE-TO-EDGE ANIMATED OCEAN & REALISTIC ISLAND VIEWPORT -->
      <div id="archipelagoViewport"
           class="fixed inset-0 w-screen h-[100dvh] overflow-hidden select-none"
           style="background: radial-gradient(circle at 50% 44%, ${island.oceanTheme.shallow} 0%, ${island.oceanTheme.mid} 48%, ${island.oceanTheme.deep} 100%);">

        <!-- Animated SVG Map Canvas -->
        <div id="archipelagoSvgWrap" class="w-full h-full ${slideCls}">
          ${buildIslandSvgHtml(island)}
        </div>

        <!-- Floating iOS Liquid Glass Sub-HUD Row -->
        <div class="fixed left-0 right-0 z-20 pointer-events-none px-2.5 sm:px-5 flex items-center"
             style="top: calc(env(safe-area-inset-top, 0px) + var(--map-progress-top, 4.3rem));">

          <!-- Full-Width Liquid Glass Island Progress & Quick Play Bar -->
          <div id="archIslandProgressBar" class="pointer-events-auto liquid-glass-ocean rounded-2xl sm:rounded-full px-3.5 sm:px-5 pt-2.5 pb-2 flex items-center justify-between gap-3 w-full min-w-0">
            <div class="min-w-0 flex-1">
              <div class="flex items-baseline justify-between gap-2 min-w-0">
                <div class="flex items-baseline gap-2 min-w-0">
                  <h2 class="text-sm sm:text-base font-black tracking-tight text-white leading-tight truncate">${escapeHtml(island.name)}</h2>
                  <span class="hidden sm:inline text-[11px] font-semibold text-white/80 whitespace-nowrap">Units ${island.unitStart}&ndash;${island.unitEnd}</span>
                </div>
                <span class="text-[10px] sm:text-[11px] font-bold text-white/85 whitespace-nowrap tabular-nums shrink-0">${pct}%</span>
              </div>
              <div class="text-[10px] sm:text-[11px] font-semibold text-white/85 leading-tight whitespace-nowrap mt-0.5 tabular-nums">
                ${prog.unitsConquered}/${prog.totalUnits} Units &middot; ${prog.lessonsDone}/${prog.totalLessons} Lessons
              </div>
              <div class="w-full h-1.5 rounded-full bg-white/20 overflow-hidden mt-1.5" aria-hidden="true">
                <div class="h-full rounded-full bg-[#58cc02] transition-all duration-300" style="width: ${pct}%"></div>
              </div>
            </div>

            <button type="button" id="archContinueNextBtn"
                    class="duo-btn px-3.5 py-1.5 rounded-full bg-[#58cc02] hover:bg-[#4ec000] text-white font-extrabold text-[11px] tracking-wide border-b-[3px] border-[#3d8f02] flex items-center gap-1.5 whitespace-nowrap shrink-0 min-h-[34px] shadow-md">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" stroke="none" aria-hidden="true" class="shrink-0"><polygon points="6 3 20 12 6 21 6 3"/></svg>
              <span>Play ${formatLessonTag(nextL)}</span>
            </button>
          </div>
        </div>

        <!-- Compact Floating Unit Bar (replaces the old tall modal drawer so the on-island pathway shines) -->
        <div id="archSubregionOverlay"
             class="hidden fixed left-2.5 right-2.5 sm:left-1/2 sm:-translate-x-1/2 sm:w-full sm:max-w-lg z-[25] pointer-events-none"
             style="bottom: calc(env(safe-area-inset-bottom, 0px) + 5.1rem); top: auto;"></div>
      </div>
    `;

    const continueBtn = document.getElementById("archContinueNextBtn");
    if (continueBtn) {
      continueBtn.addEventListener("click", () => {
        if (window.SugboFX) window.SugboFX.whoosh();
        cb.startLesson(nextL);
      });
    }

    bindHeaderZoomControlsOnce();
    wireMapInteractions(island);
    updateZoomReadout();
    updateOnMapPathwayLayer();
    updateSubregionPanel();
    updateShipsVisibility();
  }

  function bindHeaderZoomControlsOnce() {
    if (headerZoomBound) return;
    const zoomInBtn = document.getElementById("archZoomInCtrl");
    const zoomOutBtn = document.getElementById("archZoomOutCtrl");
    const zoomResetBtn = document.getElementById("archZoomResetCtrl");
    if (!zoomInBtn && !zoomOutBtn && !zoomResetBtn) return;
    headerZoomBound = true;

    if (zoomInBtn) {
      zoomInBtn.addEventListener("click", () => {
        if (window.SugboFX) window.SugboFX.click();
        zoomByFactor(0.76);
      });
    }
    if (zoomOutBtn) {
      zoomOutBtn.addEventListener("click", () => {
        if (window.SugboFX) window.SugboFX.click();
        zoomByFactor(1.3);
      });
    }
    if (zoomResetBtn) {
      zoomResetBtn.addEventListener("click", () => {
        if (window.SugboFX) window.SugboFX.click();
        resetOverviewZoom();
      });
    }
  }

  function bindResizeOnce() {
    if (resizeBound) return;
    resizeBound = true;
    window.addEventListener("resize", () => {
      if (!document.getElementById("archipelagoSvg")) return;
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        if (zoomedUnitId === null) {
          render();
        }
      }, 120);
    });
  }

  function init(callbacks) {
    cb = callbacks;
    bindCulturalModalOnce();
    bindGlobalKeyboardOnce();
    bindHeaderZoomControlsOnce();
    bindResizeOnce();
    focusActiveProgress();
  }

  window.SugboArchipelago = {
    init,
    render,
    focusActiveProgress,
    focusUnitOnMap,
    zoomOut: resetOverviewZoom,
    getActiveIslandIndex: () => activeIslandIndex,
  };
})();
