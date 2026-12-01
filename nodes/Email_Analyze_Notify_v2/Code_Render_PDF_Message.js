// [2/2] Итог по PDF: факты от LLM (строгий JSON) + проверка кодом (цитаты, расхождения, сроки по МСК, роль)
const PREFIX = String($workflow.name || '').endsWith('-test') ? '[TEST] ' : '';
const MY_NAMES = /кайгородцев/i;
const MY_EMAILS = ['user@company.example'];
// Группы организаций: дочерние ↔ материнские, домены (править здесь)
const ORG_GROUPS = [
  { label: 'ООО «ТТН» (дочерняя компания «Новотранс Актив»)', re: /ттн|новотранс|novotrans/i, domains: ['novotrans.com'] },
  { label: 'ЗАО «СММ»', re: /смм|smm/i, domains: ['company.example'], own: true },
  { label: 'АО «ТМТП»', re: /тмтп|туапсинск/i, domains: ['tmtp.ru', 'tmpt.ru'] },
  { label: 'АО «ППК»', re: /ппк|port\.?\s*one|перв\S*\s+портов/i, domains: ['port.one'] },
  { label: 'ПАО «НМТП»', re: /нмтп|новороссийск/i, domains: ['nmtp.info', 'ncsp.com', 'flotnmtp.ru'] },
  { label: 'АО «ММТП»', re: /ммтп|мурманск/i, domains: ['mmtp.ru', 'port-mmtp.ru'] },
  { label: 'АО «Морской порт Санкт-Петербург»', re: /морск\S*\s+порт\S*\s+санкт|seaport/i, domains: ['port.example'] },
  { label: 'БазисПорт', re: /базис\s*-?\s*порт|рыбн\S*\s+порт/i, domains: ['port2.example', 'seafishport.ru'] },
];
const groupOf = (s) => ORG_GROUPS.find((g) => g.re.test(String(s || '')));
const groupOfDomain = (dom) => ORG_GROUPS.find((g) => g.domains.includes(String(dom || '').toLowerCase()));

const base = $('Code: Build PDF Prompt').item.json;
const p = base.passthrough || {};
const ctx = p.pdfCtx || {};
const resp = $json;
const esc = (s) => String(s ?? '').replace(/&/g, '&' + 'amp;').replace(/</g, '<' + 'lt;').replace(/>/g, '>' + 'gt;');
const ocr = String(p.ocrText || '');

// ---------- нечёткий поиск цитат ----------
const norm = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const ocrNorm = norm(ocr);
const ocrTokens = new Set(ocrNorm.split(' '));
function quoteCheck(q) {
  const n = norm(q);
  if (!n) return 'none';
  if (ocrNorm.includes(n)) return 'exact';
  const toks = n.split(' ').filter((t) => t.length >= 3);
  if (!toks.length) return 'none';
  const hit = toks.filter((t) => ocrTokens.has(t) || [...ocrTokens].some((o) => o.length >= 4 && (o.startsWith(t.slice(0, 5)) || t.startsWith(o.slice(0, 5))))).length;
  const ratio = hit / toks.length;
  return ratio >= 0.85 ? 'fuzzy' : ratio >= 0.5 ? 'weak' : 'missing';
}
const QMARK = { exact: '✓', fuzzy: '≈', weak: '⚠️ цитата подтверждается частично', missing: '⚠️ цитата НЕ найдена в тексте документа', none: '⚠️ без цитаты' };

