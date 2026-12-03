"""Package the tested browser build and submission media. Python 3 standard library only."""
import base64
import hashlib
import json
import os
from pathlib import Path
import re
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZIP_STORED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / 'dist'
OUT = ROOT / 'submission'
FULL = 'midnight-handover-submission.zip'
SITE = 'midnight-handover-site.zip'
MEDIA = ('home.png', 'investigation.png', 'handover.png', 'mobile.png', 'walkthrough.mp4')
TOP = ('README.md', 'SUBMISSION.md', 'REVIEW.md', 'AGENTS.md', 'THIRD_PARTY_NOTICES.md',
       'midnight-inspector-hackathon-proposal.md', 'index.html', 'package.json', 'package-lock.json',
       'vite.config.ts', 'tsconfig.json', 'tsconfig.app.json', 'tsconfig.node.json', '.gitignore')


def checksum(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def runtime():
    first = (DIST / 'sw.js').read_text().splitlines()[0]
    manifest = json.loads(first.removeprefix('const BUILD = ').removesuffix(';'))['files']
    entries = {name: DIST / name for name in (*manifest, 'sw.js', 'offline.html', 'THIRD_PARTY_NOTICES.md')}
    for name, expected in manifest.items():
        actual = 'sha256-' + base64.b64encode(bytes.fromhex(checksum(entries[name]))).decode()
        if actual != expected:
            raise ValueError('Build integrity mismatch: ' + name)
    offline = entries['offline.html'].read_text()
    if re.search(r'<script\b[^>]*\bsrc\s*=', offline, re.I) or 'data:image/svg+xml' not in offline:
        raise ValueError('Offline edition is not standalone')
    return entries


def write_zip(path, entries):
    with ZipFile(path, 'w') as archive:
        for name, source in sorted(entries.items()):
            if (source.is_symlink() or not source.resolve().is_relative_to(ROOT)
                    or not source.is_file() or source.stat().st_size == 0):
                raise ValueError('Unexpected or missing release file: ' + str(source))
            info = ZipInfo(name, (1980, 1, 1, 0, 0, 0))
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            method = ZIP_STORED if source.suffix in ('.mp4', '.png') else ZIP_DEFLATED
            archive.writestr(info, source.read_bytes(), compress_type=method, compresslevel=9)
    with ZipFile(path) as archive:
        if archive.testzip() is not None or set(archive.namelist()) != set(entries):
            raise ValueError('Release archive verification failed: ' + path.name)


def main():
    site = runtime()
    all_files = {n: ROOT / n for n in TOP}
    for folder, extensions in {'src': {'.ts', '.tsx', '.css'}, 'build': {'.js'}, 'public': {'.svg'},
                               'assets': {'.png'}, 'tests': {'.mjs'}, 'scripts': {'.mjs', '.py'}}.items():
        for f in (ROOT / folder).rglob('*'):
            if f.is_file() and f.suffix in extensions and not any(part.startswith('.') for part in f.relative_to(ROOT).parts):
                all_files[f.relative_to(ROOT).as_posix()] = f
    all_files.update({'media/' + n: ROOT / 'media' / n for n in MEDIA})
    all_files.update({'dist/' + n: p for n, p in site.items()})
    # A clear, directly playable entry for judges; the repo's index.html is the Vite source entry.
    all_files['offline.html'] = site['offline.html']
    OUT.mkdir(exist_ok=True)
    with TemporaryDirectory(dir=OUT) as temp:
        temp = Path(temp)
        write_zip(temp / SITE, site)
        write_zip(temp / FULL, all_files)
        note = ['# 提交包校验', '', '完整提交包包含可运行作品、源码、复现命令、报名文案和媒体。网站包在 ZIP 根目录提供托管入口。', '',
                '| 文件 | 字节数 | SHA-256 |', '| --- | ---: | --- |']
        for name in (FULL, SITE):
            file = temp / name
            note.append(f'| [{name}]({name}) | {file.stat().st_size} | `{checksum(file)}` |')
        (temp / 'CHECKSUMS.md').write_text('\n'.join(note)+'\n', encoding='utf-8')
        for name in (SITE, FULL, 'CHECKSUMS.md'):
            os.replace(temp / name, OUT / name)
    print(f'Verified {len(site)} hosted files and {len(all_files)} submission files. Packages: {OUT}')


if __name__ == '__main__':
    main()
