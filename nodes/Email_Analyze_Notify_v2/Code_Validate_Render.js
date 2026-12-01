const PREFIX = String($workflow.name || '').endsWith('-test') ? '[TEST] ' : '';
const req = $('Code: Build LLM Request').item.json;
const meta = req.lastEmailMeta || {};
const resp = $json;

const esc = (s) => String(s ?? '').replace(/&/g, '&' + 'amp;').replace(/</g, '<' + 'lt;').replace(/>/g, '>' + 'gt;');
// Дата в МСК (UTC+3, без перехода на летнее время)
function fmtMsk(v) {
  const t = Date.parse(v);
  if (!t) return String(v || '');
  const d = new Date(t + 3 * 3600 * 1000);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getUTCDate())}.${p(d.getUTCMonth() + 1)}.${d.getUTCFullYear()} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())} МСК`;
}
function roleOf(m) {
  if (m.isSelfForward) return 'переслано вами себе (для сведения)';
  if (m.myInTo) return 'вы в «Кому»';
  if (m.myInCc) return 'вы в копии';
  return 'вас нет среди адресатов (рассылка или папка)';
}
const fixAction = (a) => String(a || '').replace(/Действий не требуется[^.]*\.?/gi, 'Прямого поручения вам не выявлено.').trim()
  || 'Прямого поручения вам не выявлено.';

const content = resp?.choices?.[0]?.message?.content;
const preliminary = Boolean(meta.shouldAnalyzePdf);
let text = '';

if (typeof content === 'string' && content.trim()) {
  let d = null;
  try {
    const m = content.match(/\{[\s\S]*\}/);
    if (m) d = JSON.parse(m[0]);
  } catch (e) { d = null; }

  if (d) {
    // Срочность решает код; при PDF-анализе — только во втором сообщении
    const urgency = ['Высокая', 'Средняя', 'Низкая'].includes(meta.urgencyHint) ? meta.urgencyHint : 'Низкая';
    const hist = (Array.isArray(d.history) ? d.history : [d.history]).filter(Boolean).slice(0, 4);
    const KBT = { email: 'письмо', ocr: 'вложение', ocr_pdf: 'вложение' };
    const kbSrc = Array.isArray(req.kbSources) ? req.kbSources : [];
    const evWord = (n) => { const a = n % 10; const b = n % 100; return n + ' ' + (a === 1 && b !== 11 ? 'событие' : (a >= 2 && a <= 4 && (b < 10 || b >= 20) ? 'события' : 'событий')); };
    const kbItem = (s, i) => `- [${i + 1}] [${KBT[s.type] || s.type}] ${esc(s.name)}${s.date ? ' (' + esc(s.date) + ')' : ''}${s.snippet ? '\n   ' + esc(s.snippet) : ''}`;
    const grp = req.kbGroups || null;
    const curEq = Array.isArray(req.kbEquipment) ? req.kbEquipment : [];
    let kbLine = null;
    if (!preliminary && !req.kbDegraded) {
      if (!kbSrc.length) {
        kbLine = '📚 <b>База знаний:</b> совпадений нет';
      } else if (grp && curEq.length) {
        const idx = kbSrc.map((s, i) => [s, i]);
        const sameS = idx.filter(([s]) => s.group === 'same');
        const otherS = idx.filter(([s]) => s.group !== 'same');
        kbLine = ['📚 <b>Из базы знаний:</b>',
          '<b>Тот же кран (' + esc(req.kbCraneLabel || curEq.join(', ')) + '):</b> ' + (grp.same ? evWord(grp.same) : 'не найдено'),
          ...sameS.map(([s, i]) => kbItem(s, i)),
          '<b>Другие краны:</b> ' + (grp.other ? evWord(grp.other) : 'не найдено'),
          ...otherS.map(([s, i]) => kbItem(s, i))].join('\n');
      } else {
        kbLine = (req.kbMode === 'retro' ? '🔁 <b>Похожие случаи на другом оборудовании:</b>\n' : '📚 <b>Из базы знаний:</b>\n') + kbSrc.map((s, i) => kbItem(s, i)).join('\n');
      }
    }
    text = [
      `✉️ <b>От:</b> ${esc(d.from)}`,
      `📩 <b>Кому:</b> ${esc(d.to)}`,
      d.cc ? `📄 <b>Копия:</b> ${esc(d.cc)}` : null,
      `🧵 <b>Тема:</b> ${esc(d.subject || meta.subject)}`,
      `🕒 <b>Получено:</b> ${esc(fmtMsk(meta.date))}`,
      `📌 <b>Суть:</b> ${esc(d.topic)}`,
      preliminary ? 'ℹ️ Получатель указан по e-mail; точный адресат документа и сроки — в сообщении [2/2]' : null,
      '',
      '📋 <b>История диалога:</b>',
      ...hist.map((t) => `- ${esc(t)}`),
      '',
      kbLine,
      `🛑 <b>Текущий статус:</b> ${esc(d.status)}`,
      preliminary ? null : `⚡ <b>Срочность:</b> ${urgency}`,
      `👤 <b>Ваша роль:</b> ${esc(roleOf(meta))}`,
      `📎 <b>Вложения:</b> ${esc(d.attachments)}`,
      `💡 <b>Рекомендация:</b> ${esc(fixAction(d.action))}`,
    ].filter((l) => l !== null).join('\n');
  } else {
    text = content.trim(); // модель вернула не JSON — отправим как есть, TG-узел санитизирует
  }
} else {
  const fr = resp?.choices?.[0]?.finish_reason;
  const err = esc(resp?.error?.message ? String(resp.error.message).slice(0, 300) : (fr === 'length' ? 'ответ обрезан по лимиту токенов (finish_reason=length), модель: ' + (resp?.model || '?') + ', провайдер: ' + (resp?.provider || '?') : JSON.stringify(resp?.error || resp || {}).slice(0, 300)));
  text = `⚠️ <b>Ошибка LLM при анализе письма</b>\nТема: ${esc(meta.subject)}\nОтвет API: ${err}`;
}

if (req.kbDegraded) text += '\n\n⚠️ <i>База знаний недоступна — анализ без контекста</i>';
if (preliminary) {
  text = '<b>[1/2] Письмо — ПРЕДВАРИТЕЛЬНО</b>\n<i>Вложения ещё не проанализированы. Итоговые срочность и роль — во втором сообщении [2/2].</i>\n\n' + text;
}
text = PREFIX + text;

const orgsAll = [...new Set([
  meta.fromOrg, ...(meta.toOrgs || []), ...(meta.ccOrgs || []), ...(meta.mentionedOrgs || []),
].filter((o) => o && !/СММ/.test(o)))];

return {
  json: {
    tgMainText: text,
    hasTargetPdfs: Boolean(meta.shouldAnalyzePdf),
    threadId: req.threadId,
    lastEmailMeta: meta,
    emailIndex: {
      text: String(meta.text || '').slice(0, 20000),
      source_type: 'email',
      source_uid: `email-${meta.messageId || req.threadId}`,
      thread_id: req.threadId || '',
      skip_index: Boolean(req.kbSkip),
      source_name: meta.subject || 'без темы',
      org: meta.fromOrg || '',
      orgs: orgsAll,
      equipment: req.threadEquipment || [],
      date: meta.date || '',
      access_level: 'service_dept',
    },
  },
  binary: $binary,
};

