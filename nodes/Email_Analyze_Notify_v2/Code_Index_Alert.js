const PREFIX = String($workflow.name || '').endsWith('-test') ? '[TEST] ' : '';
// Диагностический алерт: embedding/upsert завершились ошибкой. skip_index — штатный исход и сюда не попадает.
return {
  json: {
    tgAlertText: `${PREFIX}⚠️ <b>Не удалось записать в базу знаний</b>\nИсточник: ${String($json.passthrough?.source_uid || '').slice(0, 120)}\nПричина: ${String($json.reason || 'ошибка embedding/upsert').slice(0, 200)}`,
    passthrough: {},
  },
};

