/* ==========================================================================
   Brilliant Beacon Services — premium.js  (premium redesign, Dec 2026)
   - Mobile navigation drawer + Services sub-menu
   - Homepage hero background video (muted, slowed, pausable, respects
     reduced-motion and data-saver preferences)
   - Project category filters
   External file on purpose: the site's CSP blocks inline scripts.
   ========================================================================== */
(function () {
  "use strict";

  /* ---------- Navigation ---------- */
  var toggle = document.querySelector(".pb-nav-toggle");
  var nav = document.getElementById("pb-nav");
  var backdrop = document.querySelector(".pb-nav-backdrop");

  function setNav(open) {
    if (!toggle || !nav) return;
    nav.classList.toggle("is-open", open);
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
    toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    if (backdrop) backdrop.classList.toggle("is-open", open);
    document.body.style.overflow = open ? "hidden" : "";
    if (open) {
      var first = nav.querySelector("a, button");
      if (first) first.focus();
    }
  }

  if (toggle && nav) {
    toggle.addEventListener("click", function () {
      setNav(!nav.classList.contains("is-open"));
    });
    if (backdrop) backdrop.addEventListener("click", function () { setNav(false); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && nav.classList.contains("is-open")) {
        setNav(false);
        toggle.focus();
      }
    });
    window.addEventListener("resize", function () {
      if (window.innerWidth > 1100 && nav.classList.contains("is-open")) setNav(false);
    });
  }

  document.querySelectorAll(".pb-sub-toggle").forEach(function (btn) {
    var item = btn.closest(".pb-has-sub");
    btn.addEventListener("click", function () {
      var open = !item.classList.contains("is-open");
      document.querySelectorAll(".pb-has-sub.is-open").forEach(function (o) {
        if (o !== item) {
          o.classList.remove("is-open");
          o.querySelector(".pb-sub-toggle").setAttribute("aria-expanded", "false");
        }
      });
      item.classList.toggle("is-open", open);
      btn.setAttribute("aria-expanded", open ? "true" : "false");
    });
  });
  document.addEventListener("click", function (e) {
    if (!e.target.closest(".pb-has-sub")) {
      document.querySelectorAll(".pb-has-sub.is-open").forEach(function (o) {
        o.classList.remove("is-open");
        o.querySelector(".pb-sub-toggle").setAttribute("aria-expanded", "false");
      });
    }
  });

  /* ---------- Hero video ---------- */
  var video = document.querySelector(".pb-hero-video");
  var vToggle = document.querySelector(".pb-video-toggle");
  if (video) {
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var saveData = navigator.connection && navigator.connection.saveData;
    var phone = window.matchMedia && window.matchMedia("(max-width: 700px)").matches;

    if (reduce || saveData || phone) {
      // Keep the poster image only; never download the video.
      video.removeAttribute("autoplay");
      if (vToggle) vToggle.hidden = true;
    } else {
      video.muted = true;
      video.playbackRate = 0.6;
      video.addEventListener("loadedmetadata", function () { video.playbackRate = 0.6; });
      video.addEventListener("play", function () { video.playbackRate = 0.6; });
      var p = video.play();
      if (p && p.catch) p.catch(function () { /* autoplay blocked: poster stays */ });
    }

    if (vToggle) {
      vToggle.addEventListener("click", function () {
        if (video.paused) {
          video.play();
          vToggle.setAttribute("aria-pressed", "false");
          vToggle.setAttribute("aria-label", "Pause background video");
        } else {
          video.pause();
          vToggle.setAttribute("aria-pressed", "true");
          vToggle.setAttribute("aria-label", "Play background video");
        }
      });
    }
  }

  /* ---------- Ambient section videos: load and play only when on screen ---------- */
  var ambient = document.querySelectorAll(".pb-ambient-video");
  if (ambient.length) {
    var calm = (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) ||
               (navigator.connection && navigator.connection.saveData);
    if (!calm && "IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          var v = en.target;
          if (en.isIntersecting) {
            v.muted = true;
            var pr = v.play();
            if (pr && pr.catch) pr.catch(function () {});
          } else {
            v.pause();
          }
        });
      }, { threshold: 0.25 });
      ambient.forEach(function (v) { io.observe(v); });
    }
  }

  /* ---------- Project filters ---------- */
  var filters = document.querySelectorAll(".pb-filter");
  if (filters.length) {
    var projects = document.querySelectorAll("[data-category]");
    filters.forEach(function (f) {
      f.addEventListener("click", function () {
        var cat = f.getAttribute("data-filter");
        filters.forEach(function (x) { x.setAttribute("aria-pressed", x === f ? "true" : "false"); });
        projects.forEach(function (p) {
          p.hidden = !(cat === "all" || p.getAttribute("data-category") === cat);
        });
      });
    });
  }
})();
