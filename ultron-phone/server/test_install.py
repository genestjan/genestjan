"""install.ps1 must download every file Ultron needs, and nothing private or only for testing."""
import re
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SKIP = {"install.ps1", "server/.gitignore", "server/fake_claude.py"}


def listed_files():
    text = (ROOT / "install.ps1").read_text()
    block = re.search(r"\$Files = @\((.*?)\n\s*\)", text, re.S).group(1)
    return text, re.findall(r'"([^"]+)"', block)


class InstallListTest(unittest.TestCase):
    def test_download_list_matches_the_folder(self):
        try:
            out = subprocess.run(["git", "ls-files", "--cached", "--others", "--exclude-standard", "."],
                                 cwd=ROOT, capture_output=True, text=True, check=True).stdout
        except (OSError, subprocess.CalledProcessError):
            self.skipTest("not a git checkout")
        have = {f for f in out.splitlines() if f and (ROOT / f).is_file()}
        want = {f for f in have if f not in SKIP and not re.match(r"server/test_.*\.py$", f)}
        _, files = listed_files()
        self.assertEqual(len(files), len(set(files)), "a file is listed twice")
        self.assertEqual(sorted(set(files) - want), [], "listed, but not in the folder")
        self.assertEqual(sorted(want - set(files)), [], "in the folder, but install.ps1 does not download it")

    def test_one_line_command_uses_the_same_branch(self):
        text, _ = listed_files()
        branch = re.search(r'\$Branch = "([^"]+)"', text).group(1)
        self.assertIn("/genestjan/genestjan/%s/ultron-phone/install.ps1 | iex" % branch, text)

    def test_scripts_are_plain_ascii(self):
        for name in ("install.ps1", "setup.ps1", "Start-Ultron.bat", "Allow-Ultron-Firewall.bat"):
            data = (ROOT / name).read_bytes()
            self.assertTrue(all(b < 128 for b in data), name)
        for name in ("Start-Ultron.bat", "Allow-Ultron-Firewall.bat"):  # batch files need Windows line endings
            data = (ROOT / name).read_bytes()
            self.assertEqual(data.count(b"\n"), data.count(b"\r\n"), name)


if __name__ == "__main__":
    unittest.main()
