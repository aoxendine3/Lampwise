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
  const field = document.getElementById("lic");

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
        const { licence } = await res.json();
        if (typeof licence === "string" && /^SL1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(licence)) {
          field.value = licence;
          box.hidden = false;
          say("Here is your licence key.");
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

  document.getElementById("copy").addEventListener("click", async (e) => {
    try { await navigator.clipboard.writeText(field.value); e.target.textContent = "Copied"; }
    catch (_) { field.select(); e.target.textContent = "Press ⌘C to copy"; }
  });
  document.getElementById("save").addEventListener("click", () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([field.value + "\n"], { type: "text/plain" }));
    a.download = "SophiaLabs-licence.txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
})();
