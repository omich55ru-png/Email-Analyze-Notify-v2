// Группировка в реальные треды: References/In-Reply-To, fallback — нормализованная тема
function formatContactLite(contact = {}) {
  if (!contact.name) return contact.email || '';
  const parts = String(contact.name).replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const looksLikePerson = parts.length >= 2 && parts.length <= 3
    && /^[А-ЯЁA-Z][а-яёa-z-]+$/.test(parts[0]) && !/(ООО|ЗАО|АО|ПАО)/.test(contact.name);
  return looksLikePerson ? `${parts[0]} ${parts[1]}` : parts.join(' ');
}

const items = $input.all();
const threads = new Map();
for (const item of items) {
  const email = item.json.email;
  if (!email) continue;
  const key = email.threadKey || ('msg:' + email.messageId);
  if (!threads.has(key)) threads.set(key, []);
  threads.get(key).push({ item, email });
}

const threadList = [...threads.entries()].map(([key, arr]) => {
  arr.sort((a, b) => (a.email.dateTs || 0) - (b.email.dateTs || 0));
  return { key, arr, lastTs: arr[arr.length - 1].email.dateTs || 0 };
});
threadList.sort((a, b) => a.lastTs - b.lastTs);

const out = [];
for (const { key, arr } of threadList) {
  arr.forEach(({ email }, idx) => {
    const limit = idx === arr.length - 1 ? 12000 : 2500;
    if (email.text.length > limit) email.text = email.text.slice(0, limit) + '\n[…обрезано]';
    email.index = idx + 1;
  });

  const last = arr[arr.length - 1].email;

  const threadText = arr.map(({ email: mail }) => {
    const fromText = formatContactLite(mail.from);
    const toText = mail.to.map(formatContactLite).filter(Boolean).join(', ');
    const ccText = mail.cc.map(formatContactLite).filter(Boolean).join(', ');
    const fromWithOrg = `${fromText || 'неизвестный'}${mail.fromOrg && !/СММ/.test(mail.fromOrg) ? ` (${mail.fromOrg})` : ''}`;

    let attachmentsText = 'нет';
    if (mail.attachments.length) {
      const parts = [];
      if (mail.classifiedAttachments.pdf.length) parts.push(`PDF: ${mail.classifiedAttachments.pdf.join(', ')}`);
      if (mail.classifiedAttachments.image.length) parts.push(`Изображения: ${mail.classifiedAttachments.image.join(', ')}`);
      if (mail.classifiedAttachments.office.length) parts.push(`Офисные: ${mail.classifiedAttachments.office.join(', ')}`);
      if (mail.classifiedAttachments.other.length) parts.push(`Прочие: ${mail.classifiedAttachments.other.join(', ')}`);
      attachmentsText = parts.join('; ') || mail.attachments.join(', ');
      if (mail.attachmentsTruncated) attachmentsText += `; …и ещё ${mail.attachmentsTruncated} файл(ов)`;
    }

    return [
      `[Письмо ${mail.index}]`,
      `От: ${fromWithOrg}`,
      `Кому: ${toText || 'не указано'}`,
      `Организации получателей: ${mail.toOrgs.length ? mail.toOrgs.join(', ') : 'нет'}`,
      `Копия: ${ccText || 'нет'}`,
      `Организации в копии: ${mail.ccOrgs.length ? mail.ccOrgs.join(', ') : 'нет'}`,
      `Упомянутые организации: ${mail.mentionedOrgs.length ? mail.mentionedOrgs.join(', ') : 'нет'}`,
      `Тема: ${mail.subject}`,
      `Дата: ${mail.date}`,
      `Мой статус в письме: ${mail.myInTo ? 'Я в основных получателях' : mail.myInCc ? 'Я в копии' : 'Меня нет среди адресатов'}`,
      `Рабочая тема: ${mail.isWorkTopic ? 'да' : 'нет'}`,
      `Следующий шаг, вероятно, на другой стороне: ${mail.waitingOtherSide ? 'да' : 'нет'}`,
      `Вложения: ${attachmentsText}`,
      `PDF с СЗ-: ${mail.hasSzPdf ? mail.szPdfFiles.join(', ') : 'нет'}`,
      'Текст:',
      mail.text,
    ].join('\n');
  }).join('\n\n--- СЛЕДУЮЩЕЕ ПИСЬМО В ВЕТКЕ ---\n\n');

  const mergedBinary = {};
  arr.forEach(({ item }, i) => {
    for (const [bKey, bVal] of Object.entries(item.binary || {})) {
      mergedBinary[`e${i}_${bKey}`] = bVal;
    }
  });

  out.push({
    json: {
      threadId: key,
      threadMessageIds: arr.map(({ email }) => email.messageId).filter(Boolean),
      emails: arr.map(({ email }) => email),
      threadText,
      lastEmailMeta: last,
      threadEquipment: [...new Set(arr.flatMap(({ email }) => email.equipNumbers || []))],
    },
    binary: mergedBinary,
  });
}
return out;

