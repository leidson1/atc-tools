import documents from './data/protocols/fichas.json';

function documentUrl(file) {
  if (!__SINGLE_FILE__) return new URL(file, document.baseURI).href;
  const source = document.querySelector(`script[data-ops-pdf="${file}"]`);
  if (!source) throw new Error('Documento ausente');
  const binary = atob(source.textContent);
  const bytes = Uint8Array.from(binary, ch => ch.charCodeAt(0));
  return URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
}

// Reading the original never starts, replaces or completes a session.
export function openOpsDocument(protocol, original = false) {
  const item = documents[protocol.id];
  const dialog = document.createElement('dialog');
  dialog.className = 'ops-document ops-color-' + protocol.color;
  dialog.setAttribute('aria-labelledby', 'ops-doc-title');
  dialog.innerHTML = `<header>
    <div><h2 id="ops-doc-title"></h2><p></p></div>
    <button type="button" data-close aria-label="Fechar documento" autofocus>Fechar</button>
  </header>
  <div class="ops-doc-tools">
    <button type="button" data-switch></button>
    <a target="_blank" rel="noopener" data-open>Abrir em outra aba</a>
    <a download>Baixar PDF</a>
  </div>
  <iframe title="Documento de referência"></iframe>
  <p class="ops-doc-error" role="alert" hidden>Este PDF não está disponível nesta cópia. Feche o documento para voltar à ficha.</p>`;
  const frame = dialog.querySelector('iframe');
  const toggle = dialog.querySelector('[data-switch]');
  const download = dialog.querySelector('[download]');
  const urls = new Map();
  function display() {
    try {
      const file = original ? 'pdfs/' + item.source : item.file;
      const page = original ? item.pages[0] : 1;
      if (!urls.has(file)) urls.set(file, documentUrl(file));
      const href = urls.get(file);
      dialog.querySelector('h2').textContent = original ? 'Documento original' : protocol.title;
      const pages = item.pages.join(' e ');
      dialog.querySelector('header p').textContent =
        [item.source, (item.pages.length > 1 ? 'Folhas ' : 'Folha ') + pages, original ? '' : 'Recorte da ficha'].filter(Boolean).join(' · ');
      toggle.textContent = original ? 'Ver só a ficha' : 'Ver original';
      download.download = file.split('/').at(-1);
      download.href = href;
      dialog.querySelector('[data-open]').href = `${href}#page=${page}`;
      frame.src = `${href}#page=${page}&view=FitH&navpanes=0`;
    } catch {
      frame.hidden = true;
      dialog.querySelector('.ops-doc-tools').hidden = true;
      dialog.querySelector('.ops-doc-error').hidden = false;
    }
  }
  toggle.addEventListener('click', () => { original = !original; display(); });
  dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    dialog.remove();
    if (__SINGLE_FILE__) for (const url of urls.values()) URL.revokeObjectURL(url);
  }, { once: true });
  document.body.appendChild(dialog);
  display();
  dialog.showModal();
}
