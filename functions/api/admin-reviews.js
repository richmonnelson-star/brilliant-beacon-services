/**
 * Brilliant Beacon Services — functions/api/admin-reviews.js
 * Owner-only review moderation for /admin.html, protected by ADMIN_PASSWORD
 * (same X-Admin-Password header as admin-submissions.js).
 *
 * GET  → every review (pending, approved, rejected), newest first.
 * POST → { id, action: "approve" | "reject" | "pending" | "delete" }
 *        A review can only be approved if the customer gave consent to publish.
 */

function json(status, body) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function authorise(request, env) {
  if (!env.ADMIN_PASSWORD) return json(500, { error: "ADMIN_PASSWORD is not configured on the server." });
  const supplied = request.headers.get("X-Admin-Password") || "";
  if (!supplied || supplied !== env.ADMIN_PASSWORD) return json(401, { error: "Incorrect password." });
  if (!env.DB) return json(500, { error: "DB binding is not configured." });
  return null;
}

export async function onRequestGet({ request, env }) {
  const denied = authorise(request, env);
  if (denied) return denied;
  try {
    const { results } = await env.DB.prepare(
      `SELECT id, name, email, location, service, rating, comment, consent, status, created_at, reviewed_at
       FROM reviews ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END, created_at DESC`
    ).all();
    return json(200, { success: true, reviews: results || [] });
  } catch (err) {
    const msg = err && err.message ? err.message : String(err);
    if (/no such table/i.test(msg)) {
      return json(200, { success: true, reviews: [], setupNeeded: true });
    }
    return json(500, { error: "Could not read reviews: " + msg });
  }
}

export async function onRequestPost({ request, env }) {
  const denied = authorise(request, env);
  if (denied) return denied;
  let p;
  try { p = await request.json(); } catch (e) { return json(400, { error: "Invalid request body" }); }
  const id = Number(p && p.id);
  const action = p && p.action;
  if (!Number.isInteger(id) || id < 1) return json(400, { error: "Invalid review id." });

  try {
    if (action === "delete") {
      await env.DB.prepare("DELETE FROM reviews WHERE id = ?").bind(id).run();
      return json(200, { success: true });
    }
    const status = { approve: "approved", reject: "rejected", pending: "pending" }[action];
    if (!status) return json(400, { error: "Invalid action." });
    if (status === "approved") {
      const row = await env.DB.prepare("SELECT consent FROM reviews WHERE id = ?").bind(id).first();
      if (!row) return json(404, { error: "Review not found." });
      if (!row.consent) return json(400, { error: "This customer did not agree to publication, so it can't be approved." });
    }
    await env.DB.prepare("UPDATE reviews SET status = ?, reviewed_at = datetime('now') WHERE id = ?").bind(status, id).run();
    return json(200, { success: true });
  } catch (err) {
    return json(500, { error: "Could not update review: " + (err && err.message ? err.message : String(err)) });
  }
}
