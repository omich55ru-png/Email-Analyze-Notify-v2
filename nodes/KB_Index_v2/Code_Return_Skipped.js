let pt = {};
let rs = 'too_short';
try {
  const v = $('Code: Validate & Prep').first().json;
  pt = v.passthrough || {};
  rs = v.skipReason || 'too_short';
} catch (e) {}
return [{ json: { indexed: false, reason: rs, passthrough: pt } }];

