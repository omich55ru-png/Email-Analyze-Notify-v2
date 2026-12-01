const PREFIX = String($workflow.name || '').endsWith('-test') ? '[TEST] ' : '';
const esc = (s) => String(s ?? '').replace(/&/g, '&' + 'amp;').replace(/</g, '<' + 'lt;').replace(/>/g, '>' + 'gt;');
let reason;
if ($json.pickError) reason = $json.pickError;
else if ($json.ocrFailed) reason = $json.ocrError || `код выхода ${$json.ocrExitCode}`;
else reason = `OCR распознал слишком мало текста (${$json.ocrTextLength || 0} симв.)`;
return {
  json: {
    tgAlertText: `${PREFIX}⚠️ <b>[2/2] Вложение не проанализировано</b>\nФайл: ${esc($json.originalPdfFileName || '')}\nПисьмо: ${esc($json.pdfCtx?.subject || '')}\nПричина: ${esc(reason)}\n<i>Итоговых срочности и роли нет — ориентируйтесь на предварительное сообщение [1/2] и откройте PDF вручную.</i>`,
    passthrough: { paths: $json.paths || {} },
  },
};

