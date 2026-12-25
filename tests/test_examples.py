"""Vérifications des exemples C et des fichiers de l’atelier."""
import json
import re
import shutil
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from server import compile_source, TOOLS

APP = (ROOT / "app.js").read_text(encoding="utf-8").split("const allPins=")[0]
EXAMPLES = dict(re.findall(r"(\w+):`(.*?)`", APP, re.S))


class AssetsTest(unittest.TestCase):
    def test_local_assets(self):
        page = (ROOT / "index.html").read_text(encoding="utf-8")
        for name in re.findall(r'(?:src|href)="([^"]+)"', page):
            self.assertTrue((ROOT / name).is_file(), name)
        ids = re.findall(r'\bid="([^"]+)"', page)
        self.assertEqual(len(ids), len(set(ids)))

    def test_examples_present(self):
        self.assertEqual(set(EXAMPLES), {"bits", "input", "alu", "memory", "pwm"})


@unittest.skipUnless(all(shutil.which(tool) for tool in TOOLS), "Outils AVR absents")
class CompilerTest(unittest.TestCase):
    def test_examples_compile(self):
        for name, source in EXAMPLES.items():
            with self.subTest(example=name):
                image = compile_source(source)
                self.assertGreater(image["size"], 0)
                self.assertLessEqual(image["size"], 32768)
                self.assertTrue(image["instructions"])
                self.assertTrue(image["hex"].startswith(":"))
                json.dumps(image)

    def test_invalid_program(self):
        with self.assertRaises(ValueError):
            compile_source("int main( {")


if __name__ == "__main__":
    unittest.main()
