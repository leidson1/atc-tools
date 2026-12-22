import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
const singleFile = process.env.SINGLE_FILE === '1';

// Dados oficiais sincronizados do DECEA e embutidos no build, com as camadas
// correspondentes no metadata.json.
const DATA_FILES = [
  'src/data/aerodromes.json',
  'src/data/waypoints.json',
  'src/tma-boundaries.json',
  'src/ctr-boundaries.json',
  'src/fir-boundaries.json',
  'src/data/airways.json',
];
const DATA_LAYERS = ['ICA:airport_heliport', 'ICA:waypoint_aisweb', 'ICA:TMA', 'ICA:CTR', 'ICA:fir', 'ICA:vw_aerovia_baixa_v2', 'ICA:vw_aerovia_alta_v2'];

// Identifica os dados embutidos neste build, para o aviso de atualizacao da
// copia offline. Nao pode ser o generated_at do metadata: ele muda a cada
// checagem diaria, inclusive quando so o ETag do PDF do ROTAER mudou, e o
// aviso disparava todo dia sem nenhum dado novo. O hash muda so quando o
// conteudo muda; a emenda AIRAC e a data que faz sentido mostrar.
function readDataInfo() {
  let hash = null;
  try {
    const h = createHash('sha1');
    // O Git pode trocar LF por CRLF no Windows. Isso não é uma mudança de dados.
    for (const f of DATA_FILES) {
      h.update(readFileSync(new URL(`./${f}`, import.meta.url), 'utf8').replaceAll('\r\n', '\n'));
    }
    hash = h.digest('hex').slice(0, 12);
  } catch {
    hash = null;
  }

  let amendment = null;
  let syncedAt = null;
  let adAmendments = [];
  try {
    const meta = JSON.parse(
      readFileSync(new URL('./src/data/metadata.json', import.meta.url), 'utf8')
    );
    syncedAt = meta.generated_at || null;
    const adLayer = meta.layers?.['ICA:airport_heliport'];
    adAmendments = [...new Set(adLayer?.amendment?.match(/\d{4}-\d{2}-\d{2}/g) || [])].sort();
    // Campo no formato "2026-09-03Z (6077)", ou varias emendas separadas por
    // virgula quando a camada esta mista. Fica a mais recente.
    const datas = DATA_LAYERS.flatMap(
      (l) => meta.layers?.[l]?.amendment?.match(/\d{4}-\d{2}-\d{2}/g) || []
    );
    // A base de aerovias declara sua propria emenda, inclusive quando e
    // atualizada separadamente e o metadata geral ainda nao foi regravado.
    const airwayData = JSON.parse(readFileSync(new URL('./src/data/airways.json', import.meta.url), 'utf8'));
    if (/^\d{4}-\d{2}-\d{2}$/.test(airwayData.amendment)) datas.push(airwayData.amendment);
    amendment = datas.sort().at(-1) || null;
  } catch {
    amendment = null;
  }

  return { hash, amendment, syncedAt, adAmendments };
}

const dataInfo = readDataInfo();

// O arquivo único guarda as fichas, fontes e prévias fora do JavaScript executável.
function offlineDocuments() {
  return {
    name: 'atc-offline-documents',
    transformIndexHtml: {
      order: 'post',
      handler() {
        const fichas = JSON.parse(readFileSync(new URL('./src/data/protocols/fichas.json', import.meta.url), 'utf8'));
        const previas = JSON.parse(readFileSync(new URL('./src/data/protocols/previas.json', import.meta.url), 'utf8'));
        const assets = {
          'data-ops-pdf': new Set(Object.values(fichas).flatMap(item => [item.file, 'pdfs/' + item.source])),
          'data-ops-page': Object.values(previas).flatMap(pages => pages.map(page => page.file)),
        };
        return Object.entries(assets).flatMap(([attribute, files]) => [...files].map(file => ({
          tag: 'script', injectTo: 'body',
          attrs: { type: 'application/octet-stream', [attribute]: file },
          children: readFileSync(new URL('./public/' + file, import.meta.url)).toString('base64'),
        })));
      },
    },
  };
}

function versionJsonPlugin() {
  return {
    name: 'atc-version-json',
    closeBundle() {
      if (singleFile) return;
      const outDir = resolve(process.cwd(), 'dist');
      try {
        mkdirSync(outDir, { recursive: true });
        writeFileSync(
          resolve(outDir, 'version.json'),
          JSON.stringify(
            {
              version: pkg.version,
              released: new Date().toISOString(),
              data_hash: dataInfo.hash,
              data_amendment: dataInfo.amendment,
              data_synced_at: dataInfo.syncedAt,
              ad_amendments: dataInfo.adAmendments,
              // Lido por copias offline da 0.11.7, que comparam esta data com
              // a embutida e avisam se a remota for mais nova. Antes era o
              // horario da checagem diaria; agora e a emenda, que so avanca
              // quando o DECEA publica dado novo. Meio-dia UTC porque aquelas
              // copias formatam com toLocaleDateString: meia-noite UTC seria
              // exibida como o dia anterior no fuso de Brasilia.
              data_generated_at: dataInfo.amendment ? `${dataInfo.amendment}T12:00:00.000Z` : null,
            },
            null,
            2
          )
        );
      } catch (e) {
        console.warn('Failed to write version.json:', e);
      }
    },
  };
}

export default defineConfig({
  base: singleFile ? './' : '/atc-tools/',
  plugins: singleFile ? [viteSingleFile(), offlineDocuments()] : [versionJsonPlugin()],
  clearScreen: false,
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __SINGLE_FILE__: JSON.stringify(singleFile),
    __DATA_HASH__: JSON.stringify(dataInfo.hash),
    __DATA_AMENDMENT__: JSON.stringify(dataInfo.amendment),
    __DATA_SYNCED_AT__: JSON.stringify(dataInfo.syncedAt),
    __AD_AMENDMENTS__: JSON.stringify(dataInfo.adAmendments),
  },
  server: {
    port: 1420,
    strictPort: false,
  },
  build: {
    target: ['es2021', 'chrome100', 'safari15'],
    minify: 'esbuild',
    assetsInlineLimit: singleFile ? 100_000_000 : 4096,
    cssCodeSplit: !singleFile,
    rollupOptions: singleFile
      ? {
          output: {
            inlineDynamicImports: true,
          },
        }
      : undefined,
  },
});
