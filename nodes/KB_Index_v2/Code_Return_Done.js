const resp = $input.first().json;
const ok = resp?.status === 'ok' || resp?.result?.status === 'ok';
let pt = {};
try { pt = $('Code: Make Point').first().json.passthrough || {}; } catch (e) {}
return [{ json: { indexed: ok, reason: ok ? '' : 'upsert_failed', passthrough: pt } }];

