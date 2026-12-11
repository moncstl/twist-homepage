import json
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
import package_pages as builder


class PackagingTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.src = Path(folder.name) / "source"
        self.src.mkdir()
        self.out = self.src.with_name("public")
        for name in builder.REQUIRED:
            self.write(name, "{}")
        self.write(builder.SANITIZED, '{"ai_model":{"profit_factor":2,"label":"keep"},"other":{"x":1}}')

    def write(self, name, text):
        path = self.src / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")
        return path

    def test_only_approved_assets_and_data(self):
        for name in ("AGENTS.md", "CLAUDE.md", "_agents/a.md", "docs/a.md", "tests/sample.json", "data/notes.json", "assets/thumbs/readme.md"):
            self.write(name, "do not publish")
        chart = self.write("data/charts/etf-069500.json", '{"daily":[2,5]}')
        self.write("data/stories/2026-12-01.json", '{"items":[]}')
        self.write("assets/thumbs/an-image.jpg", "synthetic image")
        names = builder.package(self.src, self.out)
        self.assertNotIn("data/notes.json", names)
        self.assertNotIn("AGENTS.md", names)
        self.assertNotIn("assets/thumbs/readme.md", names)
        self.assertTrue((self.out / "implementation.html").exists())
        self.assertTrue((self.out / "data/stories/2026-12-01.json").exists())
        self.assertEqual(chart.read_bytes(), (self.out / chart.relative_to(self.src)).read_bytes())
        self.assertEqual(json.loads((self.out / builder.SANITIZED).read_bytes()),
                         {"ai_model":{"label":"keep"},"other":{"x":1}})
        self.assertEqual(json.loads((self.src / builder.SANITIZED).read_bytes())["ai_model"]["profit_factor"], 2)

    def test_required_file_missing_fails_without_output(self):
        (self.src / "index.html").unlink()
        with self.assertRaisesRegex(ValueError, "missing"):
            builder.package(self.src, self.out)
        self.assertFalse(self.out.exists())

    def test_symlink_candidate_fails_without_output(self):
        path = self.src / "data/charts/stock-A.json"
        path.symlink_to(self.src / "index.html")
        with self.assertRaisesRegex(ValueError, "Symlink"):
            builder.package(self.src, self.out)
        self.assertFalse(self.out.exists())

    def test_unexpected_json_shape_blocks_artifact(self):
        self.write(builder.SANITIZED, '{"ai_model":null}')
        with self.assertRaisesRegex(ValueError, "model format"):
            builder.package(self.src, self.out)
        self.assertFalse(self.out.exists())

    def test_does_not_overwrite_existing_outputs(self):
        self.out.mkdir()
        with self.assertRaisesRegex(ValueError, "new path"):
            builder.package(self.src, self.out)


if __name__ == "__main__":
    unittest.main(verbosity=2)
