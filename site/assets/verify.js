// Sophia Labs credential check. Runs entirely in the browser; nothing is sent anywhere.
// Must reproduce the app's canonical form exactly: Python json.dumps(sort_keys=True,
// separators=(",", ":"), ensure_ascii=False). JSON.stringify matches it for strings and
// integers; floats that are whole numbers differ ("1.0" in Python, "1" here), so the
// fields the app writes as floats are rendered with ".0" when they are whole.
"use strict";
const FLOAT_PATHS = new Set(["evidence.final_ewma", "evidence.gate"]);

function canon(v, path) {
  if (Array.isArray(v)) return "[" + v.map((x) => canon(x, path + "[]")).join(",") + "]";
  if (v && typeof v === "object") {
    return "{" + Object.keys(v).sort().map((k) =>
      JSON.stringify(k) + ":" + canon(v[k], path ? path + "." + k : k)).join(",") + "}";
  }
  if (typeof v === "number" && Number.isInteger(v) && FLOAT_PATHS.has(path)) return v.toFixed(1);
  return JSON.stringify(v);
}

const hex = (buf) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
const unhex = (s) => new Uint8Array(s.match(/../g).map((h) => parseInt(h, 16)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function check(env) {
  if (!env || typeof env.credential !== "object" || env.credential === null)
    return { valid: false, reason: "This is not a Sophia Labs credential file." };
  const body = new TextEncoder().encode(canon(env.credential, ""));
  if (hex(await crypto.subtle.digest("SHA-256", body)) !== env.sha256)
    return { valid: false, reason: "The contents were changed after the credential was issued." };
  if (!env.signature || !env.issuer_public_key)
    return { valid: false, reason: "The credential is unsigned: its contents are intact, but nothing proves who issued it." };
  if (!/^[0-9a-f]{64}$/.test(env.issuer_public_key))
    return { valid: false, reason: "The issuing key in the file is malformed." };
  let key;
  try {
    key = await crypto.subtle.importKey("raw", unhex(env.issuer_public_key), { name: "Ed25519" }, false, ["verify"]);
  } catch {
    return { valid: null, reason: "This browser cannot check Ed25519 signatures. Try a current version of Chrome, Edge, Firefox or Safari." };
  }
  let ok = false;
  try { ok = await crypto.subtle.verify({ name: "Ed25519" }, key, unb64(env.signature), body); } catch { ok = false; }
  return ok ? { valid: true, reason: "The signature and the contents check out." }
            : { valid: false, reason: "The signature does not match the issuing key." };
}

if (typeof document !== "undefined") {
const $ = (id) => document.getElementById(id);
  function show(res, env) {
    $("out").hidden = false;
    $("verdict").textContent = res.valid ? "Valid credential" : res.valid === null ? "Could not check" : "Not valid";
    $("verdict").className = res.valid ? "ok" : "bad";
    $("reason").textContent = res.reason;
    const dl = $("facts"); dl.replaceChildren();
    const c = env && env.credential;
    if (!res.valid || !c) return;
    const s = c.subject || {}, e = c.evidence || {};
    const rows = [
      ["Learner", c.learner], ["Subject", [s.code, s.title].filter(Boolean).join(" · ")],
      ["Credit hours", s.hours], ["Mastery score", e.final_ewma], ["Mastery gate", e.gate],
      ["Graded attempts", e.attempts], ["Issued", c.issued_at],
      ["Issuing key", env.issuer_public_key.slice(0, 16) + "…" + env.issuer_public_key.slice(-8)],
    ];
    for (const [k, v] of rows) {
      if (v === undefined || v === null || v === "") continue;
      const dt = document.createElement("dt"); dt.textContent = k;
      const dd = document.createElement("dd"); dd.textContent = String(v);
      dl.append(dt, dd);
    }
  }
  
  $("file").addEventListener("change", async () => {
    const f = $("file").files[0];
    if (f) $("paste").value = await f.text();
  });
  $("check").addEventListener("click", async () => {
    let env;
    try { env = JSON.parse($("paste").value); } catch { return show({ valid: false, reason: "That is not valid JSON." }); }
    show(await check(env), env);
  });
}

if (typeof module !== "undefined") module.exports = { canon, check };
