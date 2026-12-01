// Смысловой отбор: не показываем записи только из-за подписи или общих слов.
const base = $('Code: Normalize Inputs').first().json;
const retro = base.retroMode === true;
let vectorHits = [];
let vectorOk = false;
try {
  const r = $('KB: Vector Search').first().json;
  if (Array.isArray(r?.result)) { vectorHits = r.result; vectorOk = true; }
} catch (e) {}
let keyHits = [];
try {
  const r = $('KB: Keys Search').first().json;
  keyHits = (r?.result && r.result.points) || [];
} catch (e) {}
let embDegraded = false;
let embHadVector = false;
try {
  const c = $('Code: Check Embedding').first().json;
  embDegraded = Boolean(c.kbDegraded);
  embHadVector = c.vector !== null && c.vector !== undefined;
} catch (e) {}
const degraded = embDegraded || (base.hasQuery && embHadVector && !vectorOk);
const keyIds = new Set(keyHits.map((h) => h.id));
const seenIds = new Set();
const seenSrc = new Set();
const candidates = [];
for (const h of [...vectorHits, ...keyHits]) {
  const p = h?.payload || {};
  const uid = p.source_uid || p.sourceid || '';
  if (seenIds.has(h.id) || (uid && seenSrc.has(uid))) continue;
  seenIds.add(h.id);
  if (uid) seenSrc.add(uid);
  candidates.push(h);
}
const STOP = new Set(('это этот эта эти того того же для при про как что где когда было были быть если или либо также очень чтобы письмо письма писем вложении вложение файл файла файле отправил направил вам вас меня меняем с уважением добрый день здравствуйте спасибо пожалуйста сообщаем сообщить направляю направляем во вложении прикрепляю приложении').split(/\s+/));
function tokens(s) {
  return String(s || '').toLowerCase().replace(/ё/g, 'е').match(/[а-яa-z0-9]{4,}/g)?.filter((x) => !STOP.has(x)) || [];
}
const queryTokens = [...new Set(tokens(base.searchQuery))];
// retro: фрагмент обязан содержать сам узел (тормоз, нагреватель и т.д.)
const compTokens = retro ? [...new Set((Array.isArray(base.components) ? base.components : []).flatMap((c) => tokens(c)))] : [];
const hasComp = (s) => { const st = tokens(s); return compTokens.some((c) => st.some((v) => stemMatch(c, v))); };
function stemMatch(a, b) {
  if (a === b) return true;
  const min = Math.min(a.length, b.length);
  return min >= 6 && a.slice(0, 6) === b.slice(0, 6);
}
const boilerplate = /(для вас письмо во вложении|с уважением|добрый день|хорошего дня|конфиденциальн|данное сообщение|тел\.?\s*раб|телефон|отправлено с|sent from|best regards|kind regards|уважением,?\s*[а-яё]+)$/i;
const decodeEnt = (s) => String(s || '')
  .replace(/&#(\d+);/g, (m, n) => String.fromCharCode(Number(n)))
  .replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCharCode(parseInt(n, 16)))
  .replace(/&laquo;/g, '«').replace(/&raquo;/g, '»').replace(/&quot;/g, '"')
  .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
