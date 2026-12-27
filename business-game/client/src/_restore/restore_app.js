#!/usr/bin/env node
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const dir = __dirname;
let b64 = "";
const single = path.join(dir, "app.jsx.gz.b64");
if (fs.existsSync(single)) {
  b64 = fs.readFileSync(single, "utf8");
} else {
  const parts = [0,1,2].map(i => path.join(dir, `app.jsx.gz.b64.${i}`));
  if (!parts.every(p => fs.existsSync(p))) {
    console.error("Missing gzip payload parts");
    process.exit(1);
  }
  b64 = parts.map(p => fs.readFileSync(p, "utf8")).join("");
}
b64 = b64.replace(/\s+/g, "");
const buf = zlib.gunzipSync(Buffer.from(b64, "base64"));
const out = path.join(dir, "..", "App.jsx");
fs.writeFileSync(out, buf);
console.log("Restored", out, buf.length, "bytes");
