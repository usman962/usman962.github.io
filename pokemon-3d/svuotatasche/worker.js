// Rigenera un vassoio con le misure scelte, fuori dal thread della pagina.
// Un worker nuovo per ogni richiesta: alla chiusura la memoria WASM viene liberata.
import Module from "../lib/manifold.js";
import { params, buildTray } from "./vassoio.js";

self.onmessage = async (ev) => {
  try {
    const wasm = await Module();
    wasm.setup();
    const { id, L, WD, H } = ev.data;
    const parts = buildTray(wasm, params(id, L, WD, H));
    const bufs = [];
    for (const m of Object.values(parts)) bufs.push(m.pos.buffer, m.idx.buffer);
    self.postMessage({ parts }, bufs);
  } catch (e) {
    self.postMessage({ error: String((e && e.message) || e) });
  }
};
