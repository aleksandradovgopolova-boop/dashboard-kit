#!/usr/bin/env python3
"""The child must remain the installed AI Ops application, with honest sources."""
import hashlib
import json
from pathlib import Path
import tempfile
import unittest
import aiops_console as console


class NativeConsoleChecks(unittest.TestCase):
    def test_current_child_uses_real_project_sources(self):
        data = console.verify_console(console.ROOT / 'product-console.html')
        # Display copy follows the approved README; GitHub identity stays explicit.
        self.assertEqual(data['product_name'], 'Dashboard Kit')
        self.assertEqual({k:data['repo'][k] for k in ('owner','name')},
                         {'owner':'aleksandradovgopolova-boop','name':'dashboard-kit'})
        self.assertTrue(data['standalone'])
        self.assertEqual(data['product_tagline']['tagline'],
                         'Компоненты и инструменты для сборки аналитических дашбордов на HTML, CSS и JavaScript.')
        self.assertIsNone(data['metrics']['observations'], 'No invented parent measurements')
        self.assertTrue(data['passport_sections'], 'Project passport is read by the native producer')
        console.verify_source_wiring(data)
        expected=json.loads((console.ROOT/'kit-release.json').read_text())
        self.assertEqual(data['version'],expected['version'])
        self.assertEqual(data['channel'],expected['channel'])
        self.assertEqual(len(data['product_metric_definitions']),3)
        self.assertTrue(all(m['value'] is None for m in data['product_metric_definitions']))

    def test_forged_checksum_does_not_authorize_a_custom_renderer(self):
        raw = (console.ROOT / 'product-console.html').read_bytes()
        body = raw.rpartition(console.MARKER)[0].replace(b'<style>', b'<script>alert(1)</script><style>', 1)
        with tempfile.TemporaryDirectory() as directory:
            page = Path(directory) / 'product-console.html'
            page.write_bytes(body + console.MARKER + hashlib.sha256(body).hexdigest().encode() + b' -->\n')
            self.assertFalse(console.is_native_console(page))
            with self.assertRaisesRegex(ValueError, 'differs'):
                console.verify_console(page)

    def test_damaged_checksum_is_not_exempted_from_kit_checks(self):
        with tempfile.TemporaryDirectory() as directory:
            page = Path(directory) / 'product-console.html'
            page.write_bytes((console.ROOT / 'product-console.html').read_bytes() + b'changed')
            self.assertFalse(console.is_native_console(page))

    def test_font_compatibility_is_exact_and_future_fixed_template_is_unchanged(self):
        raw = b'prefix\n' + b''.join(console.FONT_TAGS) + b'suffix\n'
        self.assertEqual(console.without_optional_fonts(raw), b'prefix\nsuffix\n')
        self.assertEqual(console.without_optional_fonts(b'fixed template'), b'fixed template')
        with self.assertRaises(ValueError):
            console.without_optional_fonts(console.FONT_TAGS[0])

    def test_public_artifact_is_exact_native_template_except_optional_fonts(self):
        raw = (console.ROOT / 'product-console.html').read_bytes().rpartition(console.MARKER)[0]
        with tempfile.TemporaryDirectory() as directory:
            page = Path(directory) / 'index.html'
            page.write_bytes(console.without_optional_fonts(raw))
            console.verify_console(page, public=True)
            page.write_bytes(page.read_bytes().replace(b'<style>', b'<meta name="custom"><style>', 1))
            with self.assertRaises(ValueError):
                console.verify_console(page, public=True)

    def test_marked_fonts_follow_native_child_producer_contract(self):
        import re
        template=(console.ROOT/'.ai/managed/dashboard/index.html').read_text()
        template=template.replace('<link rel=', '<link data-hosted-font rel=')
        body=(console.ROOT/'product-console.html').read_bytes().rpartition(console.MARKER)[0].decode()
        body=body.replace('<link rel=', '<link data-hosted-font rel=')
        body=re.sub(r'^<link data-hosted-font [^>]*>\r?\n','',body,flags=re.MULTILINE).encode()
        with tempfile.TemporaryDirectory() as directory:
            root=Path(directory)
            source=root/'.ai/managed/dashboard/index.html'
            source.parent.mkdir(parents=True)
            source.write_text(template)
            page=root/'product-console.html'
            page.write_bytes(body+console.MARKER+hashlib.sha256(body).hexdigest().encode()+b' -->\n')
            self.assertTrue(console.is_native_console(page,root))

    def test_ignored_source_mapping_cannot_pass_publication(self):
        with tempfile.TemporaryDirectory() as directory:
            root=Path(directory)
            profile=root/'.ai/project/product-console/sources.json'
            profile.parent.mkdir(parents=True)
            profile.write_text(json.dumps({'github':{'public_api':True,'checks':['check.yml'],'deployment':{'workflow':'pages.yml','job':'publish'}}}))
            with self.assertRaisesRegex(ValueError,'не подключил'):
                console.verify_source_wiring({'standalone':True},root)

    def test_source_error_cannot_be_published_as_a_ready_console(self):
        with tempfile.TemporaryDirectory() as directory:
            root=Path(directory)
            profile=root/'.ai/project/product-console/sources.json'
            profile.parent.mkdir(parents=True)
            gh={'public_api':True,'checks':['check.yml'],'deployment':{'workflow':'pages.yml','job':'publish'}}
            profile.write_text(json.dumps({'github':gh}))
            data={'github_sources':gh,'metrics':{'delivery_evidence':{'tech':{'state':'unknown'},'deploy':{'state':'green'}}}}
            with self.assertRaisesRegex(ValueError,'недоступны'):
                console.verify_source_wiring(data,root)


if __name__ == '__main__':
    unittest.main(verbosity=2)
