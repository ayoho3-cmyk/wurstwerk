// Worker entry: routes the API (payments, stock), everything else is a static file.
import { onRequestGet as getConfig } from "./functions/api/config.js";
import { onRequestPost as postPay } from "./functions/api/pay.js";
import { onRequestGet as getStock, onRequestPost as postStock } from "./functions/api/stock.js";

export { Inventory } from "./functions/inventory.js";

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    const method = request.method;
    const notAllowed = () => new Response(null, { status: 405 });

    if (pathname === "/api/config") {
      return method === "GET" ? getConfig({ request, env }) : notAllowed();
    }
    if (pathname === "/api/pay") {
      return method === "POST" ? postPay({ request, env, waitUntil: p => ctx.waitUntil(p) }) : notAllowed();
    }
    if (pathname === "/api/stock") {
      if (method === "GET") return getStock({ request, env });
      if (method === "POST") return postStock({ request, env });
      return notAllowed();
    }
    if (pathname.startsWith("/api/")) {
      return new Response("Not found", { status: 404 });
    }
    return env.ASSETS.fetch(request);
  },
};
