const RE_SZ = /(СЗ|C3|CZ|СЗ)\s*[-–—_]/i;
const MAX_PDF_BYTES = 30 * 1024 * 1024;
const output = [];
const groups = $('Code: Group Threads').all();

for (const item of $input.all()) {
  const j = item.json;
  const meta = j.lastEmailMeta || {};
  const ownBinary = item.binary && Object.keys(item.binary).length ? item.binary : null;
  const src = ownBinary || (groups.find((g) => g.json.threadId === j.threadId)?.binary || {});
  const binaryEntries = Object.entries(src);

  const pdfEntries = binaryEntries.filter(([, b]) => {
    const fn = String(b?.fileName || '');
    const mt = String(b?.mimeType || '').toLowerCase();
    return mt.includes('pdf') || /\.pdf$/i.test(fn);
  });
  const ctx = {
    subject: meta.subject || '',
    fromName: meta.from?.name || meta.from?.email || '',
    fromEmail: meta.from?.email || '',
    fromOrg: meta.fromOrg || '',
    messageId: meta.messageId || '',
    date: meta.date || '',
    attachments: meta.attachments || [],
    myInTo: Boolean(meta.myInTo),
    myInCc: Boolean(meta.myInCc),
    isSelfForward: Boolean(meta.isSelfForward),
    forwardedText: String(meta.text || '').slice(0, 3000),
  };
  if (!pdfEntries.length) {
    output.push({ json: { threadId: j.threadId, pdfCtx: ctx, originalPdfFileName: (meta.classifiedAttachments?.pdf || []).join(', '),
      pickError: 'PDF не найден в binary письма (вложение потеряно при обработке)', oversizedSkipped: [] } });
    continue;
  }

  const oversized = [];
  const fit = pdfEntries.filter(([k, b]) => {
    const size = Number(b?.fileSize) || 0;
    if (size > MAX_PDF_BYTES) { oversized.push(b.fileName || k); return false; }
    return true;
  });

  if (!fit.length) {
    output.push({ json: { threadId: j.threadId, pdfCtx: ctx, originalPdfFileName: oversized.join(', '),
      pickError: `все PDF больше ${MAX_PDF_BYTES / 1024 / 1024} МБ: ${oversized.join(', ')}`, oversizedSkipped: oversized } });
    continue;
  }

  const szEntries = fit.filter(([, b]) => RE_SZ.test(String(b?.fileName || '')));
  const target = szEntries.length ? szEntries : fit;

  for (const [binaryKey, pdfBinary] of target) {
    const fileName = pdfBinary.fileName || 'input.pdf';
    let reason = 'PDF с СЗ-';
    if (!RE_SZ.test(fileName)) {
      if (meta.isFromTargetOcrSender) reason = `Целевой отправитель: ${meta.from?.email || 'неизвестный адрес'}`;
      else if (meta.isFromSofronova) reason = 'Письмо от <CLERK>';
      else if (meta.hasTopic15Slash) reason = 'Тема содержит 15/';
      else if (meta.hasTopic15Underscore) reason = 'Тема содержит 15_';
    }
    output.push({
      json: {
        threadId: j.threadId,
        pdfCtx: ctx,
        originalPdfFileName: fileName,
        pdfAnalysisReason: reason,
        oversizedSkipped: oversized,
        pickError: '',
      },
      binary: { pdf: pdfBinary },
    });
  }
}

return output;

