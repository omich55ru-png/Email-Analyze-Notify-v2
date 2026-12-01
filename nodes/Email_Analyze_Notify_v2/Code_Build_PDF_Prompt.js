const kb = $json; // ответ KB Retrieve: { contextBlock, kbHits, kbDegraded, passthrough }
const p = kb.passthrough || {};
const meta = p.pdfCtx || {};

const trimmed = String(p.ocrText || '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, 20000);
// Текущее время в МСК (UTC+3, без летнего времени)
const d = new Date(Date.now() + 3 * 3600 * 1000);
const pad = (n) => String(n).padStart(2, '0');
const nowMsk = `${pad(d.getUTCDate())}.${pad(d.getUTCMonth() + 1)}.${d.getUTCFullYear()} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} МСК`;

const prompt = `Ты извлекаешь факты из OCR-текста PDF-документа для ведущего инженера сервисной службы ЗАО «СММ» <OWNER> ЗАО «СММ» производит, монтирует, обслуживает краны и продаёт запчасти.

Правила:
- Используй ТОЛЬКО текст документа ниже. Ничего не додумывай; если поля нет в тексте — пустая строка или пустой массив.
- Направление: если документ на бланке ЗАО «СММ» и имеет исходящий номер («Исх. №»), он ИСХОДЯЩИЙ от ЗАО «СММ», а ЗАО «СММ» — отправитель. Тогда сроки, обращённые к адресату, — обязанности адресата, а не ЗАО «СММ».
- Справка об организациях: ООО «ТТН» — дочерняя компания ООО «Новотранс Актив» (домен novotrans.com); это не опечатка OCR.
- Даты и номера пиши как в документе. Не предполагай опечаток, если текст читается однозначно.
- Поле quote — дословный фрагмент OCR-текста (10–200 символов), подтверждающий факт. Не перефразируй цитаты.
- Не давай советов, оценок рисков и рекомендаций: только факты.
- Сейчас: ${nowMsk}. Документ может быть датирован сегодняшним днём — это не ошибка.

Ответь СТРОГО одним JSON-объектом без markdown:
{
  "doc_type": "письмо | служебная записка | акт | претензия | счёт | договор | протокол | иное",
  "direction": "исходящий от ЗАО СММ | входящий в ЗАО СММ | внутренний ЗАО СММ | не определено",
  "number": "номер документа",
  "date": "ДД.ММ.ГГГГ",
  "sender": { "org": "", "person": "", "position": "" },
  "recipient": { "org": "", "person": "", "position": "" },
  "executor": "исполнитель документа, если указан",
  "subject": "предмет документа одной фразой",
  "summary": ["факт 1", "факт 2", "до 4 фактов"],
  "equipment": ["тип и заводской номер оборудования"],
  "references": ["упомянутые письма, договоры, пункты, РЭ"],
  "deadlines": [{ "who": "кто должен", "what": "что сделать", "due": "ДД.ММ.ГГГГ ЧЧ:ММ или ДД.ММ.ГГГГ", "consequence": "что будет при невыполнении, если указано", "quote": "дословная цитата" }],
  "periods": [{ "what": "что происходит", "from": "ДД.ММ.ГГГГ", "to": "ДД.ММ.ГГГГ", "quote": "дословная цитата" }],
  "mentions_me": "да, если упомянут <OWNER>; иначе нет",
  "ocr_quality": "хорошее | среднее | плохое",
  "unreadable": ["что не удалось прочитать"]
}

Контекст письма (для справки, не источник фактов документа):
- Отправитель письма: ${meta.fromName || ''}
- Тема письма: ${meta.subject || ''}

Текст документа после OCR:
${trimmed || '[OCR-текст пустой или не распознан]'}${kb.contextBlock ? '\n\nСправочный контекст базы знаний (при противоречии приоритет у документа; факты из него в JSON не переносить):' + kb.contextBlock : ''}`;

return {
  json: {
    models: ['deepseek/deepseek-v4-pro', 'qwen/qwen3-next-80b-a3b-instruct'],
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.1,
    max_tokens: 8000,
    reasoning: { enabled: false },
    response_format: { type: 'json_object' },
    provider: { zdr: true, data_collection: 'deny', allow_fallbacks: true },
    passthrough: p,
    kbDegraded: Boolean(kb.kbDegraded),
    kbSources: Array.isArray(kb.kbSources) ? kb.kbSources : [],
  },
};

