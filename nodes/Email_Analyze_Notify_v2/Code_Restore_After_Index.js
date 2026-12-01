// Восстановление контекста после вызова sub-workflow (контракт: sub возвращает passthrough и binary)
const p = $json.passthrough || {};
return { json: { ...p, _subResult: { sent: $json.sent, indexed: $json.indexed, parts: $json.parts } }, binary: $binary };

