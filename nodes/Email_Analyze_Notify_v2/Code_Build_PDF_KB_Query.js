// KB-запрос по OCR-тексту; номера оборудования из OCR — только рядом с маркерами (OCR ошибается в цифрах)
const j = $json;
const meta = j.pdfCtx || {};
const W = '[\\p{L}\\p{N}_]';
const RE_EQUIP = new RegExp(`(?<!${W})20\\d{5}(?!${W})`, 'gu');

const searchQuery = [meta.subject || '', String(j.ocrText || '').slice(0, 1500), meta.fromOrg || '']
  .filter(Boolean).join('\n').trim();

const CONTEXT = ['зав', 'инв', '№', 'кран', 'тельфер', 'hoist', 'crane'];
const text = String(j.ocrText || '');
const ocrEquip = [];
for (const m of text.matchAll(RE_EQUIP)) {
  const before = text.slice(Math.max(0, m.index - 40), m.index).toLowerCase();
  if (CONTEXT.some((c) => before.includes(c))) ocrEquip.push(m[0]);
}
const fileEquip = String(j.originalPdfFileName || '').match(RE_EQUIP) || [];
const equipment = [...new Set([...ocrEquip, ...fileEquip])];
const orgs = [...new Set([meta.fromOrg].filter((o) => o && !/СММ|ППК/.test(o)))];

return {
  json: {
    searchQuery,
    equipment,
    orgs,
    passthrough: {
      ocrText: j.ocrText,
      pdfCtx: meta,
      originalPdfFileName: j.originalPdfFileName,
      pdfAnalysisReason: j.pdfAnalysisReason,
      oversizedSkipped: j.oversizedSkipped || [],
      ocrEquipment: equipment,
      paths: j.paths,
      threadId: j.threadId,
    },
  },
};

