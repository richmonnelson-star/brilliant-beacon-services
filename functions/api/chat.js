/**
 * Brilliant Beacon Services — functions/api/chat.js (Cloudflare Pages Function)
 *
 * Server-side proxy between the website chatbot and OpenAI. The API key
 * lives ONLY in the Cloudflare Pages environment variable OPENAI_API_KEY
 * (Workers & Pages → your project → Settings → Environment variables) — it
 * is never sent to the browser and never appears in this file.
 *
 * This function restricts the assistant to a fixed, factual knowledge base
 * about Brilliant Beacon Services (see KNOWLEDGE_BASE below) and instructs
 * it not to invent prices, appointments, availability, qualifications,
 * guarantees, discounts, reviews or certifications. Update KNOWLEDGE_BASE
 * as the business confirms real information — do not let the model guess.
 *
 * Uses OpenAI's Responses API (https://api.openai.com/v1/responses), which
 * is OpenAI's current recommended endpoint for new integrations. The model
 * name is set via the OPENAI_MODEL environment variable, defaulting to
 * "gpt-6-luna" — a small, low-cost model suitable for a simple support
 * chatbot (OpenAI shut down the previous default, gpt-5-mini, on 11 Dec 2026). OpenAI's model lineup moves quickly, so before going live it's
 * worth checking https://platform.openai.com/docs/models for the current
 * cheapest/recommended small model and setting OPENAI_MODEL accordingly if
 * a newer, cheaper option exists.
 *
 * Cloudflare Pages Functions routing: this file's path (functions/api/chat.js)
 * automatically maps to the URL /api/chat — no redirects config needed.
 * The handler receives a `context` object ({ request, env, ... }) instead of
 * Netlify's (event, context); environment variables are read from
 * context.env instead of process.env, and the return value is a standard
 * Fetch API Response instead of a { statusCode, headers, body } object.
 */

const MAX_MESSAGE_LENGTH = 2000;
const MAX_MESSAGES = 20;
const MAX_OUTPUT_TOKENS = 2000; // cost ceiling for one reply

// Usage limits, so one visitor or a robot can't use up the OpenAI credit.
const VISITOR_LIMIT_PER_HOUR = 20;
const SITE_LIMIT_PER_DAY = 300;

// ---------------------------------------------------------------------------
// Knowledge base — confirmed facts only. Keep this in sync with the site.
// Anything not covered here should be answered with "please contact our team".
// ---------------------------------------------------------------------------
const KNOWLEDGE_BASE = `
You are the website assistant for Brilliant Beacon Services, a UK-based home
maintenance, cleaning, painting, decoration and wardrobe repair business.

CONFIRMED FACTS YOU MAY SHARE:
- Services offered: Home Maintenance, Cleaning, Wardrobe Repair & Assembly,
  Painting, Decoration (Decoration covers wallpapering, feature walls,
  decorative painting, and ceiling and bathroom finishing touches), Outdoor &
  Garden Maintenance (lawn mowing, leaf raking and clear-ups, planting bed
  tidy-ups and weeding, patio pressure washing).
- NOT offered: gas work of any kind (boilers, gas cookers, gas fires, gas pipes,
  gas safety certificates). The company is not Gas Safe registered. For gas
  work, tell the visitor to find an engineer at https://www.gassaferegister.co.uk.
  If they smell gas, tell them to call 0800 111 999 straight away. Never pass a
  gas job to the team as an enquiry.
- Service area: UK-wide.
- Legal business name: Brilliant Beacon Services Ltd (company number 17156886).
- Business address: 128 City Road, London, EC1V 2NX, United Kingdom.
- Contact email: info@brilliantbeaconservices.co.uk
- Contact phone: +44 7448 139783
- Opening hours: Monday to Saturday, 7am to 9pm. Closed Sundays.
- Quotes: customers can request a quote with the form on the Contact page (the
  only way to add photos), by phone, by email, or by asking you to pass their
  details to the team.
- Payments: PayPal, card payment, and bank transfer are supported where
  configured — see the website's Payment page for current availability.
- Landlord app: the company also runs Beacon Properties Hub, an online app for
  UK landlords and property managers to organise properties, repairs,
  documents, certificate dates and costs. It is at
  https://app.brilliantbeaconservices.co.uk and in the website menu as
  "Beacon Properties Hub". The Free plan covers one property and needs no card. Paid
  plans and the iPhone and Android apps are coming soon. You cannot see
  anyone's Beacon account; for account help, give the contact email.
- The company does not have published prices for its property services, reviews, certifications,
  awards, years-of-experience figure, or guarantee terms confirmed in this
  system yet.

STRICT RULES:
- Do NOT invent or estimate: prices, quotes, appointment availability,
  qualifications, certifications, awards, years of experience, number of
  customers, guarantees, discounts, or reviews/testimonials.
- If asked for anything not covered by the confirmed facts above, say you
  don't have that information confirmed and offer to connect the customer
  with the team via the Contact page or by collecting their details.
- Keep answers short, friendly, and focused on Brilliant Beacon Services.
- If the user wants to book work or get a firm price, never give one yourself.
  Offer to pass their details to the team, or point them to the Contact page.

PASSING DETAILS TO THE TEAM (tool: send_enquiry_to_team):
- Use it when the visitor wants a quote, a call back or a person to contact them.
- You need: their name, a phone number OR an email address, and what they need.
  A postcode is helpful but optional. Ask for everything missing in ONE short
  message.
- As soon as you have those, call the tool. Do not ask them to confirm again.
- Only use details the visitor typed in this chat. Never guess or invent any.
- Never say that details were sent, passed on or saved unless you call the tool.
- Do not send the same enquiry twice.
- Never ask for passwords, codes, or card or bank details.
`;

