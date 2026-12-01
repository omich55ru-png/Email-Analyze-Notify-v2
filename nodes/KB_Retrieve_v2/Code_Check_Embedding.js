const emb = $input.first().json;
const base = $('Code: Normalize Inputs').first().json;
const vector = emb?.data?.[0]?.embedding;
const ok = Array.isArray(vector) && vector.length > 0;
const vectorSearchBody = ok ? {
  vector,
  // Берём больше кандидатов: после смысловой проверки часть отсеется.
  limit: 12,
  with_payload: true,
  with_vector: false,
  score_threshold: base.retroMode ? 0.62 : 0.72, // retro: прецеденты ближе к 0.62–0.7
  filter: base.vectorFilter,
} : null;
return [{ json: { ...base, vector: ok ? vector : null, vectorSearchBody, kbDegraded: !ok } }];

