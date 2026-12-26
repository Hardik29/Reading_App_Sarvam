// POST { code, lang, text, book, mood } -> the text read aloud (MP3)
// The tone of the book picks the narrator and how the voice sounds; the mood of the paragraph changes that only a little.
// (The speed is set in the browser: js/features/speech.js.)
const { guarded, sarvam, Problem, languageOf, BOOK_TONES, MOODS } = require("./_sarvam.js");
const MAX_CHARS = 1000;

const NARRATORS = {   // "any" reads the tones that have no narrator of their own
  en: { any: "shubh_en_audiobook", warm: "shubh_en_narration_gentle", sad: "shubh_en_narration_gentle", mystery: "rustom_en_suspense", serious: "girish_en_documentary", devotional: "girish_en_devotional" },
  hi: { any: "shubh_hi_stories_mixed", adventure: "shubh_hi_stories_dramatic", mystery: "mukul_hi_suspense", serious: "anand_hi_documentary", devotional: "shubh_hi_devotional" },
  bn: { any: "bimal_bn_suspense" },
  mr: { any: "mukul_mr_stories", serious: "soham_mr_narration" },
  ta: { any: "vijay_ta_narration", mystery: "aravind_ta_suspense", serious: "senthil_ta_documentary" },
  te: { any: "chiranjeevi_te_stories", adventure: "harika_te_stories_dramatic", serious: "tarun_te_narration" },
  kn: { any: "prajwal_kn_narration" },
  pa: { any: "harpreet_pa_narration" },
  or: { any: "debasish_or_narration", serious: "prasanta_or_documentary" },
};
// [pitch, loudness]; Sarvam's normal is [0, 1]
const BOOK = { calm: [0, 1], warm: [0, 1], funny: [0.06, 1.05], adventure: [0.02, 1.1], mystery: [-0.06, 0.95], sad: [-0.05, 0.92], serious: [-0.02, 1], devotional: [-0.03, 0.97] };
// what a mood adds to the pitch and does to the loudness: always small, so a paragraph stays inside the book's tone
const MOOD = { calm: [0, 1], tense: [-0.03, 0.96], sad: [-0.04, 0.92], happy: [0.03, 1.04], excited: [0.04, 1.08] };

module.exports = guarded(async (body, res) => {
  const { text, book = "calm", mood = "calm" } = body, { sarvamCode } = languageOf(body);
  if (typeof text !== "string" || !text.trim()) throw new Problem(400, "There is nothing to read.");
  if (text.length > MAX_CHARS) throw new Problem(413, "This text is too long.");
  if (!BOOK_TONES.includes(book) || !MOODS.includes(mood)) throw new Problem(400, "This tone is not known.");
  const { audios } = await sarvam("/text-to-speech", {
    text: text.replaceAll("डॉ॰", "डॉक्टर"), target_language_code: sarvamCode, model: "bulbul:v4-flash", output_audio_codec: "mp3",
    speaker: NARRATORS[body.lang][book] || NARRATORS[body.lang].any,
    pitch: Number((BOOK[book][0] + MOOD[mood][0]).toFixed(2)),
    loudness: Number((BOOK[book][1] * MOOD[mood][1]).toFixed(2)),
  });
  res.setHeader("Content-Type", "audio/mpeg");
  res.status(200).end(Buffer.from(audios[0], "base64"));
});