// ---------- время МСК ----------
const MSK = 3 * 3600 * 1000;
const nowMs = Date.now();
function parseRuDate(s) {
  const str = String(s || '');
  const m = str.match(/(\d{1,2})\.(\d{1,2})\.(\d{2,4})/);
  if (!m) return null;
  let y = Number(m[3]); if (y < 100) y += 2000;
  let hh = 23, mm = 59, hasTime = false;
  const tm = (str.replace(m[0], ' ').match(/(\d{1,2}):(\d{2})/));
  if (tm) { hh = Number(tm[1]); mm = Number(tm[2]); hasTime = true; }
  const utc = Date.UTC(y, Number(m[2]) - 1, Number(m[1]), hh, mm) - MSK;
  return { ms: utc, hasTime };
}
function dayIndex(ms) { return Math.floor((ms + MSK) / 86400000); }
function dueStatus(s) {
  const d = parseRuDate(s);
  if (!d) return { text: 'срок не распознан', level: 0 };
  const diffH = (d.ms - nowMs) / 3600000;
  const dd = dayIndex(d.ms) - dayIndex(nowMs);
  if (diffH < 0) {
    const ago = -diffH < 24 ? `${Math.max(1, Math.round(-diffH))} ч назад` : `${Math.round(-diffH / 24)} дн. назад`;
    return { text: `⛔ срок истёк (${ago})`, level: 3, past: true };
  }
  if (dd === 0) return { text: `⚠️ сегодня${d.hasTime ? '' : ' (до конца дня)'}, осталось ~${Math.max(1, Math.round(diffH))} ч`, level: 3 };
  if (dd === 1) return { text: '⚠️ завтра', level: 2 };
  return { text: `через ${dd} дн.`, level: dd <= 3 ? 2 : 1 };
}
function periodStatus(from, to) {
  const a = parseRuDate(from); const b = parseRuDate(to);
  if (!a) return '';
  const da = dayIndex(a.ms) - dayIndex(nowMs);
  if (da > 0) return `начало через ${da} дн.`;
  if (b && dayIndex(b.ms) < dayIndex(nowMs)) return 'период завершён';
  return 'идёт сейчас';
}

// ---------- разбор ответа ----------
const content = resp?.choices?.[0]?.message?.content;
let d = null;
if (typeof content === 'string' && content.trim()) {
  try { const m = content.match(/\{[\s\S]*\}/); if (m) d = JSON.parse(m[0]); } catch (e) { d = null; }
}

