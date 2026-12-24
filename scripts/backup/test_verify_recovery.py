import hashlib
import io
import json
import tarfile
import unittest

from verify_recovery import REQUIRED, verify_stream


def sample(bad=False, missing=False):
    output = io.BytesIO()
    files = {}
    with tarfile.open(fileobj=output, mode="w:gz") as archive:
        def add(name, data):
            item = tarfile.TarInfo("recovery/" + name)
            item.size = len(data)
            archive.addfile(item, io.BytesIO(data))

        for name in REQUIRED | {"media/example.bin"}:
            if missing and name == "database.dump":
                continue
            data = name.encode()
            files[name] = {"bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()}
            add(name, b"x" * len(data) if bad else data)
        add("manifest.json", json.dumps({"kind": "nibatlas-full-data-v1",
            "project": "xgyzsdrugtwqlpnkutfw", "files": files}).encode())
    output.seek(0)
    return output


class RecoveryCheck(unittest.TestCase):
    def test_good_set(self):
        self.assertEqual(verify_stream(sample()), len(REQUIRED) + 1)

    def test_bad_checksum_and_missing_data(self):
        for payload in (sample(bad=True), sample(missing=True)):
            with self.assertRaises(ValueError):
                verify_stream(payload)

    def test_truncated_trailer(self):
        with self.assertRaises(EOFError):
            verify_stream(io.BytesIO(sample().getvalue()[:-4]))