function junk(s) {
  if (/\{[A-ZА-ЯЁ_]+\}/.test(s)) return true; // плейсхолдеры обезличивания
  if (/[\u3400-\u9fff]/.test(s)) return true; // иероглифы (шапки китайских писем)
  if (/^(from|sent|to|cc|subject|от|кому|копия|тема|отправлено)\s*:/i.test(s)) return true;
  if (/(инн|кпп|бик|огрн|р\/с|к\/с)\s*\d/i.test(s)) return true;
  if (/(@|https?:\/\/|www\.)/i.test(s)) return true;
  if (/(тел|моб|факс)\.?\S*\s*[+(]?\d/i.test(s)) return true;
  const letters = s.replace(/[^A-Za-zА-Яа-яЁё]/g, '');
  if (letters.length > 10 && (s.replace(/[^A-ZА-ЯЁ]/g, '').length / letters.length) > 0.7) return true; // шапка капсом
  return false;
}
function getEvidence(raw) {
  const text = decodeEnt(raw).replace(/\r/g, '\n').replace(/[ \t]+/g, ' ').trim();
  if (!text) return { text: '', overlap: 0 };
  const parts = text.split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter((s) => s.length >= 30 && !boilerplate.test(s) && !junk(s));
  const usable = parts.length ? parts : (text.length >= 30 && !boilerplate.test(text) && !junk(text) ? [text] : []);
  let best = { text: '', overlap: 0 };
  for (const sentence of usable) {
    if (compTokens.length && !hasComp(sentence)) continue;
    const st = new Set(tokens(sentence));
    const overlap = queryTokens.filter((t) => [...st].some((v) => stemMatch(t, v))).length;
    if (overlap > best.overlap) best = { text: sentence, overlap };
  }
  return { text: best.text.slice(0, 280), overlap: best.overlap };
}
const ranked = candidates.map((r, order) => {
  const p = r.payload || {};
  const evidence = getEvidence(p.text);
  const score = typeof r.score === 'number' ? r.score : null;
  // Для векторного кандидата нужны минимум два смысловых совпадения,
  // либо одно достаточно конкретное длинное совпадение. Так подпись не пройдёт.
  const evidenceTokens = tokens(evidence.text);
  const hasSpecificOverlap = queryTokens.some((q) => q.length >= 8 && [...evidenceTokens].some((v) => stemMatch(q, v)));
  const relevant = Boolean(evidence.text) && (evidence.overlap >= 2 || hasSpecificOverlap);
  return { r, p, evidence, score, order, relevant };
}).filter((x) => x.relevant);
ranked.sort((a, b) => {
  const as = a.score ?? -1; const bs = b.score ?? -1;
  return bs - as || a.order - b.order;
});
const curEq = (Array.isArray(base.equipment) ? base.equipment : []).map(String);
const cleanName = (n) => decodeEnt(n).replace(/^\s*((re|fw|fwd)\s*:\s*)+/i, '').trim().toLowerCase();
const isSame = (p) => (Array.isArray(p.equipment) && p.equipment.some((e) => curEq.includes(String(e))))
  || curEq.some((e) => e.length >= 6 && String(p.text || '').includes(e)); // запасной признак: номер крана в тексте
const dateOf = (p) => String(p.date || '').slice(0, 10);
// Событие = письма с одинаковой темой и датой считаем одним
const events = new Map();
for (const x of ranked) {
  const key = (isSame(x.p) ? 'S' : 'O') + '|' + cleanName(x.p.source_name || x.p.sourcename) + '|' + dateOf(x.p);
  if (!events.has(key)) events.set(key, { ...x, same: isSame(x.p) });
}
const allEv = [...events.values()];
const byDate = (a, b) => dateOf(b.p).localeCompare(dateOf(a.p)) || (b.score ?? -1) - (a.score ?? -1);
const sameEv = allEv.filter((x) => x.same).sort(byDate);
const otherEv = allEv.filter((x) => !x.same).sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || byDate(a, b));
const results = [...sameEv.slice(0, 3), ...otherEv.slice(0, 3)];
const kbGroups = { same: sameEv.length, other: otherEv.length, equipment: curEq };
const kbSources = results.map(({ r, p, evidence, score, same }) => ({
  name: decodeEnt(p.source_name || p.sourcename || 'без названия'),
  date: dateOf(p),
  type: p.source_type || '',
  equipment: Array.isArray(p.equipment) ? p.equipment.join(', ') : '',
  score: score === null ? null : Math.round(score * 100) / 100,
  exact: keyIds.has(r.id),
  group: same ? 'same' : 'other',
  snippet: evidence.text,
}));
let contextBlock = '';
if (results.length) {
  const items = results.map(({ r, p, evidence, same }, i) => {
    const sourceId = p.source_uid || p.sourceid || 'kb-' + (i + 1);
    const name = decodeEnt(p.source_name || p.sourcename || 'без названия');
    const equip = Array.isArray(p.equipment) && p.equipment.length ? ', оборудование ' + p.equipment.join('/') : '';
    const head = '[Источник ' + (i + 1) + ' (' + (same ? 'тот же кран' : 'другое оборудование') + '): ' + sourceId + ' — ' + name + equip + (p.date ? ', ' + p.date : '') + ']';
    return head + '\nПодтверждающий фрагмент: ' + evidence.text;
  }).join('\n\n');
  const title = retro ? 'Похожие по смыслу случаи из базы знаний:' : 'Связанные по смыслу факты и документы из базы знаний:';
  const rules = 'Используй источник только если подтверждающий фрагмент действительно относится к теме и фактам письма. Общая подпись, приветствие, фраза «письмо во вложении», совпадение только по организации или оборудованию не являются смысловой связью. Если подходящей связи нет — не упоминай источник. Не переноси статусы, сроки и поручения из источников в текущую переписку. Количество событий и группировку (тот же кран / другое оборудование) не пересчитывай — их выводит система.';
  contextBlock = '\n\n---\n' + title + '\n' + items + '\n\nПравила использования контекста:\n- ' + rules;
}
return [{
  json: {
    contextBlock, kbHits: results.length, kbSources, kbGroups, kbUsed: results.length > 0,
    kbDegraded: degraded, kbMode: retro ? 'retro' : 'classic',
    passthrough: base.passthrough || {},
  },
  binary: $('Execute Workflow Trigger').first().binary || {},
}];

