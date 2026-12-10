/**
 * Brilliant Beacon Services — functions/api/reviews.js (Cloudflare Pages Function)
 *
 * GET  /api/reviews  → published reviews only (status = 'approved' AND consent = 1),
 *                      plus the count and average rating. Public, cached 5 minutes.
 * POST /api/reviews  → a customer submits a review. It is saved as 'pending' in the
 *                      D1 table `reviews` and emailed to info@. NOTHING is shown on the
 *                      website until the owner approves it in /admin.html.
 *
 * Setup: run migrations/0002_reviews.sql once in the D1 console (see that file).
 * Uses the same DB binding and RESEND_API_KEY as functions/api/contact.js.
 * Until the table exists, GET returns an empty list and POST still emails the review.
 */

const RECIPIENT_EMAIL = "info@brilliantbeaconservices.co.uk";
const SERVICES = [
  "Home Maintenance", "Cleaning", "Wardrobe Repair & Assembly", "Painting",
  "Decoration", "Outdoor & Garden Maintenance", "Multiple Services", "Other"
];

function json(status, body, extraHeaders) {
  return new Response(JSON.stringify(body), {
    status,
    headers: Object.assign({ "Content-Type": "application/json" }, extraHeaders || {})
  });
}

/** "Sarah Thompson" → "Sarah T." so customers' full surnames are never published. */
function displayName(full) {
  const parts = String(full || "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "Customer";
  const first = parts[0].charAt(0).toUpperCase() + parts[0].slice(1);
  return parts.length > 1 ? `${first} ${parts[parts.length - 1].charAt(0).toUpperCase()}.` : first;
}

function validateReview(p) {
  const errors = [];
  const str = (v) => (typeof v === "string" ? v.trim() : "");
  const name = str(p.name), email = str(p.email), location = str(p.location),
        service = str(p.service), comment = str(p.comment);
  const rating = Number(p.rating);
  if (!name || name.length > 100) errors.push("A valid name is required.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) errors.push("A valid email address is required.");
  if (location.length > 60) errors.push("Location is too long.");
  if (service && !SERVICES.includes(service)) errors.push("Service is invalid.");
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) errors.push("Please choose a rating from 1 to 5.");
  if (comment.length < 10 || comment.length > 2000) errors.push("Please write between 10 and 2,000 characters.");
  return { errors, clean: { name, email, location, service, rating, comment, consent: p.consent === true ? 1 : 0 } };
}

export async function onRequestGet({ env }) {
  const empty = { success: true, reviews: [], count: 0, average: null };
  if (!env.DB) return json(200, empty);
  try {
    const { results } = await env.DB.prepare(
      `SELECT name, location, service, rating, comment, created_at
       FROM reviews WHERE status = 'approved' AND consent = 1
       ORDER BY created_at DESC LIMIT 60`
    ).all();
    const reviews = (results || []).map((r) => ({
      name: displayName(r.name), location: r.location || "", service: r.service || "",
      rating: r.rating, comment: r.comment, date: r.created_at
    }));
    const count = reviews.length;
    const average = count ? Math.round((reviews.reduce((s, r) => s + r.rating, 0) / count) * 10) / 10 : null;
    return json(200, { success: true, reviews, count, average }, { "Cache-Control": "public, max-age=300" });
  } catch (err) {
    // Table not created yet, or a temporary D1 problem: show the empty state.
    console.error("reviews GET:", err && err.message ? err.message : err);
    return json(200, empty);
  }
}

async function emailReview(r, env) {
  if (!env.RESEND_API_KEY) throw new Error("RESEND_API_KEY is not configured");
  const text = [
    "New customer review — waiting for your approval",
    "",
    `Rating: ${"★".repeat(r.rating)}${"☆".repeat(5 - r.rating)} (${r.rating}/5)`,
    `Name: ${r.name}`,
    `Email: ${r.email}`,
    `Area: ${r.location || "Not given"}`,
    `Service: ${r.service || "Not given"}`,
    `Happy to be published: ${r.consent ? "Yes" : "No — private feedback only"}`,
    "",
    r.comment,
    "",
    r.consent
      ? "Approve or reject it at https://brilliantbeaconservices.co.uk/admin.html (Reviews tab). It is NOT on the website until you approve it."
      : "The customer did not agree to publication, so this review can't be shown on the website."
  ].join("\n");
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.RESEND_API_KEY}` },
    body: JSON.stringify({
      from: "Brilliant Beacon Services <no-reply@brilliantbeaconservices.co.uk>",
      to: [RECIPIENT_EMAIL],
      reply_to: r.email,
      subject: `New ${r.rating}★ review from ${r.name}`,
      text
    })
  });
  if (!res.ok) throw new Error(`Resend ${res.status}`);
}

export async function onRequestPost({ request, env }) {
  const len = Number(request.headers.get("content-length") || 0);
  if (len > 20000) return json(413, { error: "Request too large" });
  let p;
  try { p = await request.json(); } catch (e) { return json(400, { error: "Invalid request body" }); }
  if (p && p["company-website"]) return json(200, { success: true }); // honeypot

  const { errors, clean } = validateReview(p || {});
  if (errors.length) return json(400, { error: "Validation failed", details: errors });

  let saved = false, emailed = false;
  if (env.DB) {
    try {
      await env.DB.prepare(
        `INSERT INTO reviews (name, email, location, service, rating, comment, consent)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).bind(clean.name, clean.email, clean.location || null, clean.service || null,
             clean.rating, clean.comment, clean.consent).run();
      saved = true;
    } catch (err) { console.error("reviews DB:", err && err.message ? err.message : err); }
  }
  try { await emailReview(clean, env); emailed = true; }
  catch (err) { console.error("reviews email:", err && err.message ? err.message : err); }

  if (saved || emailed) return json(200, { success: true });
  return json(502, { error: "Your review could not be sent. Please try again or email us." });
}
