// A data de referência das camadas do GeoAISWEB é UTC. A propriedade
// emenda_futura é apenas informativa e nunca bloqueia a emenda atual.
export const WAIT_FOR_AMENDMENT = 6;

export function amendmentDate(value) {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}Z?$/.test(value)) {
    const date = value.replace(/Z$/, '');
    const time = Date.parse(date + 'T00:00:00Z');
    if (Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === date) return date;
  }
  throw new Error('GeoAISWEB: emenda invalida: ' + value);
}

export class UpcomingAmendmentError extends Error {
  constructor(date) {
    super('GeoAISWEB: emenda futura ' + date + ', aguardando a data UTC.');
    this.name = 'UpcomingAmendmentError';
    this.date = date;
  }
}

export function assertCurrentAmendments(values, asOf = new Date().toISOString().slice(0, 10)) {
  const today = amendmentDate(asOf);
  // Só a antecipação da véspera é esperada. Datas mais distantes ainda
  // exigem revisão, para que um ano incorreto não suspenda o fluxo em silêncio.
  const tomorrow = new Date(Date.parse(today + 'T00:00:00Z') + 86_400_000).toISOString().slice(0, 10);
  let pending = false;
  for (const value of new Set(values)) {
    if (value == null || value === '') continue;
    const date = amendmentDate(value);
    if (date > tomorrow) throw new Error('GeoAISWEB: emenda futura fora da janela de um dia: ' + date);
    if (date === tomorrow) pending = true;
  }
  if (pending) throw new UpcomingAmendmentError(tomorrow);
}
