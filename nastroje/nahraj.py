"""Nahraje web na GitHub: kód do větve main, hotový web s aktuálními daty do větve gh-pages (GitHub Pages).

Větev gh-pages má vždy jen jeden commit s poslední verzí: data se mění denně a jejich historie by repozitář
zbytečně nafukovala. Nahrává se jen vyjmenovaný seznam souborů, nic osobního ani paměť sběrače.
Spuštění: python -X utf8 nastroje/nahraj.py [--jen-data]
"""
import argparse, shutil, subprocess, sys, tempfile
from pathlib import Path

KOREN = Path(__file__).resolve().parent.parent
REPO = "https://github.com/iSwear99/domistav-tendry-2.git"
AUTOR = ["-c", "user.name=iSwear99", "-c", "user.email=iSwear99@users.noreply.github.com"]
WEB = ["index.html", "logo.png", "css", "js"]
DATA = ["data/doplnky.js", "data/kopie.js", "data/rozpocty.js", "data/urs.js"]
KOD = [*WEB, "sber", "testy", "nastroje", "package.json", "README.md", "DESIGN.md", "Doplnit data.cmd", ".gitignore"]


def git(cesta, *a, vystup=False):
    r = subprocess.run(["git", "-c", "safe.directory=*", *AUTOR, *a], cwd=cesta, capture_output=True, text=True, encoding="utf-8")
    if r.returncode:
        sys.exit(f"git {' '.join(a)} selhal: {r.stderr.strip()}")
    return r.stdout.strip() if vystup else None


def kopiruj(co, kam):
    for n in co:
        z, c = KOREN / n, Path(kam) / n
        if z.is_dir():
            shutil.copytree(z, c, ignore=shutil.ignore_patterns("__pycache__", "mezipamet", "*.pyc"), dirs_exist_ok=True)
        elif z.exists():
            c.parent.mkdir(parents=True, exist_ok=True); shutil.copy2(z, c)


def vycisti(kam):
    for x in Path(kam).iterdir():
        if x.name != ".git":
            shutil.rmtree(x) if x.is_dir() else x.unlink()


def main():
    p = argparse.ArgumentParser(); p.add_argument("--jen-data", action="store_true"); a = p.parse_args()
    if not all((KOREN / d).exists() for d in DATA):
        sys.exit("Chybí data webu, nejdřív spusťte sběr (sber/spust.py).")
    with tempfile.TemporaryDirectory() as t:
        git(t, "init", "-q", "-b", "gh-pages"); git(t, "remote", "add", "origin", REPO)
        if not a.jen_data:      # kód: běžná historie ve větvi main
            k = Path(t) / "kod"; git(t, "clone", "-q", REPO, str(k))
            if git(k, "ls-remote", "--heads", "origin", "main", vystup=True):
                git(k, "checkout", "-q", "main")
            else:
                git(k, "checkout", "-q", "--orphan", "main")
            vycisti(k); kopiruj(KOD, k); git(k, "add", "-A")
            if git(k, "status", "--porcelain", vystup=True):
                git(k, "commit", "-qm", "Aktualizace kódu webu"); git(k, "push", "-q", "origin", "main")
                print("Kód nahrán do větve main.")
            shutil.rmtree(k, ignore_errors=True)
        kopiruj([*WEB, *DATA], t); (Path(t) / ".nojekyll").write_text("")
        git(t, "add", "-A"); git(t, "commit", "-qm", "Web s daty")
        git(t, "push", "-q", "--force", "origin", "gh-pages")
        print("Web nahrán: https://iswear99.github.io/domistav-tendry-2/")


if __name__ == "__main__":
    main()