let text;
let finalUrgency = '';
if (!d) {
  const err = typeof content === 'string' && content.trim()
    ? 'модель вернула не JSON'
    : esc(JSON.stringify(resp?.error || resp?.choices?.[0]?.finish_reason || resp || {}).slice(0, 300));
  text = `⚠️ <b>[2/2] Вложение не проанализировано</b>\nФайл: ${esc(p.originalPdfFileName || '')}\nПричина: ошибка LLM — ${err}\n<i>Ориентируйтесь на предварительное сообщение [1/2] и откройте PDF вручную.</i>`;
} else {
  const arr = (v) => (Array.isArray(v) ? v : (v ? [v] : [])).filter(Boolean);
  const party = (x = {}) => {
    const g = groupOf(x.org);
    const org = g && !g.own ? g.label : (x.org || '');
    return [org, [x.position, x.person].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  };
  const outgoing = /исходящ/i.test(d.direction || '') || (groupOf(d.sender?.org)?.own && !groupOf(d.recipient?.org)?.own);
  const incoming = !outgoing && /входящ/i.test(d.direction || '');

  // --- расхождения ---
  const issues = [];
  const notes = [];
  const fn = String(p.originalPdfFileName || '');
  const fnHuman = fn.replace(/_/g, ' ');
  const fnNum = fn.match(/(?:^|\D)(\d{2})[_\/](\d{3,5})(?=\D)/);
  if (fnNum && d.number) {
    const docNum = String(d.number).replace(/\s/g, '');
    if (!docNum.includes(`${fnNum[1]}/${fnNum[2]}`)) issues.push(`номер в имени файла ${fnNum[1]}/${fnNum[2]}, в документе ${d.number}`);
  }
  const fnDate = fn.match(/(\d{2})[_.](\d{2})[_.](\d{4})/);
  if (fnDate && d.date) {
    const fd = `${fnDate[1]}.${fnDate[2]}.${fnDate[3]}`;
    if (!String(d.date).includes(fd)) issues.push(`дата в имени файла ${fd}, в документе ${d.date}`);
  }
  const subjNum = String(ctx.subject || '').match(/(\d{2})\/(\d{3,5})/);
  if (subjNum && d.number && !String(d.number).replace(/\s/g, '').includes(`${subjNum[1]}/${subjNum[2]}`)) {
    issues.push(`в теме письма номер ${subjNum[0]}, в документе ${d.number}`);
  }
  const recG = groupOf(d.recipient?.org);
  const fnG = groupOf(fnHuman);
  if (recG && fnG && recG !== fnG && !fnG.own) issues.push(`в имени файла организация «${fnG.label}», в документе адресат «${recG.label}»`);
  else if (recG && fnG === recG && !recG.own) {
    const core = norm(d.recipient?.org || '').replace(/^(ооо|зао|пао|ао)\s+/, '');
    if (core && !norm(fnHuman).includes(core)) {
      notes.push(/новотранс/i.test(fnHuman) && /ттн/i.test(d.recipient?.org || '')
        ? 'в имени файла указана материнская компания «Новотранс Актив», адресат — её дочерняя ООО «ТТН»; это не расхождение'
        : `в имени файла другое название той же группы (${recG.label})`);
    }
  }
  const ocrEmails = [...new Set((ocr.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi) || []).map((e) => e.toLowerCase()))];
  for (const e of ocrEmails) {
    const dg = groupOfDomain(e.split('@')[1]);
    if (dg && recG && !dg.own && dg !== recG) issues.push(`e-mail ${e} относится к «${dg.label}», а адресат — «${recG.label}»`);
  }

  // --- сроки ---
  let maxOurs = 0; let maxTheirs = 0; let theirsPast = false; let unverified = false;
  const isOurs = (who) => {
    const w = String(who || '');
    if (MY_NAMES.test(w)) return true;
    const g = groupOf(w);
    if (g) return Boolean(g.own);
    return incoming; // кто не указан: во входящем — мы, в исходящем — адресат
  };
  const dlLines = arr(d.deadlines).slice(0, 5).map((x) => {
    const st = dueStatus(x.due);
    const ours = isOurs(x.who);
    const q = quoteCheck(x.quote);
    if (q === 'missing' || q === 'none') unverified = true;
    if (ours) maxOurs = Math.max(maxOurs, st.level); else { maxTheirs = Math.max(maxTheirs, st.level); if (st.past) theirsPast = true; }
    const whoTxt = groupOf(x.who) && !groupOf(x.who).own ? groupOf(x.who).label : (x.who || '?');
    return [
      `• <b>${esc(x.due || '?')}</b> — ${st.text}`,
      `  Кто: ${esc(whoTxt)}${ours ? ' (наша сторона)' : ' (другая сторона)'}; что: ${esc(x.what || '')}`,
      x.consequence ? `  Последствие: ${esc(x.consequence)}` : null,
      x.quote ? `  ${QMARK[q]} «${esc(String(x.quote).slice(0, 120))}»` : `  ${QMARK.none}`,
    ].filter(Boolean).join('\n');
  });
  const perLines = arr(d.periods).slice(0, 3).map((x) => {
    const q = quoteCheck(x.quote);
    const st = periodStatus(x.from, x.to);
    return `• ${esc(x.what || '')}: ${esc(x.from || '?')} – ${esc(x.to || '?')}${st ? ` (${st})` : ''} ${QMARK[q] === '✓' ? '✓' : QMARK[q]}`;
  });

  // --- итоговая срочность (для меня) ---
  if (maxOurs >= 3) finalUrgency = 'Высокая';
  else if (maxOurs === 2 || maxTheirs >= 3) finalUrgency = 'Средняя';
  else finalUrgency = 'Низкая';

  // --- роль (факты) ---
  const roleFacts = [];
  if (outgoing) roleFacts.push(`документ исходящий от ЗАО «СММ»${d.executor ? `, исполнитель ${d.executor}` : ''}`);
  else if (incoming) roleFacts.push('документ входящий в ЗАО «СММ»');
  if (ctx.isSelfForward) roleFacts.push('письмо переслано вами себе');
  else if (ctx.myInTo) roleFacts.push('вы в «Кому»');
  else if (ctx.myInCc) roleFacts.push('вы в копии');
  const fwd = String(ctx.forwardedText || '');
  if (ctx.isSelfForward) {
    const inOrig = MY_EMAILS.some((e) => fwd.toLowerCase().includes(e)) || MY_NAMES.test(fwd.split(/\n\s*\n/).slice(0, 8).join('\n'));
    roleFacts.push(inOrig ? 'вы среди адресатов исходного письма' : (/служб/i.test(fwd) ? 'исходное письмо адресовано в копию «Сервисная служба»: проверьте, входите ли вы в группу' : 'вас нет среди явных адресатов исходного письма'));
  }
  const mentionsMe = /^да/i.test(String(d.mentions_me || '')) && MY_NAMES.test(ocr);
  if (mentionsMe) roleFacts.push('вы упомянуты в документе');

  // --- рекомендация (отдельно от фактов) ---
  let reco;
  if (maxOurs >= 2) reco = 'Срок на нашей стороне — проверить, кто исполняет, и подготовить ответ до указанного срока.';
  else if (outgoing && theirsPast) reco = `Срок ответа другой стороны истёк — уточнить${d.executor ? ` у исполнителя (${d.executor})` : ''}, получен ли ответ.`;
  else if (outgoing && maxTheirs >= 1) reco = 'Держать на контроле срок ответа другой стороны.';
  else reco = 'Прямого поручения вам не выявлено.';

  const facts = [
    `📄 <b>Документ:</b> ${esc(d.doc_type || '?')}${d.number ? ` № ${esc(d.number)}` : ''}${d.date ? ` от ${esc(d.date)}` : ''}`,
    `↔️ <b>Направление:</b> ${esc(d.direction || 'не определено')}`,
    `📤 <b>Отправитель:</b> ${esc(party(d.sender) || '—')}`,
    `📥 <b>Адресат:</b> ${esc(party(d.recipient) || '—')}`,
    d.subject ? `📌 <b>Предмет:</b> ${esc(d.subject)}` : null,
    arr(d.summary).length ? '\n<b>Суть:</b>\n' + arr(d.summary).slice(0, 3).map((s) => `• ${esc(s)}`).join('\n') : null,
    arr(d.equipment).length ? `🏗 <b>Оборудование:</b> ${esc(arr(d.equipment).join('; '))}` : null,
    arr(d.references).length ? `🔗 <b>Ссылки:</b> ${esc(arr(d.references).slice(0, 3).join('; '))}${arr(d.references).length > 3 ? `; и ещё ${arr(d.references).length - 3}` : ''}` : null,
    dlLines.length ? '\n⏰ <b>Сроки и последствия:</b>\n' + dlLines.join('\n') : null,
    perLines.length ? '\n📅 <b>Периоды:</b>\n' + perLines.join('\n') : null,
    issues.length ? '\n❗ <b>Расхождения:</b>\n' + issues.map((s) => `• ${esc(s)}`).join('\n') : null,
    notes.length ? 'ℹ️ ' + notes.map(esc).join('; ') : null,
    '',
    `⚡ <b>Итоговая срочность:</b> ${finalUrgency}${unverified ? ' (есть срок без подтверждающей цитаты — проверьте PDF)' : ''}`,
    `👤 <b>Ваша роль:</b> ${esc(roleFacts.join('; ') || 'не определена')}`,
    `💡 <b>Рекомендация:</b> ${esc(reco)}`,
    /плох/i.test(d.ocr_quality || '') || arr(d.unreadable).length
      ? `\n🔍 Качество OCR: ${esc(d.ocr_quality || '?')}${arr(d.unreadable).length ? `; не прочитано: ${esc(arr(d.unreadable).join('; '))}` : ''}` : null,
  ].filter((l) => l !== null);
  text = `<b>[2/2] Итог по вложению</b>\n${facts.join('\n')}`;
}

