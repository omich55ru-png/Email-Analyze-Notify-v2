const base = $('Code: Validate & Prep').first().json;
const emb = $input.first().json;
const vector = emb?.data?.[0]?.embedding;

function uuidFrom(str) {
  const s = String(str);
  const h = (seed) => { let x = seed >>> 0; for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619) >>> 0; } return x; };
  const hex = (n) => n.toString(16).padStart(8, '0');
  const a = hex(h(0x811c9dc5)); const b = hex(h(0x01000193)); const c = hex(h(0xdeadbeef)); const d = hex(h(0x41c6ce57));
  const variant = (8 | (h(0x9e3779b9) & 3)).toString(16);
  return `${a}-${b.slice(0, 4)}-5${c.slice(1, 4)}-${variant}${c.slice(5, 8)}-${d}${b.slice(4, 8)}`;
}

let point = null;
if (Array.isArray(vector) && vector.length) {
  point = { id: uuidFrom(base.payload.source_uid), vector, payload: base.payload };
}

return [{ json: { point, passthrough: base.passthrough } }];

