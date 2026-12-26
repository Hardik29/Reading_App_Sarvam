// POST { code, lang, text } -> the text read aloud (MP3)
const { guarded, sarvam, Problem } = require("./_sarvam.js");
const MAX_CHARS = 1000;

module.exports = guarded(async ({ text }, [, code, speaker], res) => {
  if (typeof text !== "string" || !text.trim()) throw new Problem(400, "There is nothing to read.");
  if (text.length > MAX_CHARS) throw new Problem(413, "This text is too long.");
  const { audios } = await sarvam("/text-to-speech",
    { text: text.replaceAll("डॉ॰", "डॉक्टर"), target_language_code: code, model: "bulbul:v4-flash", speaker, output_audio_codec: "mp3" });
  res.setHeader("Content-Type", "audio/mpeg");
  res.status(200).end(Buffer.from(audios[0], "base64"));
});
