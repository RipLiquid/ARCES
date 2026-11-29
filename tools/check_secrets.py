"""Run fully redacted Gitleaks against Git history and authored working files.

Build caches, raw downloads and .git internals are excluded from the working-file
copy by Git's tracked/untracked file inventory. History is scanned separately.
"""
import argparse
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]


def run(scanner):
    subprocess.run([str(scanner), "git", "--redact=100", "--no-banner", "--log-opts=--all", str(ROOT)], cwd=ROOT, check=True)
    names = subprocess.check_output(["git", "ls-files", "-z", "--cached", "--others", "--exclude-standard"], cwd=ROOT).split(b"\0")
    with tempfile.TemporaryDirectory(prefix="arces-secrets-") as directory:
        staging = Path(directory).resolve()
        count = 0
        for raw in names:
            if not raw:
                continue
            name = Path(os.fsdecode(raw))
            source = ROOT / name
            source.resolve().relative_to(ROOT.resolve())
            if source.is_symlink():
                raise ValueError("Do not scan/publish symlinked authored files")
            if source.is_file():
                target = staging / name
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(source, target)
                count += 1
        subprocess.run([str(scanner), "dir", "--redact=100", "--no-banner", "--max-target-megabytes=15", str(staging)], check=True)
        print(f"Gitleaks checked Git history and {count} authored working files; values fully redacted.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--gitleaks", type=Path, required=True)
    args = parser.parse_args()
    run(args.gitleaks.resolve())
