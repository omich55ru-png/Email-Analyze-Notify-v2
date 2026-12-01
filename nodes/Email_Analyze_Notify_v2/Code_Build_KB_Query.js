const data = $json;
const meta = data.lastEmailMeta || {};

// CONFIG: словари [стем, каноническая форма для запроса] — пополнять по реальным письмам
const COMPONENTS = [
  ['нагревател', 'нагреватель'], ['гидротолкател', 'гидротолкатель'],
  ['электродвигател', 'электродвигатель'], ['двигател', 'двигатель'],
  ['кулачков', 'кулачковый выключатель'], ['концевик', 'концевой выключатель'],
  ['конечный выключатель', 'конечный выключатель'],
  ['тормоз', 'тормоз'], ['колодк', 'тормозные колодки'], ['редуктор', 'редуктор'],
  ['подшипник', 'подшипник'], ['муфт', 'муфта'], ['канат', 'канат'],
  ['барабан', 'барабан'], ['крюк', 'крюковая подвеска'], ['тельфер', 'тельфер'],
  ['лебедк', 'лебёдка'], ['лебёдк', 'лебёдка'], ['токосъем', 'токосъём'], ['токосъём', 'токосъём'],
  ['частотник', 'частотный преобразователь'], ['преобразовател', 'преобразователь частоты'],
  ['выпрямител', 'выпрямитель'], ['инвертор', 'инвертор'], ['конденсатор', 'конденсаторная установка'],
  ['предохранител', 'предохранитель'], ['плавк', 'плавкая вставка'], ['разъед', 'разъединитель'],
  ['автоматический выключатель', 'автоматический выключатель'],
  ['контактор', 'контактор'], ['пускател', 'пускатель'], ['реле', 'реле'],
  ['датчик', 'датчик'], ['энкодер', 'энкодер'],
  ['ограничитель грузоподъемност', 'ограничитель грузоподъёмности'],
  ['ограничитель грузоподъёмност', 'ограничитель грузоподъёмности'],
  ['букса', 'букса'], ['гидроцилиндр', 'гидроцилиндр'], ['насос', 'насос'],
  ['кабель', 'кабель'], ['пульт управления', 'пульт управления'], ['джойстик', 'джойстик'],
  ['модул', 'модуль'], ['привод', 'привод'], ['дроссел', 'дроссель'],
  ['тиристор', 'тиристор'], ['вентилятор', 'вентилятор'], ['аккумулятор', 'аккумулятор'],
];
const FAULTS = [
  ['неисправн', 'неисправность'], ['отказ', 'отказ'], ['поломк', 'поломка'],
  ['из строя', 'выход из строя'], ['не работает', 'не работает'], ['не срабатывает', 'не срабатывает'],
  ['перегрев', 'перегрев'], ['греется', 'перегрев'], ['греётся', 'перегрев'],
  ['шум', 'шум'], ['вибрац', 'вибрация'], ['трещин', 'трещина'], ['износ', 'износ'],
  ['замен', 'замена'], ['ремонт', 'ремонт'], ['дефект', 'дефект'], ['претензи', 'претензия'],
  ['заклин', 'заклинивание'], ['утечк', 'утечка'], ['обрыв', 'обрыв'], ['люфт', 'люфт'],
  ['хлопок', 'хлопок'], ['нагар', 'нагар'], ['залип', 'залипание'],
  ['выбило', 'выбило автомат'], ['вырубило', 'выбило автомат'],
  ['дуга', 'электрическая дуга'], ['коротк', 'короткое замыкание'], ['замыкание', 'замыкание'],
  ['пробой', 'пробой'], ['искр', 'искрение'],
];
// Нерабочие темы: KB пропускаем независимо от детектора isWorkTopic (если нет техники)
const NONWORK = ['день рождения', 'д/р', 'поздравлен', 'подарок', 'сбор средств', 'сборе средств',
  'обновление подписи', 'подпись в письмах', 'подписи в письмах', 'подпись в outlook'];
const NONWORK_RE = /(^|[^а-яё])д[./]?р[.]?([^а-яё]|$)/i; // ДР, Д/р, д.р. в теме

