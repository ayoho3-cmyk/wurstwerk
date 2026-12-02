// Live stock counts, kept in one Cloudflare Durable Object so every order sees the same numbers.
// stock = { itemId: number }  — an item that isn't listed (or is null) is unlimited.
// Each method changes the counts without awaiting in between, so two orders can never
// both take the last one.
import { DurableObject } from "cloudflare:workers";

export class Inventory extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.stock = {};
    ctx.blockConcurrencyWhile(async () => {
      this.stock = (await ctx.storage.get("stock")) || {};
    });
  }

  #save() {
    this.ctx.storage.put("stock", this.stock);
    return { ...this.stock };
  }

  get() {
    return { ...this.stock };
  }

  // updates = { itemId: number | null }; null makes the item unlimited again
  set(updates) {
    for (const [id, v] of Object.entries(updates || {})) {
      if (v === null) delete this.stock[id];
      else this.stock[id] = v;
    }
    return this.#save();
  }

  // items = { itemId: qty }. Takes them all or none.
  reserve(items) {
    const short = [];
    for (const [id, qty] of Object.entries(items)) {
      const left = this.stock[id];
      if (typeof left === "number" && left < qty) short.push({ id, left });
    }
    if (short.length) return { ok: false, short, stock: { ...this.stock } };
    for (const [id, qty] of Object.entries(items)) {
      if (typeof this.stock[id] === "number") this.stock[id] -= qty;
    }
    return { ok: true, stock: this.#save() };
  }

  // Puts a reservation back (payment failed)
  release(items) {
    for (const [id, qty] of Object.entries(items)) {
      if (typeof this.stock[id] === "number") this.stock[id] += qty;
    }
    return this.#save();
  }
}

// The single shared inventory, or null if the binding isn't configured
export const inventory = env => env.INVENTORY ? env.INVENTORY.get(env.INVENTORY.idFromName("main")) : null;
