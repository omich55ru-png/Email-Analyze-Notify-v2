// Читаем код второго OCR-запуска из stdout.
const stdout = String($json.stdout || '');
const stderr = String($json.stderr || '');
const m = stdout.match(/OCR_EXIT:(\d+)/);
const code = m ? Number(m[1]) : -1;
let reason = '';
if (code === 124) reason = 'таймаут 600 c при повторном OCR';
else if (code !== 0) reason = (stderr || stdout).slice(-300).trim() || 'ошибка повторного OCR (код ' + code + ')';
return {
  json: { ...$('Code: Prepare OCR Paths').item.json, ocrExitCode: code, ocrFailed: code !== 0, ocrError: reason, ocrFallbackUsed: true },
  binary: $binary,
};
