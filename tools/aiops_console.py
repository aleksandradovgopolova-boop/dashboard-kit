"""Project adapter for the installed AI Ops console; no project-owned renderer."""
from __future__ import annotations

import argparse
import hashlib
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parent.parent
BLOCK = re.compile(r'(/\* SNAPSHOT:BEGIN[^\n]*\*/\n).*?(\n\s*/\* SNAPSHOT:END \*/)', re.S)
DATA = re.compile(r'const SNAPSHOT = (.*?);\s*/\* SNAPSHOT:END', re.S)
MARKER = b'<!-- ai-ops product-console sha256='
FONT_TAGS = (
    b'<link rel="preconnect" href="https://fonts.googleapis.com">\n',
    b'<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n',
    b'<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,700&family=IBM+Plex+Mono:wght@500;600&family=IBM+Plex+Sans:wght@400;450;500;600&display=swap">\n',
)


def without_optional_fonts(raw: bytes) -> bytes:
    """4.18.1 export compatibility until the parent's Fonts fix ships.

    Only the three known optional links may change. System-font fallbacks are
    already in the common template. A later fixed template is a no-op.
    """
    counts = [raw.count(tag) for tag in FONT_TAGS]
    if not any(counts):
        return raw
    if counts != [1, 1, 1]:
        raise ValueError('Unexpected optional-font links; review the installed template')
    for tag in FONT_TAGS:
        raw = raw.replace(tag, b'', 1)
    return raw


def snapshot_data(raw: bytes) -> dict:
    match = DATA.search(raw.decode('utf-8'))
    if not match:
        raise ValueError('Native console snapshot is missing')
    data = json.loads(match[1])
    if not isinstance(data, dict) or data.get('standalone') is not True:
        raise ValueError('Expected the native child console, not parent demo data')
    return data


def verify_console(path: Path, root: Path = ROOT, *, public=False) -> dict:
    raw = path.read_bytes()
    if not public:
        body, separator, footer = raw.rpartition(MARKER)
        if not separator or footer != hashlib.sha256(body).hexdigest().encode() + b' -->\n':
            raise ValueError('Native console ownership checksum does not match')
    else:
        body = raw
    data = snapshot_data(body)
    template = (root / '.ai/managed/dashboard/index.html').read_text(encoding='utf-8')
    # Newer native producers remove only explicitly marked hosted-font links.
    template = re.sub(r'^<link data-hosted-font [^>]*>\r?\n', '', template, flags=re.MULTILINE)
    payload = '  const SNAPSHOT = ' + json.dumps(data, ensure_ascii=False, indent=2).replace('<', r'\u003c') + ';'
    expected, count = BLOCK.subn(lambda m: m[1] + payload + m[2], template)
    if count != 1:
        raise ValueError('Installed native template has an invalid snapshot slot')
    expected = expected.encode('utf-8')
    if public:
        expected = without_optional_fonts(expected)
    if body != expected:
        raise ValueError('Console markup/CSS/JavaScript differs from the installed AI Ops template')
    return data


def is_native_console(path: Path, root: Path = ROOT) -> bool:
    if path.name != 'product-console.html':
        return False
    try:
        verify_console(path, root)
        return True
    except (OSError, ValueError, UnicodeError):
        return False


def producer(*args, root=ROOT):
    command = [sys.executable, '-I', str(root / '.ai/managed/dashboard/build_data.py'), '--repo', str(root), *map(str, args)]
    subprocess.run(command, cwd=root, check=True)


