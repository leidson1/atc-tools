"""Extrai as fichas dos PDFs locais. Requer Python e PyMuPDF (`pip install pymupdf`).

Use `python scripts/extract-fichas.py` para gerar as fichas, as prévias e os manifestos.
Use `python scripts/extract-fichas.py --previews-only` para preservar os PDFs extraídos.
Use `python scripts/extract-fichas.py --check` para conferir os arquivos gravados.
"""

import argparse
import json
from contextlib import ExitStack
from hashlib import sha256
from pathlib import Path

import fitz


ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / 'public'
PROTOCOLS = ROOT / 'src' / 'data' / 'protocols'
MANIFEST = PROTOCOLS / 'fichas.json'
PREVIEW_MANIFEST = PROTOCOLS / 'previas.json'
PREVIEW_DIR = PUBLIC / 'pdfs' / 'previas'
PREVIEW_WIDTH = 1600

AVSEC = 'fichas-avsec-circea-100-56.pdf'
EMERGENCIAS = 'modelo-app-emergencias.pdf'
ACIDENTES = 'modelo-app-acidentes-incidentes.pdf'
SOURCE_HASHES = {
    AVSEC: '2d356377bc0a2a4e0eb57d1603d8a7b3c332184637388850d3895474cd3cf529',
    EMERGENCIAS: 'a22fd39a8b0cfa1752029fcb2c48c1ade8959e3fef6cee364a536d0229f4016c',
    ACIDENTES: '7241a671006ec33ac4d653505599f8aa462e4249d81cfac87d612786f3834d4c',
}

# Cada trecho é (folha física a partir de 1, retângulo em pontos PDF ou None).
# As folhas do APP trazem duas páginas impressas lado a lado. As quebras dos
# recortes seguem as seções originais, inclusive as continuações na folha seguinte.
EXTRACTS = {
    'avsec-anexo-2': (AVSEC, [(1, None)]),  # Anexo 2, p. 59
    'avsec-anexo-3': (AVSEC, [(2, None)]),  # Anexo 3, p. 60
    'avsec-anexo-5': (AVSEC, [(3, None)]),  # Anexo 5, p. 62
    'avsec-anexo-6': (AVSEC, [(4, None)]),  # Anexo 6, p. 63
    'avsec-anexo-7': (AVSEC, [(5, None)]),  # Anexo 7, p. 64
    'avsec-anexo-8': (AVSEC, [(6, None)]),  # Anexo 8, p. 65
    'app-emerg-assistencia': (EMERGENCIAS, [
        (1, (18, 22, 405, 566)), (1, (437, 22, 824, 170)),  # 7.1.1, pp. 27–28
    ]),
    'app-eal': (EMERGENCIAS, [(1, (437, 172, 824, 454))]),  # 7.1.2, p. 28
    'app-emerg-bomba': (EMERGENCIAS, [
        (2, (18, 446, 405, 565)), (2, (437, 22, 824, 258)),  # 7.1.4, pp. 29–30
    ]),
    'app-emerg-descida': (EMERGENCIAS, [(2, (437, 258, 824, 383))]),  # 7.1.5, p. 30
    'app-emerg-combustivel': (EMERGENCIAS, [(2, (437, 383, 824, 450))]),  # 7.1.6, p. 30
    'app-emerg-medica': (EMERGENCIAS, [
        (2, (437, 450, 824, 565)), (3, (18, 22, 405, 94)),  # 7.1.7, pp. 30–31
    ]),
    'app-acidente': (ACIDENTES, [
        (1, (18, 230, 405, 565)), (1, (437, 22, 824, 565)),  # 7.3.1, pp. 33–34
        (2, (18, 22, 405, 65)),  # Nota da seção 7.3.1, p. 35
    ]),
}


def remove_outside(page, bounds):
    clip = fitz.Rect(bounds)
    width, height = page.rect.width, page.rect.height
    outside = [
        (0, 0, clip.x0, height),
        (clip.x1, 0, width, height),
        (clip.x0, 0, clip.x1, clip.y0),
        (clip.x0, clip.y1, clip.x1, height),
    ]
    for rect in outside:
        page.add_redact_annot(rect, fill=False, cross_out=False)
    page.apply_redactions(graphics=fitz.PDF_REDACT_LINE_ART_REMOVE_IF_TOUCHED)
    page.set_cropbox(clip)


def extract(source, segments):
    with fitz.open() as result:
        for number, bounds in segments:
            result.insert_pdf(source, from_page=number - 1, to_page=number - 1)
            if bounds:
                remove_outside(result[-1], bounds)
        return result.tobytes(garbage=4, deflate=True, no_new_id=True)


