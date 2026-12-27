#!/usr/bin/env python3
"""Refresh the photo list once, or keep it updated locally with --watch."""
import argparse
import json
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent
MANIFEST_PATH = ROOT / 'gallery.json'
IMAGE_EXTENSIONS = {'.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif'}


def write_manifest():
    paths = sorted(ROOT.iterdir(), key=lambda path: path.name.lower())
    images = [
        {'src': f'gallery/{path.name}'} for path in paths
        if path.is_file() and not path.name.startswith('.') and path.suffix.lower() in IMAGE_EXTENSIONS
    ]
    if MANIFEST_PATH.is_file() and json.loads(MANIFEST_PATH.read_text(encoding='utf-8')) == {'images': images}:
        return
    MANIFEST_PATH.write_text(json.dumps({'images': images}, indent=2) + '\n', encoding='utf-8')
    print(f'Updated gallery manifest with {len(images)} photos.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--watch', action='store_true', help='Check the gallery every two seconds.')
    args = parser.parse_args()
    write_manifest()
    while args.watch:
        time.sleep(2)
        write_manifest()
