"""Gets Kes v2's CC0 source data (DECISIONS 2026-12-12): two pinned zips, checked by SHA-256, unpacked into the
ignored assets_src/third_party/. Only the data folders are unpacked; MPFB's GPL add-on code is never run.
"""

import hashlib
import os
import shutil
import urllib.request
import zipfile

from . import config as C


def _sha256(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def _download(url, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + '.part'
    req = urllib.request.Request(url, headers={'User-Agent': 'kes2-build'})
    with urllib.request.urlopen(req, timeout=120) as r, open(tmp, 'wb') as f:
        shutil.copyfileobj(r, f, 1 << 20)
    os.replace(tmp, path)


def ensure(pack):
    """The pack's folder, fetched and unpacked if needed. Raises if the zip's digest differs from the pin."""
    stamp = os.path.join(pack['dir'], '.sha256')
    if os.path.exists(stamp):
        with open(stamp) as f:
            if f.read().strip() == pack['sha256']:
                return pack['dir']
    if not os.path.exists(pack['zip']) or _sha256(pack['zip']) != pack['sha256']:
        print(f"fetching {pack['url']}")
        _download(pack['url'], pack['zip'])
    got = _sha256(pack['zip'])
    if got != pack['sha256']:
        raise RuntimeError(f"{pack['zip']}: sha256 {got}, expected {pack['sha256']}")
    if os.path.exists(pack['dir']):
        shutil.rmtree(pack['dir'])
    root = os.path.realpath(pack['dir'])
    with zipfile.ZipFile(pack['zip']) as z:
        for info in z.infolist():
            if info.is_dir() or not info.filename.startswith(pack['keep']):
                continue
            out = os.path.realpath(os.path.join(root, info.filename))
            if not out.startswith(root + os.sep):
                raise RuntimeError(f'unsafe path in zip: {info.filename}')
            os.makedirs(os.path.dirname(out), exist_ok=True)
            with z.open(info) as src, open(out, 'wb') as dst:
                shutil.copyfileobj(src, dst)
    with open(stamp, 'w') as f:
        f.write(pack['sha256'])
    return pack['dir']


def all_packs():
    return [ensure(C.MPFB), ensure(C.MH_SYSTEM)]
