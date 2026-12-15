import { fieldLabels } from './ops-items.js';

// The order comes from the existing checklist. Only geometry and headings live here.
// Numeric spans describe a 12-column form, one entry per original field.
const assistance = 'app-emerg-assistencia';
const layouts = {
  [assistance]: {
    a: { title: 'Dados da aeronave', spans: [6, 6, 12, 5, 3, 4, 5, 7] },
    b: { title: 'Repasse à TWR-PJ', spans: [6, 6, 6, 6] },
    'b2.2': { title: 'Repasse aos CCI', spans: [6, 6, 6, 6] },
  },
  'app-emerg-bomba': {
    '1.b': { title: 'Dados da aeronave', spans: [4, 4, 4, 6, 6, 12, 12] },
  },
  'app-acidente': {
    '6': { title: 'Dados da ocorrência', spans: [6, 3, 3, 6, 6, 6, 6, 6, 6] },
  },
};

export function dataGroup(steps, step) {
  const layout = layouts[step?.protocolId];
  if (!layout) return null;
  const key = fieldLabels(step).length ? step.parent : step.key;
  if (!Object.hasOwn(layout, key)) return null;
  const sameProtocol = steps.filter(item => item.protocolId === step.protocolId);
  const parent = sameProtocol.find(item => item.key === key);
  const items = sameProtocol.filter(item => item.parent === key && fieldLabels(item).length);
  return parent && items.length ? { parent, items, ...layout[key] } : null;
}

export function primaryGroup(steps, protocolId) {
  const first = steps.find(item => item.protocolId === protocolId && Object.hasOwn(layouts[protocolId] || {}, item.key));
  return dataGroup(steps, first);
}

// Produce suggestions only from saved data in this same checklist. A second
// report can use B's more recent entry, then A for any missing fields.
export function copyGroupValues(steps, group, drafts) {
  if (group?.parent.protocolId !== assistance) return 0;
  const sourceKeys = { b: ['a'], 'b2.2': ['b', 'a'] }[group.parent.key];
  if (!sourceKeys) return 0;
  const sources = sourceKeys.flatMap(key => steps.filter(step =>
    step.protocolId === assistance && step.parent === key && step.status !== 'na'));
  let count = 0;
  for (const item of group.items) {
    if (item.status === 'na') continue;
    const draft = { ...item.values, ...drafts.get(item.key) };
    for (const label of fieldLabels(item)) {
      if (draft[label]?.trim()) continue;
      const from = sources.find(step => fieldLabels(step).includes(label) && step.values[label]?.trim());
      if (!from) continue;
      draft[label] = from.values[label];
      drafts.set(item.key, draft);
      count++;
    }
  }
  return count;
}

// A form is only a view over the individual records. Editing never confirms
// a call, a sibling or a parent, even when all fields have been filled in.
export function commitGroup(group, drafts, time) {
  for (const item of group.items) {
    const draft = drafts.get(item.key);
    drafts.delete(item.key);
    if (!draft || item.status === 'na') continue;
    for (const label of fieldLabels(item)) {
      if (!Object.hasOwn(draft, label) || draft[label] === (item.values[label] || '')) continue;
      item.values[label] = draft[label];
      item.valuesAt = time;
    }
  }
}