def verify_source_wiring(data: dict, root=ROOT):
    """A configured source must be consumed, not silently ignored by an older Kit."""
    path = root / '.ai/project/product-console/sources.json'
    if not path.exists():
        return
    if not path.resolve().is_relative_to(root.resolve()):
        raise ValueError('Декларация источников выходит за пределы проекта')
    profile = json.loads(path.read_text(encoding='utf-8'))
    if profile.get('github') and data.get('github_sources') != profile['github']:
        raise ValueError('AI Ops не подключил sources.json: нужен релиз с исправлением #1613; публикация пустого пульта остановлена')
    if profile.get('github') and any(data.get('metrics', {}).get('delivery_evidence', {}).get(key, {}).get('state') not in {'green','yellow','red'} for key in ('tech', 'deploy')):
        evidence = data.get('metrics', {}).get('delivery_evidence', {})
        details = '; '.join(f"{key}: {evidence.get(key, {}).get('detail', 'подтверждение отсутствует')}"
                            for key in ('tech', 'deploy') if evidence.get(key, {}).get('state') not in {'green','yellow','red'})
        raise ValueError('Объявленные GitHub-источники недоступны; публикация пустого пульта остановлена: ' + details)
    if profile.get('version'):
        source = profile['version']
        file = (root / source['path']).resolve()
        if not file.is_relative_to(root.resolve()):
            raise ValueError('Источник версии выходит за пределы проекта')
        value = json.loads(file.read_text(encoding='utf-8'))[source['key']]
        if data.get('version') != value:
            raise ValueError('Версия пульта не совпадает с объявленным источником')
    if profile.get('metrics') and not data.get('product_metric_definitions'):
        raise ValueError('Определения метрик не подключены к пульту')
    if profile.get('catalog') and not any(item.get('key') == 'capability' and item.get('path') == profile['catalog']['path'] for item in data.get('spine', [])):
        raise ValueError('Фактический каталог кита не подключён к пульту')


def export_console(destination: Path, root=ROOT):
    verify_console(root / 'product-console.html', root)
    producer('--pages-output', destination, root=root)
    page = destination / 'index.html'
    page.write_bytes(without_optional_fonts(page.read_bytes()))
    data = verify_console(page, root, public=True)
    verify_source_wiring(data, root)
    return data


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest='command', required=True)
    save = sub.add_parser('snapshot', help='Regenerate the native child console using installed AI Ops')
    save.add_argument('--migrate', metavar='SHA256')
    sub.add_parser('json', help='Read the dated native snapshot')
    sub.add_parser('verify', help='Verify the ownership checksum and exact common template')
    export = sub.add_parser('export', help='Build the public artifact with the installed producer')
    export.add_argument('destination', type=Path)
    check = sub.add_parser('check', help='Run an existing project verification suite')
    suites = {'quick':['python3','tools/check.py','--fast'], 'browser':['python3','tools/check.py'],
              'full':['python3','tools/test.py'], 'runtime':['python3','tools/kit-release.py','--check'],
              'aiops':['./ai-ops','doctor']}
    check.add_argument('suite', choices=suites)
    serve = sub.add_parser('serve', help='Read-only loopback preview; no local API')
    serve.add_argument('--port', type=int, default=8772)
    args = parser.parse_args()
    try:
        if args.command == 'snapshot':
            producer('--child', *(['--migrate', args.migrate] if args.migrate else []))
            verify_console(ROOT / 'product-console.html')
        elif args.command in {'json', 'verify'}:
            data = verify_console(ROOT / 'product-console.html')
            print(json.dumps(data if args.command == 'json' else {'native':True, 'generated_at':data['generated_at']}, ensure_ascii=False))
        elif args.command == 'export':
            export_console(args.destination.resolve())
        elif args.command == 'check':
            return subprocess.run(suites[args.suite], cwd=ROOT).returncode
        else:
            verify_console(ROOT / 'product-console.html')
            class Handler(SimpleHTTPRequestHandler):
                def __init__(self, *a, **kw):
                    super().__init__(*a, directory=str(ROOT), **kw)
                def do_GET(self):
                    from urllib.parse import unquote
                    path = unquote(self.path.split('?', 1)[0])
                    if any(part.startswith('.') for part in path.split('/') if part):
                        self.send_error(403); return
                    if path == '/':
                        self.path = '/product-console.html'
                    super().do_GET()
            print(f'http://127.0.0.1:{args.port}/product-console.html', flush=True)
            ThreadingHTTPServer(('127.0.0.1', args.port), Handler).serve_forever()
    except (OSError, ValueError, subprocess.CalledProcessError) as exc:
        print(str(exc), file=sys.stderr)
        return 1
    return 0
