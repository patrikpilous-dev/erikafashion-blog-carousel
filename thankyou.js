/* Atribuce trzeb blogovemu carouselu — Erika Fashion (port z Chlorita, 11. 12. 2026)
 *
 * Bezi jen na dekovaci strance (Navrhar sablon → HTML editor → zalozka
 * "Dokoncena objednavka"). Vezme produkty, na ktere clovek behem navstevy
 * kliknul v carouselu (sessionStorage "ppcar_clicks", uklada carousel.js),
 * spari je s tim, co skutecne koupil, a posle do GA4 udalost
 * "blog_carousel_purchase" se skutecnou trzbou, zvlast za kazdy clanek.
 *
 * Proc: Shoptet posila vlastni purchase bez naseho item_list_id, takze GA4
 * trzbu k carouselu neprirazuje (Zakoupene polozky a Trzba v sestave = 0).
 *
 * Parovani: carousel uklada kod produktu (149914), v objednavce je kod
 * varianty (149914/M). Sedi, kdyz je cast kodu pred lomitkem stejna,
 * nebo kdyz order.content[].id odpovida kodu.
 */
(function () {
  "use strict";

  if (window.__ppcarThankYou) return;
  window.__ppcarThankYou = true;

  var GA_ID = "G-BK3STSKL98";   // bez send_to jde event do Ads, ne do GA4
  var OKNO_HODIN = 24;          // klik starsi nez tohle k objednavce nepocitame

  function objednavka() {
    try {
      if (typeof window.getShoptetDataLayer === "function") {
        var o = window.getShoptetDataLayer("order");
        if (o && o.content) return o;
      }
    } catch (e) { /* helper nemusi existovat */ }
    try {
      var dl = window.dataLayer || [];
      for (var i = 0; i < dl.length; i++) {
        var s = dl[i] && dl[i].shoptet;
        if (s && s.order && s.order.content) return s.order;
      }
    } catch (e) { /* nic */ }
    return null;
  }

  function zaklad(kod) {
    return String(kod == null ? "" : kod).split("/")[0].trim();
  }

  function posli(clanek, polozky, order) {
    var hodnota = 0;
    polozky.forEach(function (p) { hodnota += p.price * p.quantity; });
    if (!hodnota) return;
    var params = {
      send_to: GA_ID,
      item_list_id: "blog_carousel",
      item_list_name: "blog: " + clanek,
      transaction_id: order.orderNo || "",
      currency: order.currencyCode || "CZK",
      value: Math.round(hodnota * 100) / 100,
      items: polozky.map(function (p, i) {
        return { item_id: p.code, item_name: p.name, price: p.price, quantity: p.quantity,
                 index: i, item_list_id: "blog_carousel", item_list_name: "blog: " + clanek };
      }),
    };
    if (typeof window.gtag === "function") window.gtag("event", "blog_carousel_purchase", params);
    else {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({ ecommerce: null });
      window.dataLayer.push({ event: "blog_carousel_purchase", ecommerce: params });
    }
  }

  function spust() {
    var order = objednavka();
    if (!order || !order.content || !order.content.length) return;

    var kliky = [];
    try { kliky = JSON.parse(sessionStorage.getItem("ppcar_clicks") || "[]"); } catch (e) { return; }
    if (!kliky.length) return;

    var hranice = Date.now() - OKNO_HODIN * 3600 * 1000;
    kliky = kliky.filter(function (k) { return k.code && (!k.ts || k.ts >= hranice); });
    if (!kliky.length) return;

    var podleClanku = {};
    order.content.forEach(function (item) {
      var kod = zaklad(item.code);
      var id = String(item.id == null ? "" : item.id);
      for (var i = 0; i < kliky.length; i++) {
        var k = kliky[i], kk = zaklad(k.code);
        if (!((kod && kod === kk) || (id && id === kk))) continue;
        var cl = k.article || "?";
        (podleClanku[cl] = podleClanku[cl] || []).push({
          code: String(item.code || kk), name: item.name,
          price: parseFloat(item.price) || 0,
          quantity: parseInt(item.quantity, 10) || 1,
        });
        break;   // jednu koupenou polozku zapocitej jen jednou
      }
    });

    Object.keys(podleClanku).forEach(function (cl) { posli(cl, podleClanku[cl], order); });

    try { sessionStorage.removeItem("ppcar_clicks"); } catch (e) { /* nic */ }
  }

  try {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", function () { setTimeout(spust, 1200); });
    } else {
      setTimeout(spust, 1200);   // dat Shoptetu cas naplnit dataLayer
    }
  } catch (e) { /* mereni nesmi rozbit dekovaci stranku */ }
})();