def verified_previews(data, source, segments, protocol_id):
    previews = []
    with fitz.open(stream=data, filetype='pdf') as result:
        if not result.is_pdf or result.is_repaired or len(result) != len(segments):
            raise ValueError(f'{protocol_id}: PDF inválido ou quantidade de páginas incorreta')
        for output_page, (number, bounds) in zip(result, segments):
            original = source[number - 1]
            original_box = original.cropbox
            if bounds:
                original.set_cropbox(fitz.Rect(bounds))
            try:
                scale = PREVIEW_WIDTH / output_page.rect.width
                matrix = fitz.Matrix(scale, scale)
                expected = original.get_pixmap(matrix=matrix)
                actual = output_page.get_pixmap(matrix=matrix)
                if original.rect != output_page.rect or expected.samples != actual.samples:
                    raise ValueError(f'{protocol_id}: imagem difere na folha de origem {number}')
                previews.append((actual.width, actual.height, actual.tobytes('png')))
            finally:
                if bounds:
                    original.set_cropbox(original_box)
    return previews


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument('--check', action='store_true', help='Confere os arquivos sem gravar.')
    modes.add_argument('--previews-only', action='store_true', help='Gera as prévias dos PDFs existentes.')
    args = parser.parse_args()
    use_existing_pdfs = args.check or args.previews_only

    catalog = json.loads((PROTOCOLS / 'catalog.json').read_text(encoding='utf-8'))
    ids = [protocol_id for group in catalog['groups'] for protocol_id in group['protocols']]
    unknown = EXTRACTS.keys() - set(ids)
    if unknown:
        raise ValueError(f'Fichas fora do catálogo: {", ".join(sorted(unknown))}')

    files = {}
    manifest = {}
    previews = {}
    preview_manifest = {}
    with ExitStack() as stack:
        sources = {}
        for name, expected_hash in SOURCE_HASHES.items():
            data = (PUBLIC / 'pdfs' / name).read_bytes()
            if sha256(data).hexdigest() != expected_hash:
                raise ValueError(f'{name}: revise os recortes para a nova versão do PDF')
            sources[name] = stack.enter_context(fitz.open(stream=data, filetype='pdf'))

        for protocol_id in ids:
            if protocol_id not in EXTRACTS:
                print(f'Sem recorte de fonte: {protocol_id}')
                continue
            source_name, segments = EXTRACTS[protocol_id]
            source = sources[source_name]
            relative = f'pdfs/fichas/{protocol_id}.pdf'
            path = PUBLIC / relative
            data = path.read_bytes() if use_existing_pdfs else extract(source, segments)
            images = verified_previews(data, source, segments, protocol_id)
            files[path] = data
            pages = list(dict.fromkeys(number for number, _ in segments))
            manifest[protocol_id] = {'file': relative, 'source': source_name, 'pages': pages}
            preview_manifest[protocol_id] = []
            for index, (width, height, image) in enumerate(images, start=1):
                path = PREVIEW_DIR / f'{protocol_id}-p{index}.png'
                previews[path] = image
                preview_manifest[protocol_id].append({
                    'file': path.relative_to(PUBLIC).as_posix(),
                    'width': width,
                    'height': height,
                })

    if use_existing_pdfs:
        if json.loads(MANIFEST.read_text(encoding='utf-8')) != manifest:
            raise ValueError('O manifesto fichas.json difere dos recortes verificados')
    else:
        for path, data in files.items():
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
        manifest_text = json.dumps(manifest, ensure_ascii=False, indent=2) + '\n'
        MANIFEST.write_text(manifest_text, encoding='utf-8', newline='\n')

    if args.check:
        if json.loads(PREVIEW_MANIFEST.read_text(encoding='utf-8')) != preview_manifest:
            raise ValueError('O manifesto previas.json difere das páginas renderizadas')
        if set(PREVIEW_DIR.glob('*.png')) != previews.keys():
            raise ValueError('A pasta de prévias contém PNGs faltantes ou excedentes')
        for path, data in previews.items():
            if path.read_bytes() != data:
                raise ValueError(f'{path.name}: PNG difere da página renderizada')
    else:
        PREVIEW_DIR.mkdir(parents=True, exist_ok=True)
        for path, data in previews.items():
            path.write_bytes(data)
        manifest_text = json.dumps(preview_manifest, ensure_ascii=False, indent=2) + '\n'
        PREVIEW_MANIFEST.write_text(manifest_text, encoding='utf-8', newline='\n')

    total_bytes = sum(len(data) for data in files.values())
    preview_bytes = sum(len(data) for data in previews.values())
    print(f'{len(files)} PDFs conferidos, {total_bytes:,} bytes.')
    print(f'{len(previews)} páginas PNG conferidas, {preview_bytes:,} bytes.')


if __name__ == '__main__':
    main()