const haystack = (String(meta.subject || '') + '\n' + String(meta.text || '')).toLowerCase();
const foundComponents = [...new Set(COMPONENTS.filter(([stem]) => haystack.includes(stem)).map(([, w]) => w))].slice(0, 8);
const foundFaults = [...new Set(FAULTS.filter(([stem]) => haystack.includes(stem)).map(([, w]) => w))].slice(0, 5);
// CONFIG: типы кранов для retro-запроса
const CRANE_TYPES = [[/витяз/, 'Витязь'], [/аист/, 'Аист'], [/стриж/, 'Стриж'], [/[сc][-\s]?4000/, 'С4000']];
const craneTypes = [...new Set(CRANE_TYPES.filter(([re]) => re.test(haystack)).map(([, n]) => n))].slice(0, 2);
const nonWorkHit = NONWORK.some((w) => haystack.includes(w)) || NONWORK_RE.test(String(meta.subject || ''));

const baseEquipment = Array.isArray(data.threadEquipment) ? data.threadEquipment : [];
// CONFIG: краткие номера кранов из писем -> заводские номера в базе (соответствие проверить!)
const CRANE_ALIASES = [
  { re: /[сc][-\s]?4000/i, map: { '914': '2015021', '915': '2015022', '916': '2015023' } },
];
const aliasHits = [];
for (const g of CRANE_ALIASES) {
  if (!g.re.test(haystack)) continue;
  for (const [short, full] of Object.entries(g.map)) {
    if (new RegExp('(^|[^0-9])' + short + '([^0-9]|$)').test(haystack)) aliasHits.push([short, full]);
  }
}
const equipment = [...new Set([...baseEquipment.map(String), ...aliasHits.map(([, f]) => f)])];
const craneLabel = aliasHits.map(([s, f]) => s + ' (№' + f + ')').join(', ');
const orgs = [...new Set([
  meta.fromOrg, ...(meta.toOrgs || []), ...(meta.ccOrgs || []), ...(meta.mentionedOrgs || []),
].filter((o) => o && !o.includes('СММ') && !o.includes('ППК')))];

// Режим «ретроспектива»: в письме есть и узел, и признак неисправности —
// ищем похожие случаи на ДРУГИХ кранах, а не похожие письма
const retroMode = foundComponents.length > 0 && foundFaults.length > 0;

let searchQuery;
if (retroMode) {
  // Запрос из узла, неисправности и типа крана, без общих слов
  searchQuery = [...foundFaults.slice(0, 2), ...foundComponents.slice(0, 4)].join(', ')
    + (craneTypes.length ? ', кран ' + craneTypes.join(' ') : '');
} else {
  searchQuery = [
    meta.subject || '',
    String(meta.text || '').substring(0, 1500),
    meta.fromOrg || '',
  ].filter(Boolean).join('\n').trim();
}

// Пропуск KB: нерабочая тема без техники (рассылки, ДР и т.п.) или пустой запрос
const kbSkip = ((!meta.isWorkTopic || nonWorkHit) && equipment.length === 0 && foundComponents.length === 0)
  || (!retroMode && !searchQuery);

// Эхо текущей переписки: по uid писем батча, по thread_id (новые индексы), по теме (старые)
const excludeUids = (Array.isArray(data.threadMessageIds) ? data.threadMessageIds : [])
  .filter(Boolean).map((m) => 'email-' + m);
const cleanSubject = String(meta.subject || '').replace(/^(re|fw|fwd):\s*/i, '').trim();
const excludeNames = [...new Set([
  String(meta.subject || '').trim(),
  cleanSubject,
  'RE: ' + cleanSubject,
  'FW: ' + cleanSubject,
].filter(Boolean))];

const should = [
  ...equipment.map((n) => ({ key: 'equipment', match: { value: n } })),
  ...orgs.map((o) => ({ key: 'orgs', match: { value: o } })),
];

const searchBody = {
  filter: {
    must: [{ key: 'access_level', match: { value: 'service_dept' } }],
    must_not: [{ key: 'source_type', match: { value: 'analysis' } }],
    ...(should.length ? { should } : {}),
  },
  limit: 4,
  with_payload: true,
  with_vector: false,
};

return {
  json: {
    ...data,
    searchQuery: kbSkip ? '' : searchQuery,
    equipment: kbSkip ? [] : equipment,
    orgs: kbSkip ? [] : orgs,
    searchBody,
    kbSkip,
    kbMode: retroMode ? 'retro' : 'classic',
    kbComponents: foundComponents,
    kbExcludeUids: kbSkip ? [] : excludeUids,
    kbExcludeEquipment: [], // текущий кран не исключаем: нужна повторяемость на нём
    kbExcludeThread: kbSkip ? '' : String(data.threadId || ''),
    kbExcludeNames: kbSkip ? [] : excludeNames,
    kbCraneLabel: craneLabel,
    kbComponentsList: foundComponents,
  },
  binary: $binary,
};

