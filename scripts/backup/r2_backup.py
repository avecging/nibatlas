"""Private R2 delivery for Nib Atlas. Local time determines retention tier."""
import hashlib
import os
import re
import secrets
import sys
from datetime import datetime, timedelta, timezone

from drive_backup import BackupError, export_encrypted, json_bytes, required, sha256

DEST = "nibatlas-backups"
SGT = timezone(timedelta(hours=8))


def destination():
    import boto3
    from botocore.config import Config
    account = required("CLOUDFLARE_ACCOUNT_ID")
    if not re.fullmatch(r"[a-f0-9]{32}", account):
        raise BackupError("Invalid Cloudflare account identifier")
    key = required("BACKUP_DEST_R2_ACCESS_KEY_ID")
    if key == required("BACKUP_R2_ACCESS_KEY_ID"):
        raise BackupError("Use separate source and destination R2 credentials")
    return boto3.client(
        "s3", endpoint_url=f"https://{account}.r2.cloudflarestorage.com", region_name="auto",
        aws_access_key_id=key, aws_secret_access_key=required("BACKUP_DEST_R2_SECRET_ACCESS_KEY"),
        config=Config(retries={"max_attempts": 3, "mode": "standard"},
                      request_checksum_calculation="when_required",
                      response_checksum_validation="when_required"))


def prefix_for(client, now):
    month = now.astimezone(SGT).strftime("%Y-%m")
    monthly = f"monthly/{month}/"
    pages = client.get_paginator("list_objects_v2").paginate(Bucket=DEST, Prefix=monthly)
    for page in pages:
        if any(x["Key"].endswith(".tar.gz.age.verified.json") for x in page.get("Contents", [])):
            return f"daily/{month}/"
    return monthly


def upload(client, prefix, cipher):
    size = cipher.stat().st_size
    with cipher.open("rb") as source:
        if source.readline(64) != b"age-encryption.org/v1\n":
            raise BackupError("Refusing non-age payload")
    digest = sha256(cipher)
    key = prefix + secrets.token_hex(12) + "/" + cipher.name
    with cipher.open("rb") as source:
        result = client.put_object(Bucket=DEST, Key=key, Body=source, ContentLength=size,
                                   ContentType="application/octet-stream", IfNoneMatch="*")
    obj = client.get_object(Bucket=DEST, Key=key, IfMatch=result["ETag"])
    check = hashlib.sha256()
    count = 0
    with obj["Body"] as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            count += len(chunk)
            if count > size:
                raise BackupError("R2 readback exceeded archive size")
            check.update(chunk)
    if count != size or check.hexdigest() != digest:
        raise BackupError("R2 archive verification failed. Keep earlier recovery sets.")
    receipt = json_bytes({"key": key, "bytes": size, "sha256": digest,
                          "verified_at": datetime.now(timezone.utc).isoformat()})
    client.put_object(Bucket=DEST, Key=key + ".verified.json", Body=receipt,
                      ContentType="application/json", IfNoneMatch="*")
    print(f"Verified {prefix.split('/')[0]} ciphertext, {size} bytes. SHA-256 {digest}")


def main():
    if os.getenv("GITHUB_REF") != "refs/heads/main" or os.getenv("GITHUB_REPOSITORY") != "avecging/nibatlas":
        raise BackupError("Backup requires Nib Atlas main")
    client = destination()
    prefix = prefix_for(client, datetime.now(timezone.utc))
    export_encrypted(lambda cipher: upload(client, prefix, cipher))


if __name__ == "__main__":
    try:
        main()
    except BackupError as error:
        sys.exit("::error::" + str(error))
    except Exception:
        sys.exit("::error::Backup failed. Provider details withheld. Check source and destination credentials privately.")
