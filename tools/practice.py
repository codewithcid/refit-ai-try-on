"""Inventory a local practice archive or tree without extracting or uploading it."""
import argparse
from collections import Counter
import json
from pathlib import Path, PurePosixPath
import zipfile

ROOT = Path(__file__).resolve().parents[1] / "source-data"
PREFIX = ("ai_tryon_synthetic_data", "ar-tryon-synthetic-", "gallery.zip")


def discover():
    for folder in (ROOT, Path.home() / "Downloads", Path("D:/Downloads")):
        if not folder.is_dir():
            continue
        matches = [p for p in folder.iterdir()
                   if p.name.lower().startswith(PREFIX)
                   and (p.is_dir() or p.suffix.lower() == ".zip")]
        if matches:
            return max(matches, key=lambda p: p.stat().st_mtime)
    return None


def inventory(source, verify):
    entries = []
    if source.is_dir():
        for item in sorted(source.rglob("*")):
            if item.is_symlink() or not item.is_file() or item == ROOT / "inventory.json":
                continue
            entries.append((item.relative_to(source).as_posix(), item.stat().st_size))
    else:
        with zipfile.ZipFile(source) as archive:
            if verify and archive.testzip() is not None:
                raise ValueError("A ZIP member failed its integrity check")
            entries = [(item.filename, item.file_size) for item in archive.infolist()
                       if not item.is_dir()]
    if not entries:
        raise ValueError("No files found in the selected practice source")
    counts = Counter(PurePosixPath(name).suffix.lower() or "(none)" for name, _ in entries)
    return {"file_count": len(entries), "bytes": sum(n for _, n in entries),
            "by_extension": dict(sorted(counts.items())), "entries": entries}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, nargs="?")
    parser.add_argument("--verify", action="store_true", help="Read all ZIP members and verify CRCs")
    args = parser.parse_args()
    source = args.source or discover()
    if not source:
        parser.error("No Track 03 ZIP or folder found. Pass the local file or directory path.")
    try:
        result = inventory(source.resolve(), args.verify)
        ROOT.mkdir(exist_ok=True)
        output = ROOT / "inventory.json"
        output.write_text(json.dumps(result, indent=2), encoding="utf-8")
    except (OSError, ValueError, RuntimeError, zipfile.BadZipFile) as exc:
        parser.error(str(exc))
    print(json.dumps({k: v for k, v in result.items() if k != "entries"}))
    print("Local inventory saved in source-data/inventory.json")


if __name__ == "__main__":
    main()
