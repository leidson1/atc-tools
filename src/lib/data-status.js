// As datas de emenda não têm hora. A sincronização é um instante em UTC.
export function formatAmendment(ymd) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd || '');
  if (!m || !Number.isFinite(Date.parse(ymd)) || new Date(ymd).toISOString().slice(0, 10) !== ymd) return '';
  return `${m[3]}/${m[2]}/${m[1]}`;
}

export function formatSyncDate(iso) {
  if (!Number.isFinite(Date.parse(iso))) return 'Indisponível';
  const options = { timeZone: 'America/Sao_Paulo' };
  const day = new Date(iso).toLocaleDateString('pt-BR', options);
  const hour = new Date(iso).toLocaleTimeString('pt-BR', { ...options, hour: '2-digit', minute: '2-digit' });
  return `${day} · ${hour} BRT`;
}

// Comparamos com a publicação do ATC Tools. Isso não comprova vigência operacional.
export function publicationStatus(localHash, localSync, published, now = Date.now()) {
  const validHash = (value) => typeof value === 'string' && /^[0-9a-f]{12}$/.test(value);
  const comparable = validHash(localHash) && validHash(published?.data_hash);
  if (comparable && localHash !== published.data_hash) {
    return { state: 'different', syncedAt: localSync };
  }

  // Uma revalidação sem mudança de conteúdo também vale para a cópia offline.
  const syncedAt = comparable && Date.parse(published.data_synced_at) > (Date.parse(localSync) || 0)
    ? published.data_synced_at : localSync;
  const time = Date.parse(syncedAt);
  if (!Number.isFinite(time) || time > now) return { state: 'unknown', syncedAt: null };
  if (now - time >= 7 * 86400000) return { state: 'stale', syncedAt };
  return { state: comparable ? 'same' : 'unknown', syncedAt };
}
