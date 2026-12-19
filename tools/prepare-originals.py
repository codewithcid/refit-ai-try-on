"""Prepare the local event originals with Python 3.13 and Pillow.

Run py -3.13 tools/prepare-originals.py <directory containing Part*.zip>
after preparing the thumbnail gallery. Add --frames-only to skip portraits.
This command reads local files only and writes no contact sheets or index.
"""
import argparse
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
from pathlib import Path, PurePosixPath
from zipfile import ZipFile

from PIL import Image, ImageChops, ImageOps, ImageStat

DATA = Path(__file__).resolve().parents[1] / "source-data"
OUT = DATA / "detail"
LIMIT = (1600, 1600)
IMAGES = {".png", ".jpg", ".jpeg", ".webp"}


def reference(kind, count):
    folder = DATA / "assets" / "thumbs" / kind
    if folder.is_dir():
        names = [path.stem for path in folder.glob("*.jpg")]
    else:
        with ZipFile(DATA / "gallery.zip") as gallery:
            names = [PurePosixPath(f).stem for f in gallery.namelist()
                     if f"/assets/thumbs/{kind}/" in "/" + f and f.lower().endswith(".jpg")]
    if len(names) != count or len(set(names)) != count:
        raise ValueError(f"Expected {count} distinct {kind} preview names.")
    return set(names)


def decode(archive, member):
    with Image.open(BytesIO(archive.read(member))) as im:
        return ImageOps.exif_transpose(im)


def rank_view(archive, member):
    # Some ads use "front" for an oblique view. In a white-background
    # stock set a wide, bilaterally symmetric silhouette is stronger evidence
    # than a match to the preview, which can itself show a three-quarter view.
    with Image.open(BytesIO(archive.read(member))) as im:
        im.draft("RGB", (192, 192))
        im.thumbnail((192, 192))
        sample = ImageOps.exif_transpose(im).convert("RGBA")
    flat = Image.new("RGB", sample.size, "white")
    flat.paste(sample, mask=sample.getchannel("A"))
    mask = flat.convert("L").point(lambda level: 255 if level < 213 else 0)
    box = mask.getbbox()
    if not box:
        return -1
    shape = mask.crop(box)
    if shape.width < 0.68 * mask.width or not 1.7 <= shape.width / shape.height <= 6.8:
        return -1
    diff = ImageChops.difference(shape, ImageOps.mirror(shape))
    return 1 - ImageStat.Stat(diff).sum[0] / (2 * ImageStat.Stat(shape).sum[0])


def choose(archive, views):
    # Dedicated product fronts take precedence over on-model assets or
    # advertising. Resolve duplicate encodings deterministically.
    views = sorted(views, key=lambda item: item.filename)
    for prefix in ("ar_studio__front", "ar_imac21__front", "ar_onmodel__front", "owndays__front"):
        for item in views:
            if PurePosixPath(item.filename).stem.lower() == prefix:
                return item
    candidates = [item for item in views
                  if PurePosixPath(item.filename).name.lower().startswith(("stock__", "ads_product_src__"))
                  and "on_model" not in item.filename.lower()]
    if len(candidates) == 1:
        return candidates[0]
    if not candidates:
        raise ValueError("No product view available.")
    return max(candidates, key=lambda item: rank_view(archive, item))


def write(image, dest):
    settings = {"icc_profile": image.info.get("icc_profile")}
    if dest.suffix == ".jpg":
        image = image.convert("RGB")
        settings.update(quality=96, subsampling=0)
    else:
        alpha = "A" in image.getbands() or "transparency" in image.info
        image = image.convert("RGBA" if alpha else "RGB")
    image.thumbnail(LIMIT, Image.Resampling.LANCZOS)
    image.info.clear()
    buffer = BytesIO()
    image.save(buffer, format="PNG" if dest.suffix == ".png" else "JPEG", **settings)
    return dest.write_bytes(buffer.getbuffer())


def prepare(path, kind, expected):
    products = kind == "pid"
    target = OUT / kind
    target.mkdir(parents=True, exist_ok=True)
    with ZipFile(path) as archive:
        groups = defaultdict(list)
        for item in archive.infolist():
            source = PurePosixPath(item.filename)
            if source.suffix.lower() not in IMAGES:
                continue
            if products:
                if source.parent.parent.name != "PID" or not source.parent.name.isdecimal():
                    continue
                key = source.parent.name
            else:
                key = source.stem
            groups[key].append(item)
        if products and (groups.keys() != expected or sum(map(len, groups.values())) != 2844):
            raise ValueError("Product originals do not match the event gallery.")
        if not products and (groups.keys() - expected or any(len(v) != 1 for v in groups.values())):
            raise ValueError("Unexpected or duplicate portrait basename.")

        def process(key):
            chosen = choose(archive, groups[key]) if products else groups[key][0]
            dest = target / (key + (".png" if products else ".jpg"))
            return write(decode(archive, chosen), dest)

        with ThreadPoolExecutor(max_workers=5) as workers:
            sizes = list(workers.map(process, sorted(groups)))
        print(f"{kind}: {len(sizes)} files, {sum(sizes)/1e6:.1f} MB total, "
              f"{max(sizes)/1e6:.2f} MB largest", flush=True)
        return set(groups)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument("--frames-only", action="store_true")
    args = parser.parse_args()

    def part(n):
        matches = list(args.directory.glob(f"Part{n}*.zip"))
        if len(matches) != 1:
            parser.error(f"Expected one complete Part{n} ZIP.")
        return matches[0]

    prepare(part(3), "pid", reference("pid", 448))
    if not args.frames_only:
        remaining = reference("chars", 321)
        for n in (2, 1):
            remaining -= prepare(part(n), "chars", remaining)
        if remaining:
            parser.error(f"Missing {len(remaining)} portraits.")


if __name__ == "__main__":
    main()
