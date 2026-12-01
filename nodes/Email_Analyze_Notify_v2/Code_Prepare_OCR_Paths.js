const inbox = $env.OCR_INBOX || '/srv/ocr/inbox';
const outbox = $env.OCR_OUTBOX || '/srv/ocr/outbox';
const jobId = `${$execution.id}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
const pdfFileName = `${jobId}.pdf`;
const txtFileName = `${jobId}.txt`;

return {
  json: {
    ...$json,
    pdfBaseName: jobId,
    pdfFileName,
    sidecarFileName: txtFileName,
    paths: {
      ocrInputPath: `${inbox}/${pdfFileName}`,
      ocrOutputPdfPath: `${outbox}/${pdfFileName}`,
      ocrOutputTxtPath: `${outbox}/${txtFileName}`,
    },
  },
  binary: $binary,
};

