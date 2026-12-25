import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class ArchitectureAssetsTest(unittest.TestCase):
    def test_page_assets(self):
        page = (ROOT / "architectures.html").read_text(encoding="utf-8")
        for asset in re.findall(r'(?:src|href)="([^"]+)"', page):
            self.assertTrue((ROOT / asset).is_file(), asset)

    def test_controls_have_unique_ids(self):
        page = (ROOT / "architectures.html").read_text(encoding="utf-8")
        ids = re.findall(r'\bid="([^"]+)"', page)
        self.assertEqual(len(ids), len(set(ids)))
        script = (ROOT / "architectures.js").read_text(encoding="utf-8")
        for name in re.findall(r"\$a\('([^']+)'\)", script):
            self.assertIn(name, ids + re.findall(r'\bid="([^"]+)"', script))


if __name__ == "__main__":
    unittest.main()
