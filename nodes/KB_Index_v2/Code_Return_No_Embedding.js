let pt = {};
try { pt = $('Code: Validate & Prep').first().json.passthrough || {}; } catch (e) {}
return [{ json: { indexed: false, reason: 'embedding_failed', passthrough: pt } }];

