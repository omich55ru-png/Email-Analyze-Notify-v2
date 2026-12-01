const inp = $input.first().json;

function toArr(v) {
  if (Array.isArray(v)) return v.filter(Boolean);
  if (typeof v === 'string' && v.trim()) {
    try { const p = JSON.parse(v); return Array.isArray(p) ? p.filter(Boolean) : [v]; }
    catch (e) { return [v]; }
  }
  return [];
}

const searchQuery = String(inp.searchQuery || '').trim();
const equipment = toArr(inp.equipment);
const orgs = toArr(inp.orgs);
const excludeEquipment = toArr(inp.exclude_equipment);
const excludeUids = toArr(inp.exclude_uids);
const excludeThread = String(inp.exclude_thread || '').trim();
const excludeNames = toArr(inp.exclude_names);
const retroMode = String(inp.mode || '') === 'retro';
const components = toArr(inp.components);
const should = [
  ...equipment.map((n) => ({ key: 'equipment', match: { value: n } })),
  ...(retroMode ? [] : orgs.map((o) => ({ key: 'orgs', match: { value: o } }))),
];

// Применяем одни и те же исключения к векторному и метаданному поиску.
const mustNot = [{ key: 'source_type', match: { value: 'analysis' } }];
if (excludeUids.length) mustNot.push({ key: 'source_uid', match: { any: excludeUids } });
if (excludeThread) mustNot.push({ key: 'thread_id', match: { value: excludeThread } });
if (excludeNames.length) mustNot.push({ key: 'source_name', match: { any: excludeNames } });
if (excludeEquipment.length) mustNot.push({ key: 'equipment', match: { any: excludeEquipment } });
const commonFilter = {
  must: [{ key: 'access_level', match: { value: 'service_dept' } }],
  must_not: mustNot,
};
const searchBody = {
  filter: { ...commonFilter, ...(should.length ? { should } : {}) },
  limit: 20,
  with_payload: true,
  with_vector: false,
};
return [{
  json: {
    searchQuery, searchBody, vectorFilter: commonFilter, retroMode, equipment, components,
    hasQuery: searchQuery.length > 3,
    hasKeys: should.length > 0,
    passthrough: inp.passthrough || {},
  },
  binary: $input.first().binary || {},
}];