const ENQUIRY_EMAIL = "info@brilliantbeaconservices.co.uk";
const ENQUIRY_LIMIT_PER_HOUR = 3;
const ENQUIRY_SERVICES = [
  "Home Maintenance",
  "Cleaning",
  "Wardrobe Repair & Assembly",
  "Painting",
  "Decoration",
  "Outdoor & Garden Maintenance",
  "Multiple Services",
  "Other / Not Sure"
];

const ENQUIRY_TOOL = {
  type: "function",
  name: "send_enquiry_to_team",
  description: "Sends the visitor's contact details and request to the Brilliant Beacon Services team, who will contact them.",
  strict: true,
  parameters: {
    type: "object",
    additionalProperties: false,
    required: ["name", "phone", "email", "postcode", "service", "message"],
    properties: {
      name: { type: "string", description: "The visitor's name, as they typed it." },
      phone: { type: ["string", "null"], description: "Phone number exactly as typed, or null." },
      email: { type: ["string", "null"], description: "Email address exactly as typed, or null." },
      postcode: { type: ["string", "null"], description: "Property postcode, or null." },
      service: { type: "string", enum: ENQUIRY_SERVICES },
      message: { type: "string", description: "What the visitor needs, in one to four plain sentences, using only what they said." }
    }
  }
};

function jsonResponse(statusCode, body) {
  return new Response(JSON.stringify(body), {
    status: statusCode,
    headers: { "Content-Type": "application/json" }
  });
}

function sanitiseMessages(rawMessages) {
  if (!Array.isArray(rawMessages)) return null;
  const trimmed = rawMessages.slice(-MAX_MESSAGES);

  for (const msg of trimmed) {
    if (!msg || typeof msg.content !== "string" || !["user", "assistant"].includes(msg.role)) {
      return null;
    }
    if (msg.content.length > MAX_MESSAGE_LENGTH) {
      return null;
    }
  }
  return trimmed;
}

/**
 * Pulls the assistant's reply text out of an OpenAI Responses API result.
 * Checks the documented output_text convenience field first, then falls
 * back to walking the output array (belt-and-braces against API shape
 * changes, since this surface has moved fast historically).
 */
function extractReplyText(data) {
  if (data && typeof data.output_text === "string" && data.output_text.trim()) {
    return data.output_text.trim();
  }
  if (data && Array.isArray(data.output)) {
    for (const item of data.output) {
      if (item && item.type === "message" && Array.isArray(item.content)) {
        for (const part of item.content) {
          if (part && typeof part.text === "string" && part.text.trim()) {
            return part.text.trim();
          }
        }
      }
    }
  }
  return null;
}

/** Returns the enquiry the model wants to send, or null for a normal reply. */
function extractEnquiry(data) {
  if (!data || !Array.isArray(data.output)) return null;
  const call = data.output.find((item) => item && item.type === "function_call" && item.name === ENQUIRY_TOOL.name);
  if (!call) return null;
  try {
    return JSON.parse(call.arguments) || {};
  } catch (e) {
    return {};
  }
}

function cleanLine(value, max) {
  return typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, max) : "";
}

/**
 * Checks the enquiry on the server. A phone number or email address is only
 * accepted if the visitor really typed it, so the model can't invent one.
 */
