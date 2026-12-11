/**
 * Brilliant Beacon Services — js/admin.js
 * Powers admin.html (the password-protected contact-enquiries viewer).
 * Kept as an external file (not inline) because the site's Content-Security-Policy
 * (see _headers) only allows scripts from 'self' — inline <script> blocks are blocked.
 */
(function () {
  var password = null;

  var loginScreen = document.getElementById('login-screen');
  var appScreen = document.getElementById('app-screen');
  var passwordInput = document.getElementById('password-input');
  var loginBtn = document.getElementById('login-btn');
  var loginError = document.getElementById('login-error');
  var logoutBtn = document.getElementById('logout-btn');
  var refreshBtn = document.getElementById('refresh-btn');
  var cardList = document.getElementById('card-list');
  var countLabel = document.getElementById('count-label');
  var emptyState = document.getElementById('empty-state');
  var errorState = document.getElementById('error-state');

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatDate(value) {
    if (!value) return '';
    var d = new Date(value);
    if (isNaN(d.getTime())) return escapeHtml(value);
    return d.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  }

  function renderSubmissions(list) {
    cardList.innerHTML = '';
    if (!list.length) {
      emptyState.hidden = false;
      countLabel.textContent = '';
      return;
    }
    emptyState.hidden = true;
    countLabel.textContent = list.length + (list.length === 1 ? ' enquiry' : ' enquiries');

    list.forEach(function (item) {
      var card = document.createElement('div');
      card.className = 'submission-card';

      var telephoneLine = item.telephone
        ? ' &middot; <a href="tel:' + escapeHtml(item.telephone) + '">' + escapeHtml(item.telephone) + '</a>'
        : '';
      var preferredLine = item.preferred_contact
        ? ' &middot; Prefers: ' + escapeHtml(item.preferred_contact)
        : '';

      card.innerHTML =
        '<div class="row1">' +
          '<span class="name">' + escapeHtml(item.name) + '</span>' +
          '<span class="date">' + formatDate(item.created_at) + '</span>' +
        '</div>' +
        '<div class="service-tag">' + escapeHtml(item.service) + '</div>' +
        '<div class="meta">' +
          '<a href="mailto:' + escapeHtml(item.email) + '">' + escapeHtml(item.email) + '</a>' +
          telephoneLine + preferredLine +
        '</div>' +
        '<div class="message">' + escapeHtml(item.message) + '</div>';

      cardList.appendChild(card);
    });
  }

  function loadSubmissions() {
    errorState.hidden = true;
    emptyState.hidden = true;
    countLabel.textContent = 'Loading…';

    fetch('/api/admin-submissions', {
      headers: { 'X-Admin-Password': password }
    })
      .then(function (res) {
        if (res.status === 401) {
          // Password was accepted before but server now rejects it (e.g.
          // it was rotated) — send back to the login screen.
          password = null;
          appScreen.hidden = true;
          logoutBtn.hidden = true;
          loginScreen.hidden = false;
          loginError.textContent = 'Session expired — please re-enter the password.';
          throw new Error('unauthorized');
        }
        return res.json().then(function (data) {
          if (!res.ok) throw new Error(data.error || 'Request failed');
          return data;
        });
      })
      .then(function (data) {
        renderSubmissions(data.submissions || []);
      })
      .catch(function (err) {
        if (err.message === 'unauthorized') return;
        countLabel.textContent = '';
        errorState.hidden = false;
        errorState.textContent = 'Could not load enquiries: ' + err.message;
      });
  }

  function attemptLogin() {
    var candidate = passwordInput.value;
    if (!candidate) return;

    loginBtn.disabled = true;
    loginError.textContent = '';

    fetch('/api/admin-submissions', {
      headers: { 'X-Admin-Password': candidate }
    })
      .then(function (res) {
        return res.json().then(function (data) { return { ok: res.ok, data: data }; });
      })
      .then(function (result) {
        loginBtn.disabled = false;
        if (!result.ok) {
          loginError.textContent = result.data.error || 'Incorrect password.';
          return;
        }
        password = candidate;
        passwordInput.value = '';
        loginScreen.hidden = true;
        appScreen.hidden = false;
        logoutBtn.hidden = false;
        renderSubmissions(result.data.submissions || []);
        loadReviews();
      })
      .catch(function () {
        loginBtn.disabled = false;
        loginError.textContent = 'Could not reach the server. Please try again.';
      });
  }


  /* ---------------- Reviews moderation ---------------- */
  var tabEnq = document.getElementById('tab-enquiries');
  var tabRev = document.getElementById('tab-reviews');
  var panelEnq = document.getElementById('panel-enquiries');
  var panelRev = document.getElementById('panel-reviews');
  var reviewList = document.getElementById('review-list');
  var reviewsCount = document.getElementById('reviews-count');
  var reviewsEmpty = document.getElementById('reviews-empty');
  var reviewsError = document.getElementById('reviews-error');
  var reviewsSetup = document.getElementById('reviews-setup');
  var pendingBadge = document.getElementById('pending-badge');

  function selectTab(which) {
    var rev = which === 'reviews';
    tabEnq.setAttribute('aria-selected', String(!rev));
    tabRev.setAttribute('aria-selected', String(rev));
    panelEnq.hidden = rev;
    panelRev.hidden = !rev;
  }
  tabEnq.addEventListener('click', function () { selectTab('enquiries'); });
  tabRev.addEventListener('click', function () { selectTab('reviews'); loadReviews(); });

  function starText(n) { var s = ''; for (var i = 1; i <= 5; i++) s += i <= n ? '★' : '☆'; return s; }

  function renderReviews(list) {
    reviewList.innerHTML = '';
    var pending = list.filter(function (r) { return r.status === 'pending' && r.consent; }).length;
    pendingBadge.hidden = !pending;
    pendingBadge.textContent = pending;
    reviewsEmpty.hidden = list.length > 0;
    reviewsCount.textContent = list.length ? list.length + (list.length === 1 ? ' review' : ' reviews') + (pending ? ' · ' + pending + ' waiting for approval' : '') : '';
    list.forEach(function (r) {
      var card = document.createElement('div');
      card.className = 'submission-card review-card';
      var consent = r.consent ? '' : '<span class="status-pill consent-no">Private, do not publish</span>';
      var meta = [r.location, r.service].filter(Boolean).map(escapeHtml).join(' &middot; ');
      card.innerHTML =
        '<div class="row1"><span class="name">' + escapeHtml(r.name) + '</span><span class="date">' + formatDate(r.created_at) + '</span></div>' +
        '<div><span class="status-pill status-' + escapeHtml(r.status) + '">' + escapeHtml(r.status) + '</span>' + consent +
        '<span class="stars" aria-label="' + r.rating + ' out of 5">' + starText(r.rating) + '</span></div>' +
        '<div class="meta"><a href="mailto:' + escapeHtml(r.email) + '">' + escapeHtml(r.email) + '</a>' + (meta ? ' &middot; ' + meta : '') + '</div>' +
        '<div class="message">' + escapeHtml(r.comment) + '</div>';
      var actions = document.createElement('div');
      actions.className = 'review-actions';
      function addBtn(label, cls, action) {
        var b = document.createElement('button');
        b.className = 'btn ' + cls; b.textContent = label;
        b.addEventListener('click', function () { moderate(r.id, action, b); });
        actions.appendChild(b);
      }
      if (r.status !== 'approved' && r.consent) addBtn('Approve & publish', 'approve', 'approve');
      if (r.status === 'approved') addBtn('Unpublish', 'reject', 'pending');
      if (r.status === 'pending') addBtn('Reject', 'reject', 'reject');
      addBtn('Delete', 'delete', 'delete');
      card.appendChild(actions);
      reviewList.appendChild(card);
    });
  }

  function loadReviews() {
    if (!password) return;
    reviewsError.hidden = true;
    reviewsCount.textContent = 'Loading…';
    fetch('/api/admin-reviews', { headers: { 'X-Admin-Password': password } })
      .then(function (res) { return res.json().then(function (d) { if (!res.ok) throw new Error(d.error || 'Request failed'); return d; }); })
      .then(function (d) { reviewsSetup.hidden = !d.setupNeeded; renderReviews(d.reviews || []); })
      .catch(function (err) { reviewsCount.textContent = ''; reviewsError.hidden = false; reviewsError.textContent = 'Could not load reviews: ' + err.message; });
  }

  function moderate(id, action, btn) {
    if (action === 'delete' && !window.confirm('Delete this review permanently? This cannot be undone.')) return;
    btn.disabled = true;
    fetch('/api/admin-reviews', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Admin-Password': password },
      body: JSON.stringify({ id: id, action: action })
    })
      .then(function (res) { return res.json().then(function (d) { if (!res.ok) throw new Error(d.error || 'Request failed'); }); })
      .then(loadReviews)
      .catch(function (err) { btn.disabled = false; window.alert('Could not update the review: ' + err.message); });
  }
  document.getElementById('reviews-refresh').addEventListener('click', loadReviews);

  loginBtn.addEventListener('click', attemptLogin);
  passwordInput.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') attemptLogin();
  });
  refreshBtn.addEventListener('click', loadSubmissions);
  logoutBtn.addEventListener('click', function () {
    password = null;
    appScreen.hidden = true;
    logoutBtn.hidden = true;
    loginScreen.hidden = false;
  });
})();
