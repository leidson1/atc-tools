import { fileURLToPath } from 'node:url';
import { UpcomingAmendmentError, WAIT_FOR_AMENDMENT } from './amendments.mjs';

// A sincronização completa trabalha em uma área temporária. As ferramentas
// individuais continuam usando a raiz do projeto quando executadas à parte.
export const dataRoot = process.env.ATC_SYNC_ROOT || fileURLToPath(new URL('../../', import.meta.url));

// Uma resposta vazia ou truncada não deve ser confundida com uma espera
// normal pela emenda de outra camada.
export function checkedFeatures(data, layer) {
  const features = data?.features;
  if (data?.type !== 'FeatureCollection' || !Array.isArray(features) || !features.length
    || features.some(f => f?.type !== 'Feature' || !f.properties)) {
    throw new Error(`${layer}: camada vazia ou invalida`);
  }
  const counts = ['totalFeatures', 'numberMatched', 'numberReturned']
    .filter(key => data[key] != null && data[key] !== 'unknown');
  if (!counts.some(key => key !== 'numberReturned') || counts.some(key => String(data[key]) !== String(features.length))) {
    throw new Error(`${layer}: resposta incompleta ou sem total confirmado`);
  }
  return features;
}

export function reportSyncError(error) {
  if (error instanceof UpcomingAmendmentError) {
    console.log(error.message);
    process.exitCode = WAIT_FOR_AMENDMENT;
  } else {
    console.error(error);
    process.exitCode = 1;
  }
}
