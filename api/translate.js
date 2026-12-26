// POST { code, lang, texts: [paragraph, ...], before: [[original, translation], ...] } -> { texts: [translation, ...] }
// before = the paragraphs just before, so the translator knows who is speaking.
const { guarded, sarvam, Problem, languageOf } = require("./_sarvam.js");
const MAX_CHARS = 6000;

const rules = (language) => `You translate a book into ${language} for ordinary adult readers.
Write natural, literary but easy ${language}, the way a good novelist in that language would.
Translate every sentence; add nothing, leave nothing out, explain nothing.
Keep men, women and names as they are in the book, and spell a name the same way every time, in the script of ${language}.
Each line is one paragraph. Reply with exactly as many lines as you were given: the translation of each line, and nothing else.`;

const isText = (x) => typeof x === "string";

async function translate(texts, before, language) {
  const messages = [{ role: "system", content: rules(language) }];
  before.forEach(([original, translation]) => messages.push({ role: "user", content: original }, { role: "assistant", content: translation }));
  messages.push({ role: "user", content: texts.join("\n") });
  const answer = (await sarvam("/v1/chat/completions",
    { model: "sarvam-105b", temperature: 0.2, max_tokens: 8000, reasoning_effort: null, messages })).choices[0];
  if (answer.finish_reason !== "stop") throw new Problem(502, "The translation was cut short.");
  const lines = answer.message.content.split("\n").map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean);
  if (lines.length === texts.length) return lines;
  if (texts.length === 1) return [lines.join(" ") || texts[0]];
  // the lines do not match: one paragraph at a time
  const out = [];
  for (const text of texts) out.push(...await translate([text], [...before, ...out.map((t, i) => [texts[i], t])].slice(-3), language));
  return out;
}

module.exports = guarded(async (body, res) => {
  const { texts, before = [] } = body, language = languageOf(body).name;
  const good = Array.isArray(texts) && texts.length > 0 && texts.length <= 10 && texts.every((t) => isText(t) && t.trim() && !t.includes("\n"))
    && Array.isArray(before) && before.length <= 3 && before.every((b) => Array.isArray(b) && b.length === 2 && b.every(isText));
  if (!good) throw new Problem(400, "There is nothing to translate.");
  if (texts.join("").length > MAX_CHARS || before.flat().join("").length > 4 * MAX_CHARS) throw new Problem(413, "This paragraph is too long.");
  res.status(200).json({ texts: await translate(texts, before, language) });
});
