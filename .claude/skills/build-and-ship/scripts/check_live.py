#!/usr/bin/env python3
"""Is every file of a published folder live, byte for byte? For static sites.

check_live.py <local folder> <https address> [--wait minutes] [--skip name ...]

It also fails when project documents lie in the folder: they hold money, rights and names, and would be public.

Old copies live in caches for some minutes after publishing, so files that differ are tried again until --wait is over.
"""
import argparse
import hashlib
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

PRIVATE = {"BRIEF.md", "DECISIONS.md", "OWNER_CHECKS.md", "BUILD_PLAN.md", "KICKOFF.md"}


def differs(path, root, base):
    """None when the live file is the same, otherwise what is wrong."""
    name = path.relative_to(root).as_posix()
    request = urllib.request.Request(
        base + urllib.parse.quote(name), headers={"Cache-Control": "no-cache", "User-Agent": "check-live"}
    )
    try:
        with urllib.request.urlopen(request, timeout=30) as answer:
            live = answer.read()
    except urllib.error.HTTPError as error:
        return f"{name}: answer {error.code}"
    except Exception as error:  # no connection, time over, certificate
        return f"{name}: no answer ({error})"
    if hashlib.sha256(live).digest() != hashlib.sha256(path.read_bytes()).digest():
        return f"{name}: the live file is a different one"
    return None


def main():
    ask = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ask.add_argument("folder", type=Path)
    ask.add_argument("address")
    ask.add_argument("--wait", type=float, default=0, help="minutes to keep trying")
    ask.add_argument("--skip", nargs="*", default=[], help="file names that the host does not serve, such as CNAME")
    args = ask.parse_args()
    if not args.address.startswith("https://") and "//127.0.0.1" not in args.address and "//localhost" not in args.address:
        sys.exit("check-live: use the https:// address")
    base = args.address.rstrip("/") + "/"
    # Hidden files (.git, .DS_Store) are not served by most hosts. .well-known is: apps and certificates need it.
    files = [
        path
        for path in sorted(args.folder.rglob("*"))
        if path.is_file()
        and path.name not in args.skip
        and not any(part.startswith(".") and part != ".well-known" for part in path.relative_to(args.folder).parts)
    ]
    if not files:
        sys.exit(f"check-live: no files in {args.folder}")
    until = time.time() + args.wait * 60
    left = files
    while True:
        with ThreadPoolExecutor(8) as pool:
            found = list(pool.map(lambda path: differs(path, args.folder, base), left))
        problems = [text for text in found if text]
        left = [path for path, text in zip(left, found) if text]
        if not left or time.time() >= until:
            break
        time.sleep(15)
    leaks = [path.relative_to(args.folder).as_posix() for path in files if path.name in PRIVATE]
    for name in leaks:
        print(f"FAIL {name}: a project document in the published folder. Take it offline now")
    for text in problems:
        print("FAIL", text)
    print(f"check-live: {len(files) - len(left)} of {len(files)} files are the published ones")
    sys.exit(1 if left or leaks else 0)


if __name__ == "__main__":
    main()
