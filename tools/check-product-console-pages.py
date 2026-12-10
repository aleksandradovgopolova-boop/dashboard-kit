#!/usr/bin/env python3
"""Run the real Pages preparation step and verify the public console payload."""
import argparse
from html.parser import HTMLParser
from pathlib import Path
import subprocess
import tempfile
from aiops_console import verify_console, verify_source_wiring
import yaml

ROOT = Path(__file__).resolve().parent.parent


class Resources(HTMLParser):
    def __init__(self):
        super().__init__()
        self.paths = []

    def handle_starttag(self, tag, attrs):
        data = dict(attrs)
        if tag == 'script' and data.get('src'):
            self.paths.append(data['src'])
        if tag == 'link' and data.get('rel') == 'stylesheet':
            self.paths.append(data['href'])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--artifact', type=Path, help='Save the verified public HTML for the following browser check')
    args = parser.parse_args()
    if args.artifact is not None:
        assert not args.artifact.exists() and not args.artifact.is_symlink(), 'Refuse to overwrite an artifact'
        assert args.artifact.parent.is_dir(), 'Artifact parent must already exist'
    workflow = (ROOT / '.github/workflows/pages.yml').read_text()
    config = yaml.safe_load(workflow)
    publish = config['jobs']['publish']
    assert publish['permissions'] == {'contents':'read','pages':'write','id-token':'write'}, 'No new permissions'
    step = next(step for step in publish['steps'] if step.get('name') == 'Prepare static files')
    assert step.get('env', {}).get('GH_TOKEN') == '${{ github.token }}', 'The existing read token must reach the producer'
    site = ROOT / '_site'
    assert not site.exists() and not site.is_symlink(), 'Refuse to overwrite an existing site'
    with tempfile.TemporaryDirectory(prefix='dashboard-pages-') as directory:
        target = Path(directory).resolve()
        site.symlink_to(target, target_is_directory=True)
        try:
            subprocess.run(['bash', '-e', '-c', step['run']], cwd=ROOT, check=True)
            parser = Resources()
            parser.feed((target / 'product-console.html').read_text())
            for resource in parser.paths:
                assert (target / resource.split('?', 1)[0]).is_file(), f'Missing public resource: {resource}'
            data = verify_console(target / 'product-console.html', public=True)
            verify_source_wiring(data, ROOT)
            assert data['standalone'] and data['generated_at']
            assert not parser.paths, 'The native public console is self-contained'
            assert 'fonts.google' not in (target / 'product-console.html').read_text()
            assert not (target / 'product-console').exists(), 'Retired snapshots must not ship'
            assert not (target / '.ai').exists() and not (target / '.ai-ops').exists()
            assert not (target / '.ai-ops.yaml').exists() and not (target / '.git').exists()
            # Вход в пульт — в подвале документации; подвал строится из карты сайта.
            assert "'product-console.html'" in (target / 'js/docs-sitemap.js').read_text()
            assert 'js/docs-sitemap.js' in (target / 'index.html').read_text()
            if args.artifact is not None:
                with args.artifact.open('xb') as output:
                    output.write((target / 'product-console.html').read_bytes())
        finally:
            assert site.is_symlink() and site.resolve() == target, 'Site target changed during the check'
            site.unlink()
    print('PASS: actual Pages payload includes the fresh native console and every resource; local config/logs excluded; footer entry present')


if __name__ == '__main__':
    main()
