const fs = require("fs");
const zlib = require("zlib");
const path = require("path");
const dir = __dirname;
const parts = [];
for (let i = 0; ; i++) {
  const f = path.join(dir, "gzb64_" + i);
  if (!fs.existsSync(f)) break;
  parts.push(fs.readFileSync(f, "utf8").trim());
}
if (!parts.length) { console.error("no parts"); process.exit(1); }
const b64 = parts.join("");
const gz = Buffer.from(b64, "base64");
const raw = zlib.gunzipSync(gz);
const out = path.join(dir, "..", "App.jsx");
fs.writeFileSync(out, raw);
console.log("Restored App.jsx", raw.length, "bytes");
