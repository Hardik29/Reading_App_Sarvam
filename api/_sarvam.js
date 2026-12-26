// Shared by the server functions: checks the access code and calls Sarvam. The Sarvam key never leaves the server.
// Needs in the server's settings: SARVAM_API_KEY and ACCESS_CODE (at least 12 letters).
const { createHash, timingSafeEqual } = require("node:crypto");

const LANGUAGES = {   // code: [name for the translator, Sarvam's code]
  en: ["English", "en-IN"],
  hi: ["Hindi (Devanagari)", "hi-IN"],
  bn: ["Bengali", "bn-IN"],
  mr: ["Marathi", "mr-IN"],
  ta: ["Tamil", "ta-IN"],
  te: ["Telugu", "te-IN"],
  kn: ["Kannada", "kn-IN"],
  pa: ["Punjabi (Gurmukhi)", "pa-IN"],
  or: ["Odia", "od-IN"],
};
const BOOK_TONES = ["calm", "warm", "funny", "adventure", "mystery", "sad", "serious", "devotional"];
const MOODS = ["calm", "tense", "sad", "happy", "excited"];

class Problem extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const hash = (text) => createHash("sha256").update(String(text)).digest();

// Wraps a function: only POST with the right code gets in, and every problem is answered as { error }.
const guarded = (work) => async (req, res) => {
  try {
    const { SARVAM_API_KEY, ACCESS_CODE } = process.env;
    if (req.method !== "POST") throw new Problem(405, "Only POST works here.");
    const missing = [!SARVAM_API_KEY && "SARVAM_API_KEY", !ACCESS_CODE && "ACCESS_CODE"].filter(Boolean);
    if (missing.length) throw new Problem(503, `The server is not set up yet. Missing: ${missing.join(" and ")}.`);
    if (ACCESS_CODE.length < 12) throw new Problem(503, "The server's ACCESS_CODE is too short: use at least 12 letters.");
    const body = req.body || {};
    if (!timingSafeEqual(hash(body.code), hash(ACCESS_CODE))) throw new Problem(401, "This access code is not right.");
    await work(body, res);
  } catch (e) {
    if (!(e instanceof Problem)) console.error(e);
    res.status(e.status || 500).json({ error: e instanceof Problem ? e.message : "Something went wrong on the server." });
  }
};

function languageOf({ lang }) {
  if (!Object.hasOwn(LANGUAGES, lang)) throw new Problem(400, "This language does not work yet.");
  const [name, sarvamCode] = LANGUAGES[lang];
  return { name, sarvamCode };
}

async function sarvam(path, body) {
  for (const wait of [2000, 6000, 0]) {
    const reply = await fetch((process.env.SARVAM_URL || "https://api.sarvam.ai") + path, {   // SARVAM_URL: only for the tests
      method: "POST",
      headers: { "Content-Type": "application/json", "api-subscription-key": process.env.SARVAM_API_KEY },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(90000),
    });
    if (reply.ok) return reply.json();
    console.error("Sarvam", reply.status, (await reply.text()).slice(0, 300));
    if (![429, 500, 503].includes(reply.status) || !wait) throw new Problem(502, `Sarvam did not do it (error ${reply.status}). Are there credits left?`);
    await new Promise((done) => setTimeout(done, wait));
  }
}

module.exports = { guarded, sarvam, Problem, languageOf, BOOK_TONES, MOODS };
