const inp = $input.first().json;

function toArr(v) {
  if (Array.isArray(v)) return v.filter(Boolean);
  if (typeof v === 'string' && v.trim()) {
    try { const p = JSON.parse(v); return Array.isArray(p) ? p.filter(Boolean) : [v]; }
    catch (e) { return [v]; }
  }
  return [];
}

const text = String(inp.text || '').trim();
const skipIndexFlag = inp.skip_index === true || String(inp.skip_index || '') === 'true';
const skipReason = text.length < 50 ? 'too_short' : (skipIndexFlag ? 'skip_index' : '');
const skip = skipReason !== '';
const dateTs = Date.parse(inp.date || '') || 0;

const payload = {
  text: text.slice(0, 20000),
  source_type: inp.source_type || 'email',
  source_uid: String(inp.source_uid || `doc-${Date.now()}`),
  source_name: inp.source_name || '',
  org: inp.org || '',
  orgs: toArr(inp.orgs),
  equipment: toArr(inp.equipment),
  access_level: inp.access_level || 'service_dept',
  thread_id: String(inp.thread_id || ''),
  date: inp.date || '',
  date_ts: dateTs ? Math.floor(dateTs / 1000) : Math.floor(Date.now() / 1000),
};

return [{ json: { skip, skipReason, payload, embedInput: text.slice(0, 8000), passthrough: inp.passthrough || {} } }];

