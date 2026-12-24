import hashlib
import io
import json
import os
import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path
from unittest.mock import Mock, patch

import r2_backup as backup


class BackupTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.file = Path(directory.name) / "sample.tar.gz.age"
        self.data = b"age-encryption.org/v1\n" + b"a" * 1100000
        self.file.write_bytes(self.data)
        self.client = Mock()
        self.client.put_object.return_value = {"ETag": '"123"'}
        self.client.get_object.return_value = {"Body": io.BytesIO(self.data)}

    def test_readback_before_receipt(self):
        with patch("builtins.print"):
            backup.upload(self.client, "monthly/2027-01/", self.file)
        first, last = self.client.put_object.call_args_list
        for call in (first, last):
            self.assertEqual(call.kwargs["Bucket"], "nibatlas-backups")
            self.assertEqual(call.kwargs["IfNoneMatch"], "*")
        key = first.kwargs["Key"]
        self.assertTrue(key.startswith("monthly/2027-01/"))
        self.client.get_object.assert_called_once_with(Bucket=backup.DEST, Key=key, IfMatch='"123"')
        self.assertEqual(last.kwargs["Key"], key + ".verified.json")
        self.assertEqual(json.loads(last.kwargs["Body"])["sha256"], hashlib.sha256(self.data).hexdigest())

    def test_readback_must_match(self):
        for data in (self.data[:-1], self.data + b"x", self.data[:-1] + b"b"):
            self.client.reset_mock()
            self.client.get_object.return_value = {"Body": io.BytesIO(data)}
            with self.assertRaises(backup.BackupError):
                backup.upload(self.client, "daily/2027-01/", self.file)
            self.assertEqual(self.client.put_object.call_count, 1)
            self.client.delete_object.assert_not_called()

    def test_refuses_unencrypted_archive(self):
        self.file.write_bytes(b"not ciphertext")
        with self.assertRaises(backup.BackupError):
            backup.upload(self.client, "daily/2027-01/", self.file)
        self.client.put_object.assert_not_called()

    def test_first_successful_set_each_singapore_month(self):
        now = datetime(2026, 12, 31, 20, tzinfo=timezone.utc)
        pager = self.client.get_paginator.return_value
        pages = [{"Contents": [{"Key": "partial.tar.gz.age"}]}]
        pager.paginate.return_value = pages
        self.assertEqual(backup.prefix_for(self.client, now), "monthly/2027-01/")
        pager.paginate.assert_called_with(Bucket=backup.DEST, Prefix="monthly/2027-01/")
        pages.append({"Contents": [{"Key": "done.tar.gz.age.verified.json"}]})
        self.assertEqual(backup.prefix_for(self.client, now), "daily/2027-01/")

    def test_wrong_ref_never_connects(self):
        with patch.dict(os.environ, {"GITHUB_REF": "refs/heads/staging"}), patch.object(backup, "destination") as dest:
            with self.assertRaises(backup.BackupError):
                backup.main()
            dest.assert_not_called()
