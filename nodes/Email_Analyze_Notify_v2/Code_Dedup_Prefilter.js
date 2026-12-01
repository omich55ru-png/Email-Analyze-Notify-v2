// Дедупликация по messageId + ранний фильтр мусора + сортировка по дате
const staticData = $getWorkflowStaticData('global');
staticData.processedIds = staticData.processedIds || {};
const processed = staticData.processedIds;
//const MY_EMAILS = ['user@company.example'];

function extractEmail(json) {
  const raw = String(json.from?.text || json.from || '');
  const m = raw.match(/<([^>]+)>/) || raw.match(/[^\s<>"']+@[^\s<>"']+\.[^\s<>"']+/);
  return (m ? (m[1] || m[0]) : '').trim().toLowerCase();
}
function messageIdOf(item) {
  const j = item.json;
  let id = j.messageId || j.headers?.['message-id'] || j.headers?.['Message-ID'] || j.id || j.uid;
  if (!id) id = `${extractEmail(j)}|${j.subject || ''}|${j.date || j.internalDate || ''}`;
  return String(id);
}
function isBulkOrAuto(json) {
  const h = {}; const raw = json.headers || {};
  for (const k of Object.keys(raw)) h[k.toLowerCase()] = String(raw[k]).toLowerCase();
  if (h['auto-submitted'] && h['auto-submitted'] !== 'no') return 'auto-submitted';
  if (h['list-unsubscribe']) return 'list-unsubscribe';
  if (['bulk', 'list', 'junk'].includes(h['precedence'] || '')) return 'precedence';
  const from = extractEmail(json);
  if (/noreply|no-reply|donotreply|do-not-reply|mailer-daemon|postmaster/.test(from)) return 'system-sender';
 // if (MY_EMAILS.includes(from)) return 'own_message';
  return '';
}

const seen = new Set();
const kept = [];
let skipped = 0;
for (const item of $input.all()) {
  const id = messageIdOf(item);
  if (seen.has(id) || processed[id]) { skipped++; continue; }
  const skipReason = isBulkOrAuto(item.json);
  if (skipReason) { processed[id] = Date.now(); skipped++; continue; }
  seen.add(id);
  processed[id] = Date.now();
  item.json.kbMessageId = id;
  kept.push(item);
}
const ids = Object.keys(processed);
if (ids.length > 5000) {
  ids.sort((a, b) => processed[a] - processed[b]);
  for (const oldId of ids.slice(0, ids.length - 5000)) delete processed[oldId];
}
kept.sort((a, b) =>
  Date.parse(a.json.date || a.json.internalDate || 0) - Date.parse(b.json.date || b.json.internalDate || 0));
if (skipped) console.log(`Prefilter: пропущено ${skipped}, оставлено ${kept.length}`);
return kept;