const KBT = { email: 'письмо', ocr: 'вложение', ocr_pdf: 'вложение' };
const kbSrc = Array.isArray(base.kbSources) ? base.kbSources : [];
if (!base.kbDegraded) text += kbSrc.length ? '\n\n📚 <b>Из базы знаний:</b>\n' + kbSrc.slice(0, 3).map((s, i) => `- [${i + 1}] [${KBT[s.type] || s.type}] ${esc(s.name)}${s.date ? ' (' + esc(s.date) + ')' : ''}${s.snippet ? '\n   ' + esc(s.snippet) : ''}${s.exact ? ' — точное совпадение по крану/организации' : ''}`).join('\n') : '\n\n📚 <b>База знаний:</b> совпадений нет';
if (base.kbDegraded) text += '\n\n⚠️ <i>База знаний недоступна — анализ без контекста</i>';
if ((p.oversizedSkipped || []).length) text += `\n\n⚠️ Пропущены большие файлы (>30 МБ): ${esc(p.oversizedSkipped.join(', '))}`;
text = PREFIX + text;

return {
  json: {
    tgPdfText: text,
    finalUrgency,
    passthrough: {
      ocrIndex: {
        text: String(p.ocrText || '').slice(0, 20000),
        source_type: 'ocr_pdf',
        source_uid: `ocr-${ctx.messageId || p.threadId}-${p.originalPdfFileName || 'file'}`,
        thread_id: p.threadId || '',
        source_name: `OCR: ${p.originalPdfFileName || 'document.pdf'}`,
        org: ctx.fromOrg || '',
        orgs: [ctx.fromOrg].filter((o) => o && !/СММ/.test(o)),
        equipment: p.ocrEquipment || [],
        date: new Date().toISOString(),
        access_level: 'service_dept',
      },
      paths: p.paths,
    },
  },
};

