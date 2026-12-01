const buffer = await this.helpers.getBinaryDataBuffer($itemIndex, 'data');
const ocrText = buffer.toString('utf8').trim();
return {
  json: { ...$('Code: Check OCR Fallback Exit').item.json, ocrText, ocrTextLength: ocrText.length, ocrFallbackUsed: true },
  binary: {},
};
