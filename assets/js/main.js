/* ============================================================
   Mohammad Sadra Najafi — personal site
   ============================================================ */
(function () {
  "use strict";

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------------- theme ---------------- */
  var root = document.documentElement;
  var saved = null;
  try { saved = localStorage.getItem("msn-theme"); } catch (e) {}
  if (saved === "light" || saved === "dark") root.dataset.theme = saved;

  var themeToggle = document.getElementById("themeToggle");
  if (themeToggle) {
    themeToggle.addEventListener("click", function () {
      var next = root.dataset.theme === "light" ? "dark" : "light";
      root.dataset.theme = next;
      try { localStorage.setItem("msn-theme", next); } catch (e) {}
    });
  }

  /* ---------------- nav ---------------- */
  var nav = document.getElementById("nav");
  var navLinks = document.getElementById("navLinks");
  var menuToggle = document.getElementById("menuToggle");
  var progress = document.getElementById("progress");

  function onScroll() {
    var y = window.scrollY || window.pageYOffset;
    if (nav) nav.classList.toggle("scrolled", y > 8);
    if (progress) {
      var h = document.documentElement.scrollHeight - window.innerHeight;
      progress.style.width = (h > 0 ? Math.min(100, (y / h) * 100) : 0) + "%";
    }
    highlightNav(y);
  }

  var sections = [];
  document.querySelectorAll("main section[id]").forEach(function (s) {
    sections.push(s);
  });
  var linkEls = navLinks ? Array.prototype.slice.call(navLinks.querySelectorAll("a")) : [];

  function highlightNav(y) {
    var current = "";
    var probe = y + 140;
    for (var i = 0; i < sections.length; i++) {
      if (sections[i].offsetTop <= probe) current = sections[i].id;
    }
    linkEls.forEach(function (a) {
      a.classList.toggle("active", a.getAttribute("href") === "#" + current);
    });
  }

  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  if (menuToggle && navLinks) {
    menuToggle.addEventListener("click", function () {
      var open = navLinks.classList.toggle("open");
      menuToggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
    linkEls.forEach(function (a) {
      a.addEventListener("click", function () {
        navLinks.classList.remove("open");
        menuToggle.setAttribute("aria-expanded", "false");
      });
    });
    document.addEventListener("click", function (e) {
      if (!navLinks.contains(e.target) && !menuToggle.contains(e.target)) {
        navLinks.classList.remove("open");
        menuToggle.setAttribute("aria-expanded", "false");
      }
    });
  }

  /* ---------------- reveal on scroll ---------------- */
  var revealEls = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window && !reduceMotion) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("in");
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
    revealEls.forEach(function (el) { io.observe(el); });
  } else {
    revealEls.forEach(function (el) { el.classList.add("in"); });
  }

  /* ============================================================
     Scroll-driven 3D CT viewer backdrop
     Real axial brain-CT slices (vertex -> skull base) step with
     scroll like a PACS viewer. A segmentation front sweeps the
     slice and reveals the 3D Slicer labelmap (brain, hematoma,
     ventricles, midline, air) as the page moves down.
     ============================================================ */
  var scanField = document.getElementById("scanField");
  var scanMove = document.getElementById("scanMove");
  var scanLamp = document.querySelector(".scan-lamp");
  var scanSlice = document.getElementById("scanSlice");
  if (!scanField || !scanMove) return;

  var scanRaw = document.getElementById("scanRaw");
  var scanSeg = document.getElementById("scanSeg");
  var scanBeam = document.getElementById("scanBeam");
  var scanSegPct = document.getElementById("scanSegPct");
  var scanLegend = Array.prototype.slice.call(document.querySelectorAll("#scanLegend [data-seg]"));

  /* slice atlas: 7 x 4 cells, frame 0 = top of the head, 25 = skull base */
  var SCAN_FRAMES = 26;
  var SCAN_COLS = 7;
  var SCAN_ROWS = 4;
  /* per-frame segment bitmask: 1 brain, 2 ventricles, 4 hematoma, 8 air, 16+32 midline lines */
  var SCAN_PRESENCE = [5, 13, 5, 5, 5, 5, 7, 7, 55, 55, 7, 7, 7, 7, 7, 7, 7, 5, 1, 1, 1, 1, 1, 1, 1, 1];
  var SCAN_BITS = { brain: 1, vent: 2, hem: 4, air: 8, mid: 48 };

  var scanTarget = 0;
  var scanPos = 0;
  var scanLast = -1;
  var scanFrame = -1;
  var scanPct = -1;

  function scanClamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function scanSmooth(t) { return t * t * (3 - 2 * t); }
  function scanProgress() {
    var h = document.documentElement.scrollHeight - window.innerHeight;
    return h > 0 ? scanClamp((window.scrollY || 0) / h, 0, 1) : 0;
  }
  function pad3(n) { return ("00" + n).slice(-3); }

  function renderScan() {
    var p = scanPos;
    if (Math.abs(p - scanLast) < 0.0002) return;
    scanLast = p;

    var w = window.innerWidth;
    var h = window.innerHeight;
    var small = w < 900;

    /* vertical travel: the slab comes down from the top to the bottom of the screen */
    var ty = (small ? 0.34 + p * 0.22 : -0.15 + p * 0.47) * h;
    var tx = (small ? 0 : w * 0.28) + (p - 0.5) * (small ? 0 : w * 0.035);

    /* 3D tilt: the slab turns in perspective while it descends */
    var rx = 15 - p * 28;
    var ry = -18 + p * 32;
    var rz = -5 + p * 10;
    var sc = 1 + Math.sin(p * Math.PI) * 0.045;

    scanMove.style.transform =
      "translate(-50%, -50%) translate3d(" + tx.toFixed(2) + "px, " + ty.toFixed(2) + "px, 0) " +
      "rotateX(" + rx.toFixed(2) + "deg) rotateY(" + ry.toFixed(2) + "deg) rotateZ(" + rz.toFixed(2) + "deg) " +
      "scale(" + sc.toFixed(3) + ")";

    /* strong beside the hero copy, settles into the background behind the content */
    var y = window.scrollY || 0;
    var maxA = small ? 0.5 : (w < 1150 ? 0.86 : 0.95);
    var drop = small ? 0.3 : 0.55;
    var fade = scanSmooth(scanClamp((y - h * 0.3) / (h * 0.6), 0, 1));
    scanField.style.setProperty("--scan-a", (maxA - drop * fade).toFixed(3));

    /* lamp follows the slab with a little side drift */
    if (scanLamp) {
      var lx = (small ? 0 : w * 0.26) + (p - 0.5) * (small ? 0 : w * 0.03);
      var ly = (small ? 0.33 + p * 0.21 : -0.14 + p * 0.46) * h;
      scanLamp.style.transform = "translate(-50%, -50%) translate3d(" + lx.toFixed(2) + "px, " + ly.toFixed(2) + "px, 0)";
    }

    /* step through the volume: next slice each 1/26 of the scroll */
    var f = Math.floor(p * SCAN_FRAMES);
    if (f > SCAN_FRAMES - 1) f = SCAN_FRAMES - 1;
    if (f < 0) f = 0;
    if (f !== scanFrame) {
      scanFrame = f;
      var col = f % SCAN_COLS;
      var row = (f - col) / SCAN_COLS;
      var pos = (col / (SCAN_COLS - 1) * 100).toFixed(3) + "% " +
                (row / (SCAN_ROWS - 1) * 100).toFixed(3) + "%";
      if (scanRaw) scanRaw.style.backgroundPosition = pos;
      if (scanSeg) scanSeg.style.backgroundPosition = pos;
      if (scanSlice) scanSlice.textContent = "SLICE " + pad3(f + 1) + " / " + pad3(SCAN_FRAMES);
      var bits = SCAN_PRESENCE[f] || 0;
      scanLegend.forEach(function (el) {
        el.classList.toggle("off", (bits & SCAN_BITS[el.dataset.seg]) === 0);
      });
    }

    /* segmentation front: raw CT below the beam, labelmap above it */
    var reveal = scanSmooth(scanClamp((p - 0.02) / 0.78, 0, 1));
    if (scanSeg) scanSeg.style.clipPath = "inset(0 0 " + ((1 - reveal) * 100).toFixed(2) + "% 0)";
    if (scanBeam) {
      scanBeam.style.top = (reveal * 100).toFixed(2) + "%";
      scanBeam.style.opacity = reveal > 0.004 && reveal < 0.996 ? "1" : "0";
    }
    var pct = Math.round(reveal * 100);
    if (scanSegPct && pct !== scanPct) {
      scanPct = pct;
      scanSegPct.textContent = "SEG " + pct + "%";
    }
  }

  var scanRaf = null;
  function scanLoop() {
    scanRaf = requestAnimationFrame(scanLoop);
    if (document.hidden) return;
    scanTarget = scanProgress();
    scanPos += (scanTarget - scanPos) * 0.12;
    if (Math.abs(scanTarget - scanPos) < 0.0005) scanPos = scanTarget;
    renderScan();
  }

  function scanSync() {
    scanTarget = scanProgress();
    scanPos = scanTarget;
    scanLast = -1;
    renderScan();
  }

  scanSync();
  if (reduceMotion) {
    /* no animation: the backdrop simply follows the scroll position */
    window.addEventListener("scroll", scanSync, { passive: true });
    window.addEventListener("resize", scanSync);
  } else {
    scanRaf = requestAnimationFrame(scanLoop);
    window.addEventListener("resize", function () { scanLast = -1; });
  }
})();
