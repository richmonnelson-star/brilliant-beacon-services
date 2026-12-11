/* ==========================================================================
   Brilliant Beacon Services — contact.js
   Two-step quote form (premium redesign, Dec 2026):
     Step 1 "The job"      → service tiles, description, postcode, photos
     Step 2 "Your details" → name, email, phone, customer type, contact pref.
   Photos are previewed as thumbnails (removable), resized on the visitor's
   device (max 1600px JPEG) and emailed to the team by /api/contact.
   Server-side validation in functions/api/contact.js is the real boundary;
   these checks are a convenience. Payload format is unchanged.
   CSP note: images may only be data: or same-origin, so previews use
   FileReader data URLs (no blob: URLs).
   ========================================================================== */

(function () {
  "use strict";

  var form = document.getElementById("contact-form");
  if (!form) return;

  var MAX_PHOTOS = 5;
  var MAX_SIDE = 1600;
  var JPEG_QUALITY = 0.8;
  var MAX_TOTAL_BYTES = 6 * 1024 * 1024; // after compression, base64 included

  function byId(id) { return document.getElementById(id); }
  function qs(sel, root) { return (root || form).querySelector(sel); }
  function qsa(sel, root) { return Array.prototype.slice.call((root || form).querySelectorAll(sel)); }

  var statusEl = byId("form-status");
  var submitBtn = byId("contact-submit");
  var photosInput = byId("photos");
  var photoList = byId("photo-list");
  var photosWrap = byId("field-photos");
  var successEl = byId("quote-success");
  var cardHead = byId("quote-card-head");
  var steps = qsa(".pb-step");
  var progress = qsa(".pb-progress li", document);
  var currentStep = 1;
  var selectedFiles = [];

  var stepped = steps.length > 1;
  if (stepped) form.classList.add("is-stepped");

  /* ---------- Helpers ---------- */
  function serviceValue() {
    var r = qs('input[name="service"]:checked');
    if (r) return r.value;
    var sel = byId("service");               // older markup fallback
    return sel ? sel.value : "";
  }
  function radioValue(name) {
    var r = qs('input[name="' + name + '"]:checked');
    if (r) return r.value;
    var legacy = byId(name === "customerType" ? "customer-type" : "preferred-contact");
    return legacy ? legacy.value : "";
  }
  function isValidEmail(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v); }
  function isValidPostcode(v) { return /^[A-Z]{1,2}[0-9][A-Z0-9]?\s?[0-9][A-Z]{2}$/i.test(v.trim()); }

  function setError(wrapId, input, bad) {
    var wrap = byId(wrapId);
    if (wrap) wrap.classList.toggle("has-error", bad);
    if (input) input.setAttribute("aria-invalid", bad ? "true" : "false");
    return !bad;
  }

  function showStatus(type, message) {
    if (!statusEl) return;
    statusEl.hidden = false;
    statusEl.className = "form-status " + type;
    statusEl.textContent = message;
  }
  function clearStatus() { if (statusEl) { statusEl.hidden = true; statusEl.textContent = ""; } }

  /* ---------- Validation per step ---------- */
  function validateStep(n) {
    var firstBad = null, ok;
    function mark(good, el) { if (!good && !firstBad) firstBad = el; return good; }
    var valid = true;

    if (n === 1 || !stepped) {
      var tile = qs('input[name="service"]');
      ok = setError("field-service", tile, !serviceValue());
      valid = mark(ok, tile) && valid;
      var msg = byId("message");
      ok = setError("field-message", msg, !msg.value.trim());
      valid = mark(ok, msg) && valid;
      var pc = byId("postcode");
      if (pc) { ok = setError("field-postcode", pc, !isValidPostcode(pc.value)); valid = mark(ok, pc) && valid; }
      if (photosWrap) photosWrap.classList.toggle("has-error", selectedFiles.length > MAX_PHOTOS);
    }
    if (n === 2 || !stepped) {
      var nm = byId("name");
      ok = setError("field-name", nm, !nm.value.trim());
      valid = mark(ok, nm) && valid;
      var em = byId("email");
      ok = setError("field-email", em, !isValidEmail(em.value.trim()));
      valid = mark(ok, em) && valid;
    }
    if (firstBad) firstBad.focus();
    return valid;
  }

  // Clear an error as soon as the visitor fixes it
  function clearErrorStatus() { if (statusEl && statusEl.classList.contains("error")) clearStatus(); }
  form.addEventListener("input", function (e) {
    clearErrorStatus();
    var wrap = e.target.closest && e.target.closest(".form-field.has-error");
    if (wrap) { wrap.classList.remove("has-error"); e.target.setAttribute("aria-invalid", "false"); }
  });
  form.addEventListener("change", function (e) {
    clearErrorStatus();
    if (e.target.name === "service") { var w = byId("field-service"); if (w) w.classList.remove("has-error"); }
  });
  var pcInput = byId("postcode");
  if (pcInput) pcInput.addEventListener("blur", function () { pcInput.value = pcInput.value.toUpperCase().trim(); });

  /* ---------- Steps ---------- */
  function goTo(n, focus) {
    currentStep = n;
    steps.forEach(function (s) {
      var active = Number(s.getAttribute("data-step")) === n;
      s.classList.toggle("is-active", active);
      s.setAttribute("aria-hidden", active ? "false" : "true");
    });
    progress.forEach(function (li) {
      var p = Number(li.getAttribute("data-progress"));
      li.classList.toggle("is-active", p === n);
      li.classList.toggle("is-done", p < n);
      if (p === n) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
    });
    clearStatus();
    if (focus) {
      var target = qs('.pb-step.is-active input:not([type="hidden"]):not(.pb-file-input), .pb-step.is-active textarea');
      if (target) target.focus({ preventScroll: true });
      var top = (cardHead || form).getBoundingClientRect().top + window.pageYOffset - 110;
      if (window.pageYOffset > top) window.scrollTo({ top: top, behavior: "smooth" });
    }
  }
  if (stepped) {
    goTo(1, false);
    qsa("[data-next]").forEach(function (b) {
      b.addEventListener("click", function () { if (validateStep(1)) goTo(2, true); });
    });
    qsa("[data-back]").forEach(function (b) {
      b.addEventListener("click", function () { goTo(1, true); });
    });
    // Enter in a step-1 text input moves on instead of submitting
    form.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && currentStep === 1 && e.target.tagName === "INPUT") {
        e.preventDefault(); if (validateStep(1)) goTo(2, true);
      }
    });
  }

  /* ---------- Photos with thumbnails ---------- */
  function renderThumbs() {
    if (!photoList) return;
    photoList.innerHTML = "";
    selectedFiles.forEach(function (file, i) {
      var li = document.createElement("li");
      li.className = "pb-thumb";
      var img = document.createElement("img");
      img.alt = "";
      img.width = 80; img.height = 80;
      var reader = new FileReader();
      reader.onload = function () { img.src = reader.result; };
      reader.readAsDataURL(file);
      var rm = document.createElement("button");
      rm.type = "button";
      rm.className = "pb-thumb-remove";
      rm.setAttribute("aria-label", "Remove photo " + (i + 1) + " (" + file.name + ")");
      rm.textContent = "×";
      rm.addEventListener("click", function () { selectedFiles.splice(i, 1); renderThumbs(); });
      li.appendChild(img); li.appendChild(rm);
      photoList.appendChild(li);
    });
    if (photosWrap) photosWrap.classList.toggle("has-photos", selectedFiles.length > 0);
    var dz = form.querySelector(".pb-dropzone strong");
    if (dz) dz.textContent = selectedFiles.length ? "Add more photos (" + selectedFiles.length + " of " + MAX_PHOTOS + ")" : "Add photos of the job";
  }
  if (photosInput) {
    photosInput.addEventListener("change", function () {
      var incoming = Array.prototype.slice.call(photosInput.files || []).filter(function (f) {
        return /^image\//.test(f.type) || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name);
      });
      var room = MAX_PHOTOS - selectedFiles.length;
      if (incoming.length > room) {
        if (photosWrap) photosWrap.classList.add("has-error");
        incoming = incoming.slice(0, Math.max(0, room));
      } else if (photosWrap) photosWrap.classList.remove("has-error");
      selectedFiles = selectedFiles.concat(incoming);
      photosInput.value = ""; // allow choosing the same file again later
      renderThumbs();
    });
    // Drag and drop onto the drop zone
    var dzl = form.querySelector(".pb-dropzone");
    if (dzl) {
      ["dragenter", "dragover"].forEach(function (ev) { dzl.addEventListener(ev, function (e) { e.preventDefault(); dzl.classList.add("is-over"); }); });
      ["dragleave", "drop"].forEach(function (ev) { dzl.addEventListener(ev, function (e) { e.preventDefault(); dzl.classList.remove("is-over"); }); });
      dzl.addEventListener("drop", function (e) {
        var files = Array.prototype.slice.call((e.dataTransfer && e.dataTransfer.files) || []).filter(function (f) { return /^image\//.test(f.type); });
        var room = MAX_PHOTOS - selectedFiles.length;
        if (files.length > room && photosWrap) photosWrap.classList.add("has-error");
        selectedFiles = selectedFiles.concat(files.slice(0, Math.max(0, room)));
        renderThumbs();
      });
    }
  }

  function loadImage(file) {
    if (window.createImageBitmap) {
      return createImageBitmap(file).catch(function () { return loadViaDataUrl(file); });
    }
    return loadViaDataUrl(file);
  }
  function loadViaDataUrl(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () {
        var img = new Image();
        img.onload = function () { resolve(img); };
        img.onerror = reject;
        img.src = reader.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }
  function compress(file, index) {
    return loadImage(file).then(function (img) {
      var w = img.width, h = img.height;
      var scale = Math.min(1, MAX_SIDE / Math.max(w, h));
      var canvas = document.createElement("canvas");
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      var dataUrl = canvas.toDataURL("image/jpeg", JPEG_QUALITY);
      return { filename: "photo-" + (index + 1) + ".jpg", content: dataUrl.split(",")[1] };
    });
  }
  function preparePhotos() {
    if (!selectedFiles.length) return Promise.resolve([]);
    return Promise.all(selectedFiles.slice(0, MAX_PHOTOS).map(function (f, i) {
      return compress(f, i).catch(function () { return null; });
    })).then(function (list) {
      var out = [], total = 0;
      list.forEach(function (p) {
        if (!p || total + p.content.length > MAX_TOTAL_BYTES) return;
        total += p.content.length; out.push(p);
      });
      return out;
    });
  }

  /* ---------- Success panel ---------- */
  function showSuccess(name, service) {
    if (!successEl) { showStatus("success", "Thank you. Your enquiry has been sent successfully. We'll get back to you as soon as possible."); return; }
    var first = (name || "").trim().split(/\s+/)[0];
    var n = successEl.querySelector("[data-success-name]");
    if (n) n.textContent = first ? ", " + first : "";
    var s = successEl.querySelector("[data-success-service]");
    if (s) s.textContent = service && service !== "Other / Not Sure" ? "a free quote for " + service.toLowerCase().replace("&", "and") : "a free quote";
    form.hidden = true;
    if (cardHead) cardHead.hidden = true;
    successEl.hidden = false;
    successEl.focus({ preventScroll: true });
    var top = successEl.getBoundingClientRect().top + window.pageYOffset - 120;
    if (Math.abs(window.pageYOffset - top) > 200) window.scrollTo({ top: top, behavior: "smooth" });
  }
  var restart = successEl && successEl.querySelector("[data-restart]");
  if (restart) restart.addEventListener("click", function () {
    form.reset(); selectedFiles = []; renderThumbs();
    successEl.hidden = true; form.hidden = false; if (cardHead) cardHead.hidden = false;
    if (stepped) goTo(1, true);
  });

  /* ---------- Submit ---------- */
  function setBusy(busy) {
    if (!submitBtn) return;
    submitBtn.disabled = busy;
    submitBtn.classList.toggle("is-busy", busy);
    var label = submitBtn.querySelector(".pb-btn-label");
    if (label) label.textContent = busy ? "Sending…" : "Request My Free Quote";
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (stepped && currentStep === 1) { if (validateStep(1)) goTo(2, true); return; }
    if (stepped && !validateStep(1)) { goTo(1, true); validateStep(1); showStatus("error", "Please check the job details first."); return; }
    if (!validateStep(stepped ? 2 : 0)) { showStatus("error", "Please check the highlighted fields and try again."); return; }

    var name = byId("name").value.trim();
    var service = serviceValue();

    var honeypot = byId("company-website");
    if (honeypot && honeypot.value) { showSuccess(name, service); return; }

    setBusy(true);
    showStatus("loading", selectedFiles.length ? "Preparing your photos…" : "Sending your request…");

    preparePhotos()
      .then(function (photos) {
        showStatus("loading", "Sending your request…");
        var tel = byId("telephone"), pc = byId("postcode");
        var payload = {
          name: name,
          email: byId("email").value.trim(),
          telephone: tel ? tel.value.trim() : "",
          postcode: pc ? pc.value.trim().toUpperCase() : "",
          customerType: radioValue("customerType"),
          preferredContact: radioValue("preferredContact"),
          service: service,
          message: byId("message").value.trim(),
          photos: photos,
          source: document.body.getAttribute("data-form-source") || "Website Contact Form"
        };
        return fetch("/api/contact", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });
      })
      .then(function (res) {
        if (!res.ok) throw new Error("Request failed");
        return res.json();
      })
      .then(function () {
        clearStatus();
        showSuccess(name, service);
        form.reset(); selectedFiles = []; renderThumbs();
        if (stepped) goTo(1, false);
      })
      .catch(function () {
        showStatus("error", "Sorry, we couldn't send your request just now. Please try again, call +44 7448 139783 or email info@brilliantbeaconservices.co.uk.");
      })
      .then(function () { setBusy(false); });
  });
})();
