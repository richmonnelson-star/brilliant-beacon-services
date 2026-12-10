/* ==========================================================================
   Brilliant Beacon Services — contact.js
   Client-side validation + submission to /api/contact (Cloudflare Pages
   Function functions/api/contact.js). Server-side validation also happens
   there — client-side checks are a convenience, not a security boundary.

   Premium redesign (Dec 2026): adds property postcode, customer type and
   optional photos. Photos are resized/compressed on the visitor's device
   (max 1600px JPEG) and sent with the enquiry; the server emails them as
   attachments. Fields that aren't on a page are simply skipped, so older
   form markup keeps working.
   ========================================================================== */

(function () {
  "use strict";

  var form = document.getElementById("contact-form");
  if (!form) return;

  var MAX_PHOTOS = 5;
  var MAX_SIDE = 1600;
  var JPEG_QUALITY = 0.8;
  var MAX_TOTAL_BYTES = 6 * 1024 * 1024; // after compression, base64 included

  var statusEl = document.getElementById("form-status");
  var submitBtn = document.getElementById("contact-submit");
  var photosInput = document.getElementById("photos");
  var photoList = document.getElementById("photo-list");
  var photosWrap = document.getElementById("field-photos");

  function byId(id) { return document.getElementById(id); }

  var fields = {
    name: { input: byId("name"), wrap: byId("field-name") },
    email: { input: byId("email"), wrap: byId("field-email") },
    postcode: { input: byId("postcode"), wrap: byId("field-postcode") },
    service: { input: byId("service"), wrap: byId("field-service") },
    message: { input: byId("message"), wrap: byId("field-message") }
  };

  function setError(field, hasError) {
    if (field && field.wrap) field.wrap.classList.toggle("has-error", hasError);
    if (field && field.input) field.input.setAttribute("aria-invalid", hasError ? "true" : "false");
  }

  function isValidEmail(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  }

  // Loose UK postcode check (accepts with or without the space)
  function isValidPostcode(value) {
    return /^[A-Z]{1,2}[0-9][A-Z0-9]?\s?[0-9][A-Z]{2}$/i.test(value.trim());
  }

  function validate() {
    var valid = true;
    var firstBad = null;

    function check(field, ok) {
      if (!field || !field.input) return;
      setError(field, !ok);
      if (!ok) { valid = false; if (!firstBad) firstBad = field.input; }
    }

    check(fields.name, !!fields.name.input.value.trim());
    check(fields.email, isValidEmail(fields.email.input.value.trim()));
    if (fields.postcode.input) check(fields.postcode, isValidPostcode(fields.postcode.input.value));
    check(fields.service, !!fields.service.input.value);
    check(fields.message, !!fields.message.input.value.trim());

    if (photosInput && photosInput.files && photosInput.files.length > MAX_PHOTOS) {
      if (photosWrap) photosWrap.classList.add("has-error");
      valid = false;
      if (!firstBad) firstBad = photosInput;
    } else if (photosWrap) {
      photosWrap.classList.remove("has-error");
    }

    if (firstBad) firstBad.focus();
    return valid;
  }

  function showStatus(type, message) {
    statusEl.hidden = false;
    statusEl.className = "form-status " + type;
    statusEl.textContent = message;
  }

  /* ---------- Photos ---------- */
  if (photosInput && photoList) {
    photosInput.addEventListener("change", function () {
      photoList.innerHTML = "";
      var files = Array.prototype.slice.call(photosInput.files || []);
      files.forEach(function (f) {
        var li = document.createElement("li");
        li.textContent = f.name;
        photoList.appendChild(li);
      });
      if (photosWrap) photosWrap.classList.toggle("has-error", files.length > MAX_PHOTOS);
    });
  }

  function loadImage(file) {
    // createImageBitmap avoids blob: URLs (the site's CSP allows data: images only)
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
      return {
        filename: "photo-" + (index + 1) + ".jpg",
        content: dataUrl.split(",")[1]
      };
    });
  }

  function preparePhotos() {
    if (!photosInput || !photosInput.files || !photosInput.files.length) return Promise.resolve([]);
    var files = Array.prototype.slice.call(photosInput.files, 0, MAX_PHOTOS)
      .filter(function (f) { return /^image\//.test(f.type) || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name); });
    return Promise.all(files.map(function (f, i) {
      return compress(f, i).catch(function () { return null; }); // skip unreadable images
    })).then(function (list) {
      var out = [], total = 0;
      list.forEach(function (p) {
        if (!p) return;
        if (total + p.content.length > MAX_TOTAL_BYTES) return;
        total += p.content.length;
        out.push(p);
      });
      return out;
    });
  }

  /* ---------- Submit ---------- */
  form.addEventListener("submit", function (e) {
    e.preventDefault();

    if (!validate()) {
      showStatus("error", "Please check the highlighted fields and try again.");
      return;
    }

    // Honeypot check — if this hidden field has a value, silently treat as spam
    var honeypot = byId("company-website");
    if (honeypot && honeypot.value) {
      showStatus("success", "Thank you. Your enquiry has been sent successfully. We'll get back to you as soon as possible.");
      form.reset();
      return;
    }

    var preferredContactEl = byId("preferred-contact");
    var customerTypeEl = byId("customer-type");
    var telephoneEl = byId("telephone");

    submitBtn.disabled = true;
    showStatus("loading", photosInput && photosInput.files && photosInput.files.length ? "Preparing your photos..." : "Sending your enquiry...");

    preparePhotos()
      .then(function (photos) {
        showStatus("loading", "Sending your enquiry...");
        var payload = {
          name: fields.name.input.value.trim(),
          email: fields.email.input.value.trim(),
          telephone: telephoneEl ? telephoneEl.value.trim() : "",
          postcode: fields.postcode.input ? fields.postcode.input.value.trim().toUpperCase() : "",
          customerType: customerTypeEl ? customerTypeEl.value : "",
          preferredContact: preferredContactEl ? preferredContactEl.value : "",
          service: fields.service.input.value,
          message: fields.message.input.value.trim(),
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
        showStatus("success", "Thank you. Your enquiry has been sent successfully. We'll get back to you as soon as possible.");
        form.reset();
        if (photoList) photoList.innerHTML = "";
      })
      .catch(function () {
        showStatus("error", "We couldn't send your enquiry right now. Please try again or email us directly at info@brilliantbeaconservices.co.uk.");
      })
      .then(function () {
        submitBtn.disabled = false;
      });
  });
})();
