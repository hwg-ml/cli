import tempfile
import unittest
import zipfile
from pathlib import Path

from hwg_ml_cli.submit import create_zip_from_directory


class CreateZipFromDirectoryTests(unittest.TestCase):
    def test_applies_gitignore_by_default_and_can_be_disabled(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            project = Path(temp_dir) / "project"
            (project / ".venv" / "lib").mkdir(parents=True)
            (project / ".venv" / "lib" / "package.py").write_text("not submitted")
            (project / "keep.py").write_text("submitted")
            (project / "debug.log").write_text("not submitted")
            (project / ".gitignore").write_text(".venv/\n*.log\n")

            default_archive = create_zip_from_directory(project)
            try:
                with zipfile.ZipFile(default_archive) as zip_file:
                    default_names = set(zip_file.namelist())
            finally:
                default_archive.unlink()

            full_archive = create_zip_from_directory(project, use_gitignore=False)
            try:
                with zipfile.ZipFile(full_archive) as zip_file:
                    full_names = set(zip_file.namelist())
            finally:
                full_archive.unlink()

        self.assertIn("project/keep.py", default_names)
        self.assertNotIn("project/debug.log", default_names)
        self.assertNotIn("project/.venv/lib/package.py", default_names)
        self.assertIn("project/debug.log", full_names)
        self.assertIn("project/.venv/lib/package.py", full_names)


if __name__ == "__main__":
    unittest.main()
