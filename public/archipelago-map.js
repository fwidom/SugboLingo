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
  // REVIEW & THREATENING PIRATE SHIP SVG RENDERERS + SINKING ANIMATION
  // ===========================================================================
  function renderPirateVesselBodySvg(flip, includeSmoke) {
    const smokeHtml = includeSmoke
      ? `
        <g pointer-events="none">
          <circle cx="18" cy="9" r="3.4" fill="rgba(248, 113, 113, 0.55)" class="arch-pirate-smoke"/>
          <circle cx="23" cy="6" r="2.6" fill="rgba(51, 65, 85, 0.62)" class="arch-pirate-smoke" style="animation-delay: 0.9s"/>
          <circle cx="-11" cy="10" r="2.8" fill="rgba(51, 65, 85, 0.52)" class="arch-pirate-smoke" style="animation-delay: 1.6s"/>
        </g>
      `
      : "";

    const pirateArt = `
      <g transform="scale(${flip}, 1)">
        ${smokeHtml}
        <!-- Sharp iron bowsprit & spiked ram aimed at the island -->
        <line x1="25" y1="6" x2="43" y2="-5" stroke="#475569" stroke-width="2.3" stroke-linecap="round"/>
        <polygon points="33,10 44,7 34,15" fill="#991b1b" stroke="#fca5a5" stroke-width="0.9" stroke-linejoin="round"/>
        <line x1="0" y1="-35" x2="39" y2="-3" stroke="rgba(248, 113, 113, 0.55)" stroke-width="1"/>
        <line x1="0" y1="-35" x2="-29" y2="5" stroke="rgba(148, 163, 184, 0.48)" stroke-width="1"/>

        <!-- Dark mast & yardarms -->
        <line x1="0" y1="12" x2="0" y2="-40" stroke="#0f172a" stroke-width="3.2" stroke-linecap="round"/>
        <line x1="-23" y1="-29" x2="23" y2="-29" stroke="#334155" stroke-width="2.3" stroke-linecap="round"/>
        <line x1="-16" y1="-37" x2="16" y2="-37" stroke="#334155" stroke-width="1.7" stroke-linecap="round"/>

        <!-- Tattered black pirate topsail -->
        <path d="M-14,-36 Q0,-38 14,-36 L16,-29 Q0,-31 -16,-29 Z" fill="#1e293b" stroke="#ef4444" stroke-width="1.2"/>

        <!-- Battle-worn black pirate mainsail with ragged lower edge -->
        <path d="M-22,-28 Q-26,-12 -21,4 L-12,1 L-5,5 L2,1 L10,5 L20,3 Q26,-12 22,-28 Q0,-31 -22,-28 Z"
              fill="#090d16" stroke="#ef4444" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M-20,-25 Q0,-28 20,-25" stroke="rgba(248, 113, 113, 0.65)" stroke-width="1.2" fill="none"/>

        <!-- Bold blood-red swallowtail Jolly Roger masthead pennant -->
        <path d="M0,-41 L20,-37.5 L14,-34 L20,-30.5 L0,-32 Z" fill="#dc2626" stroke="#fecaca" stroke-width="0.8" stroke-linejoin="round"/>

        <!-- Armored dark warship hull with raised stern & prow -->
        <path d="M-35,4 L-27,7 L23,7 L36,1 Q29,18 14,20.5 L-19,20.5 Q-32,18 -35,4 Z"
              fill="#0f172a" stroke="#ef4444" stroke-width="1.35" stroke-linejoin="round"/>
        <!-- Crimson war-paint sheer stripe -->
        <path d="M-31,9.5 Q0,12.5 32,8" stroke="#dc2626" stroke-width="2.5" fill="none" stroke-linecap="round"/>
        <!-- Glowing fiery cannon portholes -->
        <circle cx="-13" cy="14.5" r="2.3" fill="#f97316" stroke="#fef08a" stroke-width="0.85"/>
        <circle cx="0" cy="15.2" r="2.3" fill="#f97316" stroke="#fef08a" stroke-width="0.85"/>
        <circle cx="13" cy="14.5" r="2.3" fill="#f97316" stroke="#fef08a" stroke-width="0.85"/>
      </g>
    `;

    // Menacing Skull & Crossbones emblem with glowing red eyes (unflipped)
    const skullEmblem = `
      <g transform="translate(0, -13)" pointer-events="none">
        <!-- Crossbones -->
        <line x1="-10.5" y1="6" x2="10.5" y2="-4" stroke="#f8fafc" stroke-width="2.4" stroke-linecap="round"/>
        <line x1="-10.5" y1="-4" x2="10.5" y2="6" stroke="#f8fafc" stroke-width="2.4" stroke-linecap="round"/>
        <circle cx="-11" cy="6.2" r="1.5" fill="#f8fafc"/>
        <circle cx="11" cy="-4.2" r="1.5" fill="#f8fafc"/>
        <circle cx="-11" cy="-4.2" r="1.5" fill="#f8fafc"/>
        <circle cx="11" cy="6.2" r="1.5" fill="#f8fafc"/>
        <!-- Skull cranium & jaw -->
        <path d="M-6.8,-2.5 A6.8,6.4 0 1 1 6.8,-2.5 C6.8,0.6 5,2.2 4.3,3.5 L4.3,5.8 L-4.3,5.8 L-4.3,3.5 C-5,2.2 -6.8,0.6 -6.8,-2.5 Z"
              fill="#ffffff" stroke="#0f172a" stroke-width="0.9"/>
        <!-- Glowing crimson eye sockets -->
        <circle cx="-2.5" cy="-1.6" r="1.9" fill="#dc2626"/>
        <circle cx="2.5" cy="-1.6" r="1.9" fill="#dc2626"/>
        <circle cx="-2.5" cy="-1.6" r="0.7" fill="#fef08a"/>
        <circle cx="2.5" cy="-1.6" r="0.7" fill="#fef08a"/>
        <polygon points="0,0.5 -1.1,2.3 1.1,2.3" fill="#0f172a"/>
        <!-- Teeth notches -->
        <line x1="-1.6" y1="3.8" x2="-1.6" y2="5.8" stroke="#0f172a" stroke-width="0.85"/>
        <line x1="0" y1="3.8" x2="0" y2="5.8" stroke="#0f172a" stroke-width="0.85"/>
        <line x1="1.6" y1="3.8" x2="1.6" y2="5.8" stroke="#0f172a" stroke-width="0.85"/>
      </g>
    `;

    return pirateArt + skullEmblem;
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
      const shipDueLabel = shipDue > 99 ? "99+" : String(shipDue);
      const slotIdx = Number.isFinite(ship.slotIdx) ? ship.slotIdx : 0;
      const shipIdAttr = ship.shipId ? ` data-pirate-ship-id="${escapeHtml(ship.shipId)}"` : "";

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
        <g class="arch-ship-btn cursor-pointer" data-ship-tab="review" data-ship-kind="due" data-ship-island="${island.id}" data-pirate-slot="${slotIdx}"${shipIdAttr} role="button" tabindex="0" aria-label="Inspect pirate ship threatening ${escapeHtml(island.name)}: ${shipDue} assigned words for review" transform="translate(${x}, ${y}) scale(${shipScale})">
          <g class="arch-pirate-prowl" style="animation-delay: ${delay}">
            <!-- Pulsing crimson threat aura & target reticle -->
            <circle cx="0" cy="-6" r="46" fill="rgba(220, 38, 38, 0.20)" stroke="rgba(248, 113, 113, 0.88)" stroke-width="1.9" stroke-dasharray="7 5" class="arch-pirate-aura" pointer-events="none"/>
            <g stroke="rgba(254, 202, 202, 0.85)" stroke-width="1.5" stroke-linecap="round" pointer-events="none">
              <line x1="0" y1="-55" x2="0" y2="-48"/>
              <line x1="-49" y1="-6" x2="-42" y2="-6"/>
              <line x1="42" y1="-6" x2="49" y2="-6"/>
            </g>
            <!-- Dark turbulent crimson-tinted wake -->
            <ellipse cx="0" cy="22" rx="35" ry="6.8" fill="rgba(127, 29, 29, 0.36)" class="arch-wake-pulse"/>
            <path d="M-27,23 Q-10,26.5 0,23.5 Q12,21 27,23.5" stroke="rgba(252, 165, 165, 0.6)" stroke-width="1.5" fill="none" stroke-linecap="round"/>
            <circle cx="0" cy="-6" r="50" fill="transparent"/>
            ${renderPirateVesselBodySvg(flip, true)}
            <!-- Crimson Due Word Counter Badge -->
            <g transform="translate(26, -35)">
              <circle r="13" fill="#dc2626" stroke="#fef2f2" stroke-width="2"/>
              <text text-anchor="middle" y="3.8" fill="#ffffff" font-size="10" font-weight="900" font-family="Plus Jakarta Sans, sans-serif">${shipDueLabel}</text>
            </g>
            <!-- Urgent Threat Call-to-Action Pill -->
            <g transform="translate(0, 36)">
              <rect x="-46" y="-11" width="92" height="22" rx="11" fill="rgba(153, 27, 27, 0.94)" stroke="#fca5a5" stroke-width="1.35"/>
              <text text-anchor="middle" y="3.4" fill="#fef2f2" font-size="9.8" font-weight="900" letter-spacing="0.03em" font-family="Plus Jakarta Sans, sans-serif">⚔ DEFEND!</text>
            </g>
          </g>
        </g>
      `;
    }

    // Sleek On-Demand Review Vessel — reviews words strictly from this island
    const modernBoatArt = `
      <g transform="scale(${flip}, 1)">
        <!-- Slender silver mast & rigging -->
        <line x1="0" y1="11" x2="0" y2="-35" stroke="#e2e8f0" stroke-width="2.2" stroke-linecap="round"/>
        <line x1="0" y1="-31" x2="24" y2="8" stroke="rgba(186, 230, 253, 0.55)" stroke-width="1"/>
        <!-- Fore jib sail (translucent frosted ice-blue) -->
        <path d="M2,-30 Q16,-14 23,6 Q11,4 2,6 Z" fill="rgba(224, 242, 254, 0.84)" stroke="rgba(255, 255, 255, 0.88)" stroke-width="1.2" stroke-linejoin="round"/>
        <!-- Sculpted billowing main sail (luminous glass-white) -->
        <path d="M-2,-31 Q-22,-15 -22,6 Q-10,3 -2,6 Z" fill="rgba(255, 255, 255, 0.95)" stroke="rgba(186, 230, 253, 0.95)" stroke-width="1.3" stroke-linejoin="round"/>
        <!-- Subtle island accent trim band along mainsail -->
        <path d="M-19,0 Q-11,-2 -2,0" stroke="${accent}" stroke-width="2.1" fill="none" stroke-linecap="round" opacity="0.9"/>
        <!-- Clean masthead pennant -->
        <path d="M0,-35 L13,-31.5 L0,-28 Z" fill="${accent}" stroke="rgba(255,255,255,0.8)" stroke-width="0.7" stroke-linejoin="round"/>
        <!-- Modern sleek deep-navy hull with luminous sky-aqua sheer line -->
        <path d="M-30,9 L31,7 Q24,19 10,20 L-16,20 Q-26,18 -30,9 Z" fill="rgba(12, 42, 74, 0.94)" stroke="rgba(186, 230, 253, 0.85)" stroke-width="1.35" stroke-linejoin="round"/>
        <path d="M-26,11.5 Q0,13.5 27,10.5" stroke="#7dd3fc" stroke-width="1.6" fill="none" stroke-linecap="round" opacity="0.9"/>
      </g>
    `;

    return `
      <g class="arch-ship-btn cursor-pointer" data-ship-tab="review" data-ship-kind="ondemand" data-ship-island="${island.id}" role="button" tabindex="0" aria-label="Review ${escapeHtml(island.name)} words on demand (${escapeHtml(culture.name)})" transform="translate(${x}, ${y}) scale(${shipScale})">
        <g class="arch-ship-bob" style="animation-delay: ${delay}">
          <!-- Delicate ocean sheen ripple under hull -->
          <ellipse cx="0" cy="22" rx="30" ry="5.5" fill="rgba(186, 230, 253, 0.22)" class="arch-wake-pulse"/>
          <path d="M-22,23 Q-8,25.5 0,23.5 Q10,21.5 22,23.5" stroke="rgba(224, 242, 254, 0.52)" stroke-width="1.3" fill="none" stroke-linecap="round"/>
          <circle cx="0" cy="-4" r="44" fill="transparent"/>
          ${modernBoatArt}
          <!-- Frosted-glass circular review badge matching sea-ferry & header icons -->
          <g transform="translate(0, -10)">
            <circle r="11.5" fill="rgba(8, 38, 66, 0.88)" stroke="rgba(186, 230, 253, 0.92)" stroke-width="1.5"/>
            <g transform="scale(0.86)">${renderSailSymbolSvg("repeat", "#ffffff")}</g>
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
            ${renderPirateVesselBodySvg(flip, false)}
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
    const landmarksHtml = island.landmarks
      .map((lm, idx) => {
        let lx = lm.x;
        let ly = lm.y;
        island.subregions.forEach((sr) => {
          const dx = lx - sr.cx;
          const dy = ly - sr.cy;
          const dist = Math.hypot(dx, dy);
          if (dist < 22) {
            const ang = dist > 0.1 ? Math.atan2(dy, dx) : idx * 1.4;
            lx = sr.cx + Math.cos(ang) * 23;
            ly = sr.cy + Math.sin(ang) * 23;
          }
        });
        const unitIdAttr = lm.unitId != null ? String(lm.unitId) : "";
        return `
          <g class="arch-landmark cursor-pointer"
             data-landmark-id="${escapeHtml(lm.id)}"
             data-landmark-unit="${unitIdAttr}"
             data-overview-x="${lx.toFixed(1)}"
             data-overview-y="${ly.toFixed(1)}"
             data-zoom-x="${Number(lm.x).toFixed(1)}"
             data-zoom-y="${Number(lm.y).toFixed(1)}"
             style="transition: opacity 0.22s ease"
             role="button"
             tabindex="0"
             aria-label="Explore culture: ${escapeHtml(lm.name)}"
             transform="translate(${lx.toFixed(1)}, ${ly.toFixed(1)})">
            <g class="arch-landmark-scale">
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
    if (Array.isArray(pirateFleet)) {
      const visualPirateCount = Math.min(pirateSlots.length, pirateFleet.length);
      for (let pIdx = 0; pIdx < visualPirateCount; pIdx++) {
        const shipData = pirateFleet[pIdx];
        reviewShipsList.push({
          tab: "review",
          label: "Defend!",
          icon: "repeat",
          delay: `${(0.7 * (pIdx + 1)).toFixed(1)}s`,
          isDueShip: true,
          slotIdx: pIdx,
          shipId: shipData.id,
          shipDueCount: shipData.remaining,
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
          if (scaleEl) scaleEl.removeAttribute("transform");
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
    document.getElementById("culturalPhraseCeb").textContent = landmark.phraseCeb;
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
             style="top: calc(env(safe-area-inset-top, 0px) + 4.15rem);">

          <!-- Full-Width Liquid Glass Island Progress & Quick Play Bar -->
          <div class="pointer-events-auto liquid-glass-ocean rounded-2xl sm:rounded-full px-3.5 sm:px-5 py-2 flex items-center justify-between gap-3 w-full min-w-0">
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