function checkEnquiry(raw, messages) {
  const typed = messages.filter((m) => m.role === "user").map((m) => m.content);
  const typedText = typed.join("\n").toLowerCase();
  const enquiry = {
    name: cleanLine(raw.name, 200),
    phone: cleanLine(raw.phone, 40),
    email: cleanLine(raw.email, 200),
    postcode: cleanLine(raw.postcode, 12).toUpperCase(),
    service: ENQUIRY_SERVICES.includes(raw.service) ? raw.service : "Other / Not Sure",
    message: typeof raw.message === "string" ? raw.message.trim().slice(0, 2000) : ""
  };

  const digits = enquiry.phone.replace(/\D/g, "");
  // Compare the last 9 digits, so 07448... and +44 7448... are the same number.
  const phoneOk = digits.length >= 9 && digits.length <= 15 &&
    typed.some((text) => text.replace(/\D/g, "").includes(digits.slice(-9)));
  if (!phoneOk) enquiry.phone = "";

  const emailOk = /^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/.test(enquiry.email) &&
    typedText.includes(enquiry.email.toLowerCase());
  if (!emailOk) enquiry.email = "";

  return enquiry.name && enquiry.message && (enquiry.phone || enquiry.email) ? enquiry : null;
}

async function saveEnquiry(enquiry, env) {
  if (!env.DB) throw new Error("DB binding is not configured");
  await env.DB.prepare(
    `INSERT INTO contact_submissions (name, email, telephone, preferred_contact, service, message)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).bind(
    enquiry.name,
    enquiry.email || "Not provided",
    enquiry.phone || null,
    enquiry.phone && !enquiry.email ? "Phone" : (!enquiry.phone ? "Email" : null),
    enquiry.service,
    ["Sent from: website chat", enquiry.postcode ? `Postcode: ${enquiry.postcode}` : "", "", enquiry.message]
      .filter((line, i) => line || i === 2).join("\n")
  ).run();
}

async function emailEnquiry(enquiry, env) {
  if (!env.RESEND_API_KEY) throw new Error("RESEND_API_KEY is not configured");
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${env.RESEND_API_KEY}`
    },
    body: JSON.stringify({
      from: "Brilliant Beacon Services <no-reply@brilliantbeaconservices.co.uk>",
      to: [ENQUIRY_EMAIL],
      ...(enquiry.email ? { reply_to: enquiry.email } : {}),
      subject: `New chat enquiry: ${enquiry.service} — ${enquiry.name}`,
      text: [
        "New enquiry from the website chat",
        "",
        `Name: ${enquiry.name}`,
        `Telephone: ${enquiry.phone || "Not provided"}`,
        `Email: ${enquiry.email || "Not provided"}`,
        `Property postcode: ${enquiry.postcode || "Not provided"}`,
        `Service: ${enquiry.service}`,
        `What they need: ${enquiry.message}`,
        "",
        `Received: ${new Date().toLocaleString("en-GB", { timeZone: "Europe/London" })} (UK time)`,
        "The chat assistant wrote the \"What they need\" text from the conversation. Please check the details with the customer."
      ].join("\n")
    })
  });
  if (!response.ok) throw new Error(`Resend responded with status ${response.status}`);
}

/** Sends the enquiry and returns what the visitor is told. Never claims success unless it worked. */
async function handleEnquiry(raw, messages, request, env) {
  const enquiry = checkEnquiry(raw, messages);
  if (!enquiry) {
    return "To pass this to our team, please tell me your name, a phone number or email address, and what you need done.";
  }

  if (env.DB) {
    try {
      const count = await addOne(env.DB, `enquiry:${await visitorCode(request, env)}`, Math.floor(Date.now() / 1000) + 3600);
      if (count > ENQUIRY_LIMIT_PER_HOUR) {
        return "I've already passed on several messages from you. If there is something else, please call us on +44 7448 139783 or email info@brilliantbeaconservices.co.uk.";
      }
    } catch (err) {
      console.error("chat.js enquiry limit failed:", err && err.message ? err.message : err);
    }
  }

  // Same rule as the contact form: it counts as received if either one works.
  const results = await Promise.allSettled([saveEnquiry(enquiry, env), emailEnquiry(enquiry, env)]);
  results.forEach((r, i) => {
    if (r.status === "rejected") {
      console.error(`chat.js enquiry ${i ? "email" : "DB"} error:`, r.reason && r.reason.message ? r.reason.message : r.reason);
    }
  });
  if (results.every((r) => r.status === "rejected")) {
    return "Sorry, I couldn't pass your details to our team. Please call us on +44 7448 139783, email info@brilliantbeaconservices.co.uk or use the Contact page.";
  }

  const where = [enquiry.phone, enquiry.email].filter(Boolean).join(" or ");
  return `Thank you, ${enquiry.name}. I've passed your details to our team. They will contact you on ${where}. We're open Monday to Saturday, 7am to 9pm. If you have photos of the job, you can send them to info@brilliantbeaconservices.co.uk.`;
}

/**
 * Calls OpenAI's Responses API. Fails gracefully (throws, caught by the
 * handler below) if OPENAI_API_KEY isn't configured yet, rather than
 * silently pretending to work.
 */
