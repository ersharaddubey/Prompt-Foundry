#!/usr/bin/env node
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const dir = __dirname;
const gzPath = path.join(dir, "app.jsx.gz.b64");
if (!fs.existsSync(gzPath)) {
  console.error("Missing app.jsx.gz.b64");
  process.exit(1);
}
const b64 = fs.readFileSync(gzPath, "utf8").trim();
const buf = zlib.gunzipSync(Buffer.from(b64, "base64"));
const out = path.join(dir, "..", "App.jsx");
fs.writeFileSync(out, buf);
console.log("Restored", out, buf.length, "bytes");
