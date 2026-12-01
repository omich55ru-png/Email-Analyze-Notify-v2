// =================== КОНФИГ (править здесь) ===================
const CONFIG = {
  myEmails: ['user@company.example'],
  maxAttachments: 15,
  maxPdfBytes: 30 * 1024 * 1024,
  domainMap: {
    'company.example': 'ЗАО "СММ"',
    'tmtp.ru': 'АО "ТМТП"',
    'tmpt.ru': 'АО "ТМТП"',
    'port.one': 'АО "ППК"',
    'portalliance.ru': 'Портовый Альянс',
    'port.example': 'АО "Морской порт Санкт-Петербург"',
    'port2.example': 'БазисПорт',
    'seafishport.ru': 'БазисПорт',
    'mmtp.ru': 'АО "ММТП"',
    'port-mmtp.ru': 'АО "ММТП"',
    'nmtp.info': 'ПАО "НМТП"',
    'ncsp.com': 'ПАО "НМТП"',
    'flotnmtp.ru': 'ПАО "НМТП"',
    'dvzzvezda.ru': 'АО ДВЗ Звезда',
    'novotrans.com': 'Группа «Новотранс Актив»',
  },
  targetOcrEmails: ['user@company.example', 'user@port2.example', 'user@company.example', 'user@company.example', 'user@company.example'],
  targetOcrDomains: ['nmtport.ru', 'nevametal.ru', 'almaz.spb.ru', 'tmtp.ru', 'port.example', 'novotrans.com', 'port.one', 'vostport.ru'],
};

const STEM = '[\\p{L}\\p{N}_]*'; // \w не покрывает кириллицу в unicode-режиме

// Порядок важен: специфичные правила РАНЬШЕ общих
const ORG_RULES = [
  { own: true, canonical: 'ООО "СММ-ЭЛЕКТРО"', patterns: ['СММ[-\\s]?ЭЛЕКТРО'] },
  { own: true, canonical: 'ЗАО "СММ"', patterns: ['ЗАО\\s*["«»]?\\s*СММ\\s*["«»]?', 'СММ'] },
  { canonical: 'АО "ТМТП"', patterns: ['АО\\s*["«»]?\\s*ТМТП\\s*["«»]?', 'Туапсинск[\\p{L}]*\\s+морск[\\p{L}]*\\s+торгов[\\p{L}]*\\s+порт[\\p{L}]*', 'ТМТП'] },
  { canonical: 'АО "ППК"', patterns: ['Перв[\\p{L}]*\\s+Портов[\\p{L}]*\\s+Компани[\\p{L}]*', 'АО\\s*["«»]?\\s*ППК\\s*["«»]?', 'Port\\.?\\s*One', 'ППК'] },
  { canonical: 'Портовый Альянс', patterns: ['Портов[\\p{L}]*\\s+Альянс[\\p{L}]*', 'Port\\s+Alliance'] },
  { canonical: 'АО "Морской порт Санкт-Петербург"', patterns: ['Морск[\\p{L}]*\\s+порт[\\p{L}]*\\s+Санкт[-\\s]?Петербург[\\p{L}]*', 'Морпорт\\s+СПб', 'МП\\s+СПб'] },
  { canonical: 'БазисПорт', patterns: ['Терминал[\\p{L}]*\\s+Морск[\\p{L}]*\\s+Рыбн[\\p{L}]*\\s+Порт[\\p{L}]*', 'Базис\\s*[-]?\\s*Порт', 'seafishport'] },
  { canonical: 'АО "ММТП"', patterns: ['Мурманск[\\p{L}]*\\s+морск[\\p{L}]*\\s+торгов[\\p{L}]*\\s+порт[\\p{L}]*', 'ММТП'] },
  { canonical: 'ПАО "НМТП"', patterns: ['Новороссийск[\\p{L}]*\\s+морск[\\p{L}]*\\s+торгов[\\p{L}]*\\s+порт[\\p{L}]*', 'НМТП'] },
  { canonical: 'АО ДВЗ Звезда', patterns: ['ДВЗ\\s+Звезда'] },
  { canonical: 'ООО "ТТН"', patterns: ['ООО\\s*["«»]?\\s*ТТН\\s*["«»]?', 'ТТН'] },
  { canonical: 'ООО "Новотранс Актив"', patterns: ['Новотранс[\\s_-]*Актив', 'Новотранс', 'novotrans'] },
];

