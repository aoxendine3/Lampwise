// Thank-you page: Stripe sends the buyer here with ?session_id={CHECKOUT_SESSION_ID}.
// The page asks the fulfilment Worker for the licence issued to that checkout session.
//
// fulfilment: the deployed Worker's address, e.g. https://sophia-labs-fulfilment.<you>.workers.dev
//   Empty: the page still thanks the buyer and points to the download, without a licence.
const SOPHIA_FULFILMENT = {
  fulfilment: "https://sophia-labs-fulfilment.superanjox.workers.dev",
};

(function () {
  const base = (SOPHIA_FULFILMENT.fulfilment || "").trim().replace(/\/+$/, "");
  const status = document.getElementById("lic-status");
  const box = document.getElementById("lic-box");

  const params = new URLSearchParams(location.search);
  const sid = params.get("session_id") || "";
  // Keep the session ID out of bookmarks, history and anything the buyer copies from the bar.
  if (sid) history.replaceState(null, "", location.pathname);

  const say = (t) => { status.textContent = t; };

  if (!/^cs_(test|live)_[A-Za-z0-9]{10,200}$/.test(sid)) {
    say("This page needs the link Stripe sends you to after checkout. If you have paid, reply to your Stripe receipt and we will send your licence.");
    return;
  }
  if (!/^https:\/\/[a-z0-9.-]+\.workers\.dev$/.test(base)) {
    say("Your payment went through. Your licence will be sent to you by email shortly.");
    return;
  }

  let tries = 0;
  async function poll() {
    tries += 1;
    try {
      const res = await fetch(`${base}/licence?session_id=${encodeURIComponent(sid)}`, { cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer" });
      if (res.status === 200) {
        const data = await res.json();
        const ok = (k) => typeof k === "string" && /^SL1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(k);
        const list = (Array.isArray(data.licences) && data.licences.length ? data.licences : [{ name: "Sophia Labs", licence: data.licence }])
          .filter((l) => ok(l.licence));
        if (list.length) {
          show(list);
          // A bundle also buys Creator Studio: offer its download too.
          const studio = document.getElementById("studio-dl");
          if (studio && list.some((l) => l.product === "creator-studio")) studio.hidden = false;
          say(list.length > 1 ? "Here are your licence keys, one for each app." : "Here is your licence key.");
          return;
        }
      } else if (res.status !== 202) {
        throw new Error(String(res.status));
      }
    } catch (_) { /* network blip: retry below */ }
    if (tries < 20) { say("Confirming your payment with Stripe…"); setTimeout(poll, Math.min(1000 * tries, 4000)); }
    else say("This is taking longer than usual. Refresh in a minute, or reply to your Stripe receipt and we will send your licence.");
  }
  poll();

  // One block per key: a bundle buys two. The first block is the one already in the page.
  function show(list) {
    const tpl = box.cloneNode(true);
    box.replaceChildren();
    box.hidden = false;
    list.forEach((l, i) => {
      const part = tpl.cloneNode(true);
      part.hidden = false;
      part.removeAttribute("id");
      const ta = part.querySelector("textarea");
      ta.removeAttribute("id");
      ta.value = l.licence;
      ta.setAttribute("aria-label", `${l.name || "Licence"} key`);
      if (list.length > 1) {
        const h = document.createElement("h4");
        h.textContent = l.name || "Licence";
        part.prepend(h);
      }
      const [copy, save] = part.querySelectorAll("button");
      copy.removeAttribute("id"); save.removeAttribute("id");
      copy.addEventListener("click", async (e) => {
        try { await navigator.clipboard.writeText(ta.value); e.target.textContent = "Copied"; }
        catch (_) { ta.select(); e.target.textContent = "Press ⌘C to copy"; }
      });
      save.addEventListener("click", () => {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([ta.value + "\n"], { type: "text/plain" }));
        a.download = (l.name || "Sophia Labs").replace(/[^A-Za-z0-9]+/g, "") + "-licence.txt";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      });
      box.append(...part.childNodes);
      if (i < list.length - 1) box.append(document.createElement("hr"));
    });
  }
})();