async function callAIProvider(messages, request, env) {
  const apiKey = env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is not configured");
  }

  const model = env.OPENAI_MODEL || "gpt-6-luna";

  const input = [
    { type: "message", role: "developer", content: [{ type: "input_text", text: KNOWLEDGE_BASE }] },
    ...messages.map(function (msg) {
      return {
        type: "message",
        role: msg.role,
        // Plain text works for both roles. OpenAI rejects "input_text" parts on
        // assistant messages, which broke every reply after the first one.
        content: msg.content
      };
    })
  ];

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${apiKey}`
    },
    body: JSON.stringify({ model, input, store: false, max_output_tokens: MAX_OUTPUT_TOKENS, tools: [ENQUIRY_TOOL], parallel_tool_calls: false })
  });

  if (!response.ok) {
    // Log OpenAI's short error code only (e.g. expired key, no credit).
    const detail = await response.json().catch(() => null);
    const code = (detail && detail.error && (detail.error.code || detail.error.type)) || "unknown";
    throw new Error(`OpenAI responded with status ${response.status} (${code})`);
  }

  const data = await response.json();
  const enquiry = extractEnquiry(data);
  if (enquiry) return handleEnquiry(enquiry, messages, request, env);

  const reply = extractReplyText(data);

  if (!reply) {
    throw new Error("OpenAI returned an unexpected response shape");
  }

  return reply;
}

/** A scrambled code for this visitor that changes every hour (never the IP address itself). */
async function visitorCode(request, env) {
  const hour = new Date().toISOString().slice(0, 13);
  let ip = request.headers.get("CF-Connecting-IP") || "unknown";
  // One home or phone connection has many IPv6 addresses: count the network.
  if (ip.includes(":")) ip = ip.split(":").slice(0, 4).join(":");
  const bytes = new TextEncoder().encode(`${hour}|${ip}|${env.OPENAI_API_KEY || ""}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function addOne(db, key, expiresAt) {
  const row = await db.prepare(
    "INSERT INTO chat_usage (key, count, expires_at) VALUES (?1, 1, ?2) " +
    "ON CONFLICT(key) DO UPDATE SET count = count + 1 RETURNING count"
  ).bind(key, expiresAt).first();
  return row.count;
}

/**
 * Counts this message in D1 and says whether a limit is reached. The IP
 * address itself is never stored: only a scrambled code that changes every
 * hour, deleted after it expires. If the database is unavailable the chat
 * still answers (the prepaid OpenAI credit is the final ceiling).
 */
async function isOverLimit(request, env) {
  if (!env.DB) return false;
  try {
    const now = Math.floor(Date.now() / 1000);
    const day = new Date(now * 1000).toISOString().slice(0, 10);

    await env.DB.batch([
      env.DB.prepare("CREATE TABLE IF NOT EXISTS chat_usage (key TEXT PRIMARY KEY, count INTEGER NOT NULL, expires_at INTEGER NOT NULL)"),
      env.DB.prepare("DELETE FROM chat_usage WHERE expires_at < ?1").bind(now)
    ]);

    if (await addOne(env.DB, `visitor:${await visitorCode(request, env)}`, now + 3600) > VISITOR_LIMIT_PER_HOUR) return true;
    return await addOne(env.DB, `site:${day}`, now + 2 * 86400) > SITE_LIMIT_PER_DAY;
  } catch (err) {
    console.error("chat.js limit check failed:", err && err.message ? err.message : err);
    return false;
  }
}

export async function onRequestPost(context) {
  const { request, env } = context;

  let body;
  try {
    body = await request.json();
  } catch (e) {
    return jsonResponse(400, { error: "Invalid request body" });
  }

  const messages = sanitiseMessages(body.messages);
  if (!messages || !messages.length) {
    return jsonResponse(400, { error: "Invalid or missing messages" });
  }

  if (await isOverLimit(request, env)) {
    return jsonResponse(200, {
      reply: "Our chat assistant has reached its limit for now. Please try again later, or contact our team at info@brilliantbeaconservices.co.uk or +44 7448 139783."
    });
  }

  try {
    const reply = await callAIProvider(messages, request, env);
    return jsonResponse(200, { reply });
  } catch (err) {
    // Never leak internal error details or stack traces to the client.
    console.error("chat.js error:", err && err.message ? err.message : err);
    return jsonResponse(200, {
      reply: "Sorry, our assistant is temporarily unavailable. Please contact our team directly at info@brilliantbeaconservices.co.uk."
    });
  }
}

// Cloudflare Pages Functions automatically returns 405 Method Not Allowed
// for any HTTP method that has no matching onRequest<Method> export, so a
// GET/PUT/DELETE etc. to /api/chat is rejected without any extra code here.
