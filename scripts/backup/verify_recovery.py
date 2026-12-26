"""Offline Windows/Linux recovery check. No extraction, network or database calls."""
import argparse
import gzip
import hashlib
import json
import subprocess
import sys
import tarfile
from pathlib import Path

REQUIRED = {"database.dump", "database-toc.txt", "roles.sql", "provider-config.json",
            "media-inventory.json", "expected-media-keys.json", "repository.bundle"}


def verify_stream(stream):
    actual = {}
    manifest = None
    with gzip.GzipFile(fileobj=stream, mode="rb") as gz:
        with tarfile.open(fileobj=gz, mode="r|") as archive:
            for item in archive:
                if item.isdir():
                    continue
                name = item.name.removeprefix("recovery/")
                if (not item.isfile() or name == item.name or name in actual
                        or name.startswith("/") or ".." in name.split("/")):
                    raise ValueError("Invalid archive entry")
                with archive.extractfile(item) as member:
                    if name == "manifest.json":
                        if manifest is not None or item.size > 16 * 1024 * 1024:
                            raise ValueError("Invalid manifest")
                        manifest = json.load(member)
                    else:
                        actual[name] = {"bytes": item.size,
                                        "sha256": hashlib.file_digest(member, "sha256").hexdigest()}
        # Read through the gzip checksum and age's authenticated final block.
        while gz.read(1024 * 1024):
            pass
    if (not manifest or manifest["kind"] != "nibatlas-full-data-v1"
            or manifest["project"] != "xgyzsdrugtwqlpnkutfw"
            or not REQUIRED.issubset(actual) or not any(k.startswith("media/") for k in actual)
            or manifest["files"] != actual):
        raise ValueError("Incomplete or mismatched recovery set")
    return len(actual)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("--identity", required=True, type=Path, help="Path to your private age identity file")
    parser.add_argument("--sha256", required=True, help="Ciphertext hash from the successful backup job")
    args = parser.parse_args()
    with args.archive.open("rb") as source:
        if hashlib.file_digest(source, "sha256").hexdigest() != args.sha256.lower():
            sys.exit("Ciphertext checksum mismatch. Keep your previous backup.")
    with subprocess.Popen(["age", "--decrypt", "-i", str(args.identity.resolve()),
                           str(args.archive.resolve())], stdout=subprocess.PIPE) as proc:
        try:
            count = verify_stream(proc.stdout)
        finally:
            proc.stdout.close()
        if proc.wait() != 0:
            sys.exit("Decryption failed.")
    print(f"Verified ciphertext and {count} recovery files. No data restored.")


if __name__ == "__main__":
    try:
        main()
    except Exception:
        sys.exit("Verification failed. Check Python 3.12+, age, the identity file and the archive.")
