// Один item на тред: несколько PDF одного письма → одно главное сообщение
const seen = new Set();
const out = [];
for (const item of $input.all()) {
  const id = item.json.threadId || String(item.json.emailIndex?.source_uid || '');
  if (seen.has(id)) continue;
  seen.add(id);
  out.push({ json: { tgMainText: item.json.tgMainText, emailIndex: item.json.emailIndex, threadId: id } });
}
return out;

