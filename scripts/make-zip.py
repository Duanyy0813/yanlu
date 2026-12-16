# -*- coding: utf-8 -*-
# 言录发布包：用 Python zipfile 生成带 UTF-8 文件名标记（flag 0x800）的 zip，
# 避免 Windows tar/bsdtar 写入非 UTF-8 文件名导致的解压乱码。
import os, sys, zipfile, time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "release", "言录-win-x64")
import json
with open(os.path.join(ROOT, "package.json"), "r", encoding="utf-8") as _f:
    _VER = json.load(_f)["version"]
OUT = os.path.join(ROOT, "release", "言录-win-x64-v%s.zip" % _VER)

def main():
    if not os.path.isdir(SRC):
        print("missing " + SRC); sys.exit(1)
    if os.path.exists(OUT): os.remove(OUT)
    files = []
    for base, dirs, names in os.walk(SRC):
        dirs.sort(); names.sort()
        for n in names:
            p = os.path.join(base, n)
            rel = os.path.relpath(p, SRC).replace(os.sep, "/")
            if rel.startswith("resources/app/docs/evidence/sha256-") or rel == "resources/app/docs/SHA256SUMS.txt":
                continue  # zip 自身校验和与发布资产 SHA256SUMS.txt 一起发布，不放进 zip 内部，避免自引用
            files.append((p, "言录-win-x64/" + rel))
    total = sum(os.path.getsize(p) for p, _ in files)
    print("files=%d total=%.0fMB -> %s" % (len(files), total / 1048576, OUT), flush=True)
    t0 = time.time(); done = 0
    with zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED, compresslevel=3, allowZip64=True) as z:
        for p, arc in files:
            z.write(p, arc)
            done += os.path.getsize(p)
            if done // (100 * 1048576) != (done - os.path.getsize(p)) // (100 * 1048576):
                print("  %d/%d MB  %.0fs" % (done // 1048576, total // 1048576, time.time() - t0), flush=True)
    with zipfile.ZipFile(OUT) as z:
        bad = [i.filename for i in z.infolist() if not (i.flag_bits & 0x800)]
        print("utf8-flag-missing=%d entries=%d" % (len(bad), len(z.infolist())))
        print("testzip=%s" % z.testzip())
    print("done %.1fMB in %.0fs" % (os.path.getsize(OUT) / 1048576, time.time() - t0), flush=True)

if __name__ == "__main__":
    main()
