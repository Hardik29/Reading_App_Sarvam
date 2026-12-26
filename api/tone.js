// The tone of a book, and the mood of its paragraphs.
// POST { code, texts: [part of the book, ...] } -> { tone }
// POST { code, book: tone, texts: [paragraph, ...] } -> { moods: [mood, ...] }
const { guarded, sarvam, Problem, BOOK_TONES, MOODS } = require("./_sarvam.js");

const BOOK_RULES = `You choose how a narrator should read a whole book aloud. You get a few parts from different places in one book.
First say in one short sentence what kind of book it is and what happens in it. Then, on a new line, write only the word that fits the whole book best:
mystery (crimes, detectives, secrets, fear, also when there are witty lines), adventure (journeys, danger, action), sad (loss, grief),
funny (written above all to make people laugh), warm (family, love, friendship, stories for children), devotional (prayer, faith, scripture),
serious (facts, history, science, business, advice), calm (quiet stories, nature, thoughts, anything else).`;

async function ask(rules, text) {
  const messages = [{ role: "system", content: rules }, { role: "user", content: text }];
  const answer = await sarvam("/v1/chat/completions", { model: "sarvam-105b", temperature: 0, max_tokens: 400, reasoning_effort: null, messages });
  return String(answer.choices[0].message.content).toLowerCase();
}

module.exports = guarded(async ({ texts, book }, res) => {
  const good = Array.isArray(texts) && texts.length > 0 && texts.length <= 12 && texts.every((t) => typeof t === "string" && t.length <= 800);
  if (!good) throw new Problem(400, "There is nothing to read the tone from.");
  if (!book) {
    const answer = await ask(BOOK_RULES, texts.map((t, i) => `Part ${i + 1}:\n${t}`).join("\n\n"));
    const last = answer.trim().split("\n").pop();
    res.status(200).json({ tone: BOOK_TONES.find((x) => last.includes(x)) || "calm" });
    return;
  }
  if (!BOOK_TONES.includes(book)) throw new Problem(400, "This tone is not known.");
  const answer = await ask(`You help a narrator read a book aloud. The tone of the whole book is: ${book}. You get ${texts.length} numbered paragraphs.
For each one give its mood, one of: ${MOODS.join(", ")}. Say calm when nothing stands out. Reply with one line for each paragraph, like "1 calm", and nothing else.`,
  texts.map((t, i) => `${i + 1}. ${t.replace(/\s+/g, " ")}`).join("\n"));
  const moods = texts.map(() => "calm");
  for (const [, n, word] of answer.matchAll(/(\d+)[.:)\s-]+([a-z]+)/g)) if (moods[n - 1] && MOODS.includes(word)) moods[n - 1] = word;
  res.status(200).json({ moods });
});
