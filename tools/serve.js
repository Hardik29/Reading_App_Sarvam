// Run the app with its server functions on this computer, like Vercel does:
//     node --env-file=.env tools/serve.js [port]
// .env needs SARVAM_API_KEY and ACCESS_CODE. Only this computer can open it.
const http = require("node:http"), fs = require("node:fs"), path = require("node:path");
const ROOT = path.resolve(__dirname, "..");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".mp3": "audio/mpeg", ".woff2": "font/woff2" };
const API = { "/api/translate": require("../api/translate.js"), "/api/speak": require("../api/speak.js"), "/api/tone": require("../api/tone.js") };

const server = http.createServer(async (req, res) => {
  const url = decodeURIComponent(new URL(req.url, "http://x").pathname);
  res.status = (n) => { res.statusCode = n; return res; };
  res.json = (data) => { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(data)); };
  if (API[url]) {
    let text = "";
    for await (const part of req.setEncoding("utf8")) text += part;
    try { req.body = JSON.parse(text || "{}"); } catch (e) { res.status(400).json({ error: "bad JSON" }); return; }
    API[url](req, res);
    return;
  }
  const file = path.join(ROOT, url === "/" ? "index.html" : url);
  if (!file.startsWith(ROOT + path.sep) || !TYPES[path.extname(file)] || !fs.existsSync(file)) { res.status(404).end(); return; }
  res.setHeader("Content-Type", TYPES[path.extname(file)]);
  fs.createReadStream(file).pipe(res);
});
server.listen(Number(process.argv[2] ?? 8000), "127.0.0.1", () => console.log(`http://localhost:${server.address().port}/`));