// =================== ЮНИКОДНЫЕ ГРАНИЦЫ СЛОВ ===================
const W = '[\\p{L}\\p{N}_]';
function rx(body, flags = 'i') {
  const f = flags.includes('u') ? flags : flags + 'u';
  return new RegExp(`(?<!${W})(?:${body})(?!${W})`, f);
}
const RE_ORG_BROAD = new RegExp(`(?<!${W})(ООО|ЗАО|АО|ПАО)\\s*["«]\\s*([^"»\\n\\r,;]{2,50}?)\\s*["»]`, 'giu');
const RE_EQUIP = new RegExp(`(?<!${W})20\\d{5}(?!${W})`, 'gu');
const RE_SZ = /(СЗ|C3|CZ|СЗ)\s*[-–—_]/i;

// =================== ТЕКСТ ===================
const HTML_ENTITIES = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", laquo: '«', raquo: '»',
  ldquo: '“', rdquo: '”', bdquo: '„', lsquo: '‘', rsquo: '’', mdash: '—', ndash: '–', hellip: '…',
  shy: '', zwnj: '', zwj: '', copy: '©', reg: '®', trade: '™', deg: '°', numero: '№', times: '×', middot: '·', bull: '•' };
function decodeEntity(m, e) {
  const k = e.toLowerCase();
  if (k[0] === '#') {
    const code = k[1] === 'x' ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10);
    return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m;
  }
  return Object.prototype.hasOwnProperty.call(HTML_ENTITIES, k) ? HTML_ENTITIES[k] : m;
}
function decodeEntities(text = '') {
  return String(text).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => decodeEntity(m, e));
}

