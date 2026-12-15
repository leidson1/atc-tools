// Field edits and ordinary contact logs never imply completion.
const medical = 'app-emerg-medica';
const fields = {
  [medical]: {
    a: ['Nome', 'Sexo', 'Idade', 'Pouso estimado', 'Enfermidade', 'Aparência', 'Sintomas'],
  },
  'app-emerg-assistencia': {
    'a.i': ['Tipo de aeronave'], 'a.ii': ['Tipo de emergência'],
    'a.iii': ['Intenções da tripulação'], 'a.iv': ['Posição', 'Nível'],
    'a.v': ['Autonomia', 'Pessoas a bordo', 'Carga perigosa'],
    'b.i': ['Tipo de aeronave'], 'b.ii': ['Tipo de emergência'],
    'b.iii': ['Cabeceira', 'Pouso estimado'],
    'b2.2.i': ['Tipo de aeronave'], 'b2.2.ii': ['Tipo de emergência'],
    'b2.2.iii': ['Cabeceira', 'Pouso estimado'],
  },
  'app-emerg-bomba': {
    '1.b.i': ['Tipo de aeronave', 'Matrícula', 'Operador'],
    '1.b.ii': ['Pessoas a bordo'], '1.b.iii': ['Pouso estimado'],
    '1.b.iv': ['Carga perigosa e natureza'], '1.b.v': ['Outros dados'],
  },
  'app-acidente': {
    '6.a': ['Tipo e matrícula'], '6.b': ['Data', 'Hora'], '6.c': ['Fase do voo'],
    '6.d': ['Condições meteorológicas'], '6.e': ['Regras de voo'], '6.f': ['Auxílios visuais'],
    '6.g': ['Procedimento de tráfego aéreo'], '6.h': ['Equipamentos de radionavegação'],
  },
};

export function fieldLabels(step) {
  return fields[step.protocolId]?.[step.key] || [];
}

export function fieldEntries(step) {
  return fieldLabels(step).flatMap(label => {
    const value = step.values?.[label]?.trim();
    return value ? [[label, value]] : [];
  });
}

export function isPrivate(step) {
  return step.protocolId === medical && step.key === 'a';
}

export function flattenProtocol(protocol) {
  const out = [];
  function walk(steps, depth, parent) {
    for (const item of steps) {
      const key = parent ? `${parent}.${item.n}` : String(item.n);
      // B describes the relay via TWR. B.i describes a separate conditional action.
      // Keep the original numbering and indentation, but never derive B from B.i.
      const relay = protocol.id === medical && key === 'b';
      out.push({
        protocolId: protocol.id, key, n: item.n, text: item.text, depth, parent,
        redirectTo: item.redirectTo || '', hasChildren: Boolean(item.children?.length),
        relay, contacts: relay ? ['TWR-PJ'] : item.contacts || [],
        status: 'pending', completedAt: null, contactedWith: [], naReason: '', notes: [], values: {},
      });
      if (item.children) walk(item.children, depth + 1, key);
    }
  }
  walk(protocol.steps, 0, '');
  return out;
}

export function restoreSteps(protocol, savedSteps, legacy = false) {
  const saved = new Map(savedSteps.map(s => [s.key, s]));
  return flattenProtocol(protocol).map(step => {
    const old = saved.get(step.key);
    if (!old) return step;
    // Older builds marked B automatically when B.i was finished, even without a TWR record.
    const derived = legacy && step.relay && old.status === 'done';
    step.status = derived ? 'pending' : old.status || 'pending';
    step.completedAt = derived ? null : old.completedAt || null;
    step.contactedWith = Array.isArray(old.contactedWith) ? old.contactedWith : [];
    step.naReason = old.naReason || '';
    step.notes = Array.isArray(old.notes) ? old.notes : [];
    if (!isPrivate(step)) {
      step.valuesAt = old.valuesAt || null;
      for (const label of fieldLabels(step)) {
        if (typeof old.values?.[label] === 'string') step.values[label] = old.values[label];
      }
    }
    return step;
  });
}

export function toggleContact(step, tag, time) {
  if (!step.contacts.includes(tag) || step.status === 'na') return;
  const current = step.contactedWith.findIndex(c => c.tag === tag);
  if (current < 0) step.contactedWith.push({ tag, when: time });
  else step.contactedWith.splice(current, 1);
}


// A combined confirmation is restricted to the two distinct medical relays.
// Older contacts, created independently, keep their own time and undo history.
export function relayContact(step) {
  if (step.protocolId !== medical) return '';
  if (step.key === 'b') return 'TWR-PJ';
  if (step.key === 'b.i') return 'APOC';
  return '';
}

export function confirmRelay(step, time) {
  const tag = relayContact(step);
  if (!tag || step.status !== 'pending' || !step.contacts.includes(tag)) return false;
  if (!step.contactedWith.some(entry => entry.tag === tag)) {
    step.contactedWith.push({ tag, when: time, combined: true });
  }
  step.status = 'done';
  step.completedAt = time;
  return true;
}

export function reopenStep(step) {
  const tag = relayContact(step);
  if (tag) step.contactedWith = step.contactedWith.filter(entry =>
    !(entry.tag === tag && entry.combined && entry.when === step.completedAt));
  step.status = 'pending';
  step.completedAt = null;
  step.naReason = '';
}

export function serializeSession(session) {
  return JSON.stringify(session, function (key, value) {
    if (key === 'values' && isPrivate(this)) return undefined;
    return value;
  });
}
