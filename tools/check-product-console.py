#!/usr/bin/env python3
"""The child must remain the installed AI Ops application, with honest sources."""
import hashlib
from pathlib import Path
import tempfile
import unittest
import aiops_console as console


class NativeConsoleChecks(unittest.TestCase):
    def test_current_child_uses_real_project_sources(self):
        data = console.verify_console(console.ROOT / 'product-console.html')
        self.assertEqual(data['product_name'], 'dashboard-kit')
        self.assertTrue(data['standalone'])
        self.assertTrue(data['product_tagline']['tagline'].startswith('Библиотека для быстрой сборки'))
        self.assertIsNone(data['metrics']['observations'], 'No invented parent measurements')
        self.assertTrue(data['passport_sections'], 'Project passport is read by the native producer')
        self.assertIsNone(data['version'], 'No VERSION source: do not substitute the AI Ops version')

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


if __name__ == '__main__':
    unittest.main(verbosity=2)