function stripHtml(html = '') {
  return String(html)
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<\/div>/gi, '\n')
    .replace(/<li[^>]*>/gi, '\n- ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => decodeEntity(m, e))
    .replace(/\r/g, '')
    .replace(/\n\s*\n+/g, '\n\n')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

function cleanupText(text = '') {
  const original = String(text);
  const cleaned = original
    .replace(/________________________________[\s\S]*/g, '')
    .replace(/С уважением[\s\S]{0,1200}$/i, '')
    .replace(/Best regards[\s\S]{0,1200}$/i, '')
    .replace(/Kind regards[\s\S]{0,1200}$/i, '')
    .replace(/This message .*? confidential[\s\S]{0,2000}$/i, '')
    .replace(/Внимание!.*?данное сообщение/gi, '')
    .replace(/\n\s*\n+/g, '\n\n')
    .trim();
  if (cleaned.length < 200 && original.trim().length > cleaned.length) return original.trim();
  return cleaned;
}

function normalizeBodyCandidate(value = '') {
  return decodeEntities(String(value || ''))
    .replace(/\r/g, '')
    .replace(/\u00a0/g, ' ')
    .replace(/^\s+/, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n\s*\n+/g, '\n\n')
    .trim();
}

function extractBestText(item) {
  const plain = [item.json.textPlain, item.json.text, item.json.body, item.json.bodyPlain,
    item.json.message, item.json.content, item.json.description, item.json.snippet, item.json.preview]
    .map((v) => normalizeBodyCandidate(v)).filter(Boolean);
  if (plain.length) return plain.sort((a, b) => b.length - a.length)[0];
  const html = [item.json.textHtml, item.json.html, item.json.bodyHtml, item.json.contentHtml]
    .map((v) => (v ? normalizeBodyCandidate(stripHtml(v)) : '')).filter(Boolean);
  return html.sort((a, b) => b.length - a.length)[0] || '';
}

// =================== КОНТАКТЫ ===================
function parseContact(raw = '') {
  const value = String(raw).trim();
  if (!value) return { name: '', email: '' };
  const match = value.match(/^(.*?)\s*<([^>]+)>$/);
  if (match) return { name: match[1].replace(/^"|"$/g, '').trim(), email: match[2].trim().toLowerCase() };
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return { name: '', email: value.toLowerCase() };
  return { name: value, email: '' };
}

function normalizeEmailList(field) {
  if (!field) return [];
  const mapObj = (v) => ({ name: String(v.name || '').trim(), email: String(v.address || v.email || '').trim().toLowerCase() });
  if (Array.isArray(field)) return field.map(mapObj).filter((v) => v.name || v.email);
  if (typeof field === 'object' && Array.isArray(field.value)) return field.value.map(mapObj).filter((v) => v.name || v.email);
  const str = typeof field === 'object' && field.text !== undefined ? String(field.text) : (typeof field === 'string' ? field : '');
  return str.split(',').map((v) => parseContact(v)).filter((v) => v.name || v.email);
}

function normalizeSingleContact(field) {
  return normalizeEmailList(field)[0] || { name: '', email: '' };
}

function shortenRussianName(name = '') {
  const parts = String(name).replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const looksLikePerson = parts.length >= 2 && parts.length <= 3
    && /^[А-ЯЁA-Z][а-яёa-z-]+$/.test(parts[0])
    && /^[А-ЯЁA-Z][а-яёa-z-]+\.?$/.test(parts[1])
    && !rx('ООО|ЗАО|АО|ПАО').test(name);
  return looksLikePerson ? `${parts[0]} ${parts[1]}` : (parts.join(' ') || '');
}

function formatContact(contact = {}) {
  return contact.name ? shortenRussianName(contact.name) : (contact.email || '');
}
function formatContactList(list = []) {
  return list.map((c) => formatContact(c)).filter(Boolean).join(', ');
}

// =================== ОРГАНИЗАЦИИ ===================
function normalizeOrgName(name = '') {
  const value = String(name).replace(/[«»]/g, '"').replace(/\s+/g, ' ').trim();
  if (!value) return '';
  for (const rule of ORG_RULES) {
    for (const p of rule.patterns) {
      if (rx(p).test(value)) return rule.canonical;
    }
  }
  return value;
}

function isSMMOrg(org = '') {
  const n = normalizeOrgName(org);
  const rule = ORG_RULES.find((r) => r.canonical === n);
  return Boolean(rule && rule.own);
}

function detectOrgFromEmail(email = '') {
  const value = String(email).toLowerCase().trim();
  if (!value || !value.includes('@')) return '';
  const domain = value.split('@').pop();
  return CONFIG.domainMap[domain] || '';
}

function detectOrgFromText(text = '') {
  const value = String(text).trim();
  if (!value) return '';
  for (const rule of ORG_RULES) {
    for (const p of rule.patterns) {
      if (rx(p).test(value)) return rule.canonical;
    }
  }
  const broad = value.match(new RegExp(RE_ORG_BROAD.source, 'iu'));
  return broad ? normalizeOrgName(broad[0]) : '';
}

function detectOrg(contact = {}, subject = '', text = '') {
  return detectOrgFromEmail(contact.email || '')
    || detectOrgFromText(contact.name || '')
    || detectOrgFromText(`${subject}\n${text}`)
    || '';
}

function detectMentionedOrgs(subject = '', text = '') {
  const haystack = `${subject}\n${text}`;
  const result = [];
  const broad = haystack.match(RE_ORG_BROAD) || [];
  for (const m of broad) {
    const n = normalizeOrgName(m);
    if (n && !isSMMOrg(n)) result.push(n);
  }
  for (const rule of ORG_RULES) {
    if (rule.own) continue;
    for (const p of rule.patterns) {
      if (rx(p).test(haystack)) { result.push(rule.canonical); break; }
    }
  }
  return [...new Set(result)];
}

function uniqueNonSMMOrgs(orgs = []) {
  const seen = new Set(); const result = [];
  for (const org of orgs) {
    const n = normalizeOrgName(org);
    const key = n.toLowerCase();
    if (n && !isSMMOrg(n) && !seen.has(key)) { seen.add(key); result.push(n); }
  }
  return result;
}

// =================== ВЛОЖЕНИЯ ===================
function collectAttachments(item) {
  let entries = [];
  if (Array.isArray(item.json.attachments) && item.json.attachments.length) {
    entries = item.json.attachments.map((a) => ({ fileName: a.filename || a.name || '', key: '' }));
  } else if (item.binary) {
    entries = Object.entries(item.binary).map(([key, b]) => {
      let fileName = b.fileName || key;
      if (fileName.length > 80 && !fileName.includes('.')) fileName = `attachment_${key}.${b.fileExtension || 'bin'}`;
      return { fileName, key, size: Number(b.fileSize) || 0 };
    });
  }
  const filtered = entries
    .filter((e) => e.fileName)
    .filter((e) => !/^image00\d+/i.test(e.fileName))
    .filter((e) => !/logo|signature|smime|winmail\.dat/i.test(e.fileName));
  const truncated = Math.max(0, filtered.length - CONFIG.maxAttachments);
  return { list: filtered.slice(0, CONFIG.maxAttachments), truncated };
}

function classifyAttachments(fileNames = []) {
  const result = { pdf: [], image: [], office: [], other: [] };
  for (const name of fileNames) {
    if (/\.pdf$/i.test(name)) result.pdf.push(name);
    else if (/\.(png|jpg|jpeg|gif|bmp)$/i.test(name)) result.image.push(name);
    else if (/\.(docx?|xlsx?|pptx?)$/i.test(name)) result.office.push(name);
    else result.other.push(name);
  }
  return result;
}

// =================== ДЕТЕКТОРЫ ===================
function isSofronova(contact = {}) {
  const name = String(contact.name || '').toLowerCase();
  const email = String(contact.email || '').toLowerCase();
  return /софронов/.test(name) || /sofronov/.test(name) || email.includes('sofronov');
}

function isTargetOcrSender(contact = {}) {
  const email = String(contact.email || '').toLowerCase().trim();
  if (!email) return false;
  if (CONFIG.myEmails.includes(email)) return false;
  if (CONFIG.targetOcrEmails.includes(email)) return true;
  return CONFIG.targetOcrDomains.some((d) => email.endsWith(`@${d}`));
}

function hasMyEmail(list = []) {
  return list.map((c) => String(c.email || '').toLowerCase().trim())
    .some((e) => CONFIG.myEmails.includes(e));
}

const WORK_STEMS = ['рекламац', 'дефект', 'сервисн', 'окраск', 'претенз',
  'замечан', 'согласован', 'корроз', 'отслоен', 'оборудован', 'ремонт',
  'заключен', 'витяз'].map((s) => s + STEM).concat([
  `дефектн${STEM}\\s+ведомост${STEM}`,
  `техническ${STEM}\\s+обслуживан${STEM}`,
  `запасн${STEM}\\s+част${STEM}`,
  `акты?\\s+(дефект${STEM}|освидетельств${STEM}|обследован${STEM}|выполнен${STEM}|сервис${STEM}|техничес${STEM})`,
]);
const WORK_ABBR = ['ТО', 'ППР', 'ЗИП', 'ПК\\s?19[56]'];
const RE_WORK = rx(WORK_STEMS.join('|'), 'i');
const RE_WORK_CS = new RegExp(`(?<!${W})(${WORK_ABBR.join('|')})(?!${W})`, 'u');

function detectWorkTopic(subject = '', text = '', attachments = []) {
  const haystack = `${subject}\n${text}\n${attachments.join(' ')}`;
  return RE_WORK.test(haystack) || RE_WORK_CS.test(haystack);
}

function detectWaitingOtherSide(subject = '', text = '') {
  const haystack = `${subject}\n${text}`.toLowerCase();
  const markers = ['ожидание ответа', 'ждём ответ', 'ждем ответ', 'после получения', 'после поступления',
    'предоставить фотографии', 'предоставить фото', 'направить фото', 'направить материалы',
    'ожидаются материалы', 'запрошенных фотографий', 'запрошенных фото', 'запрошенных данных',
    'ожидание рассмотрения', 'требуется рассмотрение'];
  return markers.some((m) => haystack.includes(m));
}

function detectUrgency(subject = '', text = '') {
  const haystack = `${subject}\n${text}`.toLowerCase();
  if (rx('срочн' + STEM).test(haystack) || rx('важно' + STEM).test(haystack) || /deadline/i.test(haystack)) return 'Высокая';
  if (rx('до\\s+\\d{2}\\.\\d{2}\\.\\d{4}').test(haystack) || rx('в\\s+срок\\s+до').test(haystack)) return 'Средняя';
  return 'Низкая';
}

function extractEquipment(text = '') {
  return [...new Set(String(text).match(RE_EQUIP) || [])];
}

function threadKeyFor(json) {
  const h = json.headers || {};
  const refs = String(h.references || h['References'] || '').match(/<[^>]+>/g) || [];
  const inReplyTo = (String(h['in-reply-to'] || h['In-Reply-To'] || '').match(/<[^>]+>/) || [''])[0];
  if (refs.length) return 'ref:' + refs[0];
  if (inReplyTo) return 'ref:' + inReplyTo;
  const subj = String(json.subject || '')
    .replace(/^((re|fwd?|отв|пересл)\s*(\[\d+\])?:\s*)+/i, '').trim().toLowerCase();
  return 'subj:' + (subj || (json.messageId || json.id || 'unknown'));
}

// =================== ПАРСИНГ ОДНОГО ПИСЬМА ===================
const item = $input.item;
const json = item.json;

const from = normalizeSingleContact(json.from);
const to = normalizeEmailList(json.to);
const cc = normalizeEmailList(json.cc);
const replyTo = normalizeEmailList(json.replyTo);

const subject = json.subject || 'без темы';
const date = json.date || json.internalDate || '';
const dateTs = Date.parse(date) || 0;

let cleanText = cleanupText(extractBestText(item) || 'текст пустой');
if (cleanText.length > 20000) cleanText = cleanText.slice(0, 20000) + '\n[…текст обрезан]';

const { list: attachEntries, truncated } = collectAttachments(item);
const attachments = attachEntries.map((e) => e.fileName);
const classifiedAttachments = classifyAttachments(attachments);

const isFromSofronovaF = isSofronova(from);
const isFromTarget = isTargetOcrSender(from);
const hasPdf = classifiedAttachments.pdf.length > 0;

const hasTopic15Slash = /(?:№\s*)?15\//i.test(subject);
const hasTopic15Underscore = /(?:№\s*)?15_/i.test(subject);
const hasTopic15 = hasTopic15Slash || hasTopic15Underscore;

const szPdfFiles = classifiedAttachments.pdf.filter((fn) => RE_SZ.test(fn));
const hasSzPdf = szPdfFiles.length > 0;

let pdfAnalysisReason = '';
if (hasPdf) {
  if (isFromTarget) pdfAnalysisReason = `Целевой отправитель: ${from.email || from.name}`;
  else if (isFromSofronovaF) pdfAnalysisReason = 'Письмо от <CLERK> + PDF';
  else if (hasTopic15Slash) pdfAnalysisReason = 'Тема содержит 15/ + PDF';
  else if (hasTopic15Underscore) pdfAnalysisReason = 'Тема содержит 15_ + PDF';
  else if (hasSzPdf) pdfAnalysisReason = `PDF с СЗ-: ${szPdfFiles.join(', ')}`;
}

const shouldAnalyzePdf = Boolean(hasPdf && (isFromTarget || isFromSofronovaF || hasTopic15 || hasSzPdf));

const email = {
  from, to, cc, replyTo, subject, date, dateTs,
  messageId: json.kbMessageId || '',
  attachments,
  attachmentsTruncated: truncated,
  classifiedAttachments,
  isFromSofronova: isFromSofronovaF,
  isFromTargetOcrSender: isFromTarget,
  hasPdf, hasTopic15Slash, hasTopic15Underscore, hasTopic15,
  szPdfFiles, hasSzPdf, pdfAnalysisReason, shouldAnalyzePdf,
  text: cleanText,
  myInTo: hasMyEmail(to),
  isSelfForward: CONFIG.myEmails.includes(String(from.email || '').toLowerCase())
    && hasMyEmail(to) && /^\s*(fw|fwd|пересл)\s*:/i.test(subject),
  myInCc: hasMyEmail(cc),
  isWorkTopic: detectWorkTopic(subject, cleanText, attachments),
  waitingOtherSide: detectWaitingOtherSide(subject, cleanText),
  urgencyHint: detectUrgency(subject, cleanText),
  fromOrg: detectOrg(from, subject, cleanText),
  toOrgs: uniqueNonSMMOrgs(to.map((c) => detectOrg(c, subject, cleanText))),
  ccOrgs: uniqueNonSMMOrgs(cc.map((c) => detectOrg(c, subject, cleanText))),
  mentionedOrgs: uniqueNonSMMOrgs(detectMentionedOrgs(subject, cleanText)),
  equipNumbers: extractEquipment(`${subject}\n${cleanText}\n${attachments.join(' ')}`),
  threadKey: threadKeyFor(json),
};

return {
  json: { email },
  binary: item.binary || {},
};

