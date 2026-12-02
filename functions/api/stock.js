// GET  /api/stock — current counts for the order page (public).
// POST /api/stock — set counts from admin.html. Needs "Authorization: Bearer <ADMIN_PASSWORD>".
//   body: { stock: { itemId: number | null } }   (null = unlimited; {} just checks the password)
import menu from "../../public/menu.json";
import { inventory } from "../inventory.js";

const IDS = new Set(menu.categories.flatMap(c => c.items).map(i => i.id));
const json = (data, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

export async function onRequestGet({ env }) {
  const inv = inventory(env);
  return json({ stock: inv ? await inv.get() : {} });
}

async function passwordOk(request, env) {
  const expected = String(env.ADMIN_PASSWORD || "").trim();
  const given = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!expected || !given) return false;
  const hash = async s => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  const [a, b] = await Promise.all([hash(given), hash(expected)]);
  return crypto.subtle.timingSafeEqual(a, b);
}

export async function onRequestPost({ request, env }) {
  const inv = inventory(env);
  if (!inv) return json({ error: "Inventory isn't set up on the server." }, 503);
  if (!String(env.ADMIN_PASSWORD || "").trim()) {
    return json({ error: "Set the ADMIN_PASSWORD secret in Cloudflare first." }, 503);
  }
  if (!(await passwordOk(request, env))) return json({ error: "Wrong password." }, 401);

  let body;
  try { body = await request.json(); } catch { return json({ error: "Bad request." }, 400); }
  const updates = {};
  for (const [id, v] of Object.entries(body?.stock || {})) {
    if (!IDS.has(id)) return json({ error: `Unknown item: ${id}` }, 400);
    if (v === null) updates[id] = null;
    else if (Number.isInteger(v) && v >= 0 && v <= 10000) updates[id] = v;
    else return json({ error: "Counts must be whole numbers from 0 to 10000." }, 400);
  }
  const stock = Object.keys(updates).length ? await inv.set(updates) : await inv.get();
  return json({ ok: true, stock });
}
