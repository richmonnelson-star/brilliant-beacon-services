/**
 * Brilliant Beacon Services — js/reviews.js
 * 1. Shows published reviews in any element with [data-reviews] (homepage + reviews.html).
 *    Optional data-reviews-limit="3". Summary goes into [data-reviews-summary].
 * 2. Handles the "Leave a review" form on reviews.html (#review-form).
 * Reviews come from /api/reviews, which only returns reviews the owner has approved.
 */
(function () {
  "use strict";

  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function stars(n) {
    var out = "";
    for (var i = 1; i <= 5; i++) out += '<span class="' + (i <= n ? "on" : "off") + '">★</span>';
    return '<span class="pb-stars" role="img" aria-label="' + n + ' out of 5 stars">' + out + "</span>";
  }
  function when(d) {
    var t = new Date(String(d || "").replace(" ", "T") + "Z");
    return isNaN(t.getTime()) ? "" : t.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  }
  function card(r) {
    var meta = [r.location, r.service].filter(Boolean).map(esc).join(" · ");
    return '<article class="pb-review">' + stars(r.rating) +
      "<blockquote><p>" + esc(r.comment) + "</p></blockquote>" +
      '<footer><strong>' + esc(r.name) + "</strong>" + (meta ? "<span>" + meta + "</span>" : "") +
      (r.date ? '<time datetime="' + esc(String(r.date).slice(0, 10)) + '">' + when(r.date) + "</time>" : "") +
      "</footer></article>";
  }

  var lists = document.querySelectorAll("[data-reviews]");
  var summaries = document.querySelectorAll("[data-reviews-summary]");
  if (lists.length || summaries.length) {
    fetch("/api/reviews", { headers: { Accept: "application/json" } })
      .then(function (r) { return r.ok ? r.json() : { reviews: [] }; })
      .then(function (data) {
        var reviews = (data && data.reviews) || [];
        if (!reviews.length) return; // keep the honest empty state already in the HTML
        Array.prototype.forEach.call(lists, function (el) {
          var limit = parseInt(el.getAttribute("data-reviews-limit"), 10) || reviews.length;
          el.innerHTML = reviews.slice(0, limit).map(card).join("");
          el.hidden = false;
          var empty = document.getElementById(el.getAttribute("data-reviews-empty") || "");
          if (empty) empty.hidden = true;
        });
        Array.prototype.forEach.call(summaries, function (el) {
          el.innerHTML = stars(Math.round(data.average)) + " <strong>" + esc(data.average.toFixed(1)) +
            "</strong> out of 5 from " + data.count + (data.count === 1 ? " review" : " reviews");
          el.hidden = false;
        });
      })
      .catch(function () { /* leave empty state */ });
  }

  /* ---------- Review form ---------- */
  var form = document.getElementById("review-form");
  if (!form) return;
  var statusEl = document.getElementById("review-status");
  var submit = document.getElementById("review-submit");
  function byId(id) { return document.getElementById(id); }
  function showStatus(type, msg) { statusEl.hidden = false; statusEl.className = "form-status " + type; statusEl.textContent = msg; }
  function mark(wrapId, bad) { var w = byId(wrapId); if (w) w.classList.toggle("has-error", bad); return !bad; }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var rating = form.querySelector('input[name="rating"]:checked');
    var ok = true;
    ok = mark("rf-name", !byId("rv-name").value.trim()) && ok;
    ok = mark("rf-email", !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(byId("rv-email").value.trim())) && ok;
    ok = mark("rf-rating", !rating) && ok;
    ok = mark("rf-comment", byId("rv-comment").value.trim().length < 10) && ok;
    if (!ok) { showStatus("error", "Please check the highlighted fields and try again."); return; }

    var payload = {
      name: byId("rv-name").value.trim(),
      email: byId("rv-email").value.trim(),
      location: byId("rv-location").value.trim(),
      service: byId("rv-service").value,
      rating: Number(rating.value),
      comment: byId("rv-comment").value.trim(),
      consent: byId("rv-consent").checked,
      "company-website": byId("rv-website").value
    };
    submit.disabled = true;
    showStatus("loading", "Sending your review...");
    fetch("/api/reviews", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (res) {
        submit.disabled = false;
        if (!res.ok) { showStatus("error", (res.d.details && res.d.details[0]) || "Sorry, your review couldn't be sent. Please try again or email info@brilliantbeaconservices.co.uk."); return; }
        form.reset();
        showStatus("success", payload.consent
          ? "Thank you! Your review has been sent. We check every review before it appears on the website."
          : "Thank you for your feedback. It has been sent privately to our team.");
      })
      .catch(function () { submit.disabled = false; showStatus("error", "Sorry, your review couldn't be sent. Please check your connection and try again."); });
  });
})();
