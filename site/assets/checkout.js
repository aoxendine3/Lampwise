// Storefront checkout: a Stripe Payment Link (hosted by Stripe), so no secret and no server live here.
// Live: $99 launch price (regular $149), plus sales tax where it applies.
// The link is also written into index.html, so the Buy button works without this script.
const SOPHIA_CHECKOUT = { paymentLink: "https://buy.stripe.com/dRm28r9Fc0d207d8xAdIA03" };

(function () {
  const link = SOPHIA_CHECKOUT.paymentLink;
  if (!/^https:\/\/buy\.stripe\.com\/[A-Za-z0-9]+$/.test(link)) return;
  const a = document.getElementById("buy");
  if (a) { a.href = link; a.rel = "noopener"; }
})();
