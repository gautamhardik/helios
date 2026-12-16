"""Re-run the four after-the-fact scripts and require every output table to come back byte for byte.

Run from the project root:  python robustness/test_robustness.py
"""
import hashlib
import subprocess
import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE / "out"


def digests():
    return {p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(OUT.glob("*.csv"))}


class Rerun(unittest.TestCase):
    def test_outputs_are_reproduced(self):
        before = digests()
        self.assertGreaterEqual(len(before), 14)
        for script in ["robustness.py", "shocks.py", "blind.py", "models.py"]:
            done = subprocess.run([sys.executable, "-X", "utf8", str(HERE / script)], cwd=HERE.parent,
                                  capture_output=True, text=True)
            self.assertEqual(done.returncode, 0, script + "\n" + done.stderr[-2000:])
        after = digests()
        changed = sorted(k for k in before if before[k] != after.get(k))
        self.assertEqual(changed, [])
        self.assertEqual(set(before), set(after))


if __name__ == "__main__":
    unittest.main()
