# Nib Atlas recovery sets in private R2

Use **Encrypted R2 backup** on main. This reuses the original read-only live
export, media checks and age recipient from [Drive backups](drive-backups.md).
Keep the existing source credentials read-only for R2 and keep Drive scheduling
off. Preserve old archives and their original keys. Nothing here changes the
application or runs SQL restores.

## Setup and acceptance

1. Keep `nibatlas-backups` private with no public domain. Verify seven days of
   bucket lock on all objects and expiry on daily/ after 30 days and monthly/
   after 365 days. Review these rules in Cloudflare after any account change.
   A lock does not protect against loss of the entire provider account.
2. Use Object Read & Write scoped only to this backup bucket. Put the Access Key
   ID and Secret Access Key in the existing GitHub environment named staging
   (the historical live source) as BACKUP_DEST_R2_ACCESS_KEY_ID and
   BACKUP_DEST_R2_SECRET_ACCESS_KEY. Never reuse the live media credential.
   Keep the original source settings including BACKUP_AGE_RECIPIENT. Only the
   public recipient belongs in GitHub. Verify you still hold its private key.
3. Keep repository variable R2_BACKUP_ENABLED unset or false. Dispatch manually
   from main. Confirm a successful run and a matching .verified.json receipt
   alongside the encrypted file. The receipt records a complete download and
   SHA-256 check. Ignore files without receipts. If verification fails, check
   permissions, source bindings and storage limits before retrying. No automated
   deletion on failure. Lifecycle rules still expire older copies even if the
   workflow stops running. Enable GitHub Actions failure notifications and
   check for missing receipts independently.
4. Verify a downloaded copy offline. Rehearse an isolated restore using the
   recovery and rollback section of the linked runbook. Never restore over
   production or into a shared test environment containing real accounts.
   Confirm the database, private notes where present, login isolation and media.
5. After acceptance set R2_BACKUP_ENABLED=true at repository level for 04:00
   Singapore time, subject to GitHub scheduling delays. The first successful
   backup of each Singapore month is retained under monthly/ instead of daily/.
   Scheduled and manual runs share the same concurrency group as Drive.
   Pause by setting R2_BACKUP_ENABLED=false. Manual runs remain available.

## Check a copy on a Windows PC

Keep a monthly encrypted copy and its receipt outside Cloudflare. Record the
SHA-256 from the successful Actions log separately. Use a private local folder
outside sync services. Install Python 3.12 or later and the official Windows
[age tools](https://github.com/FiloSottile/age/releases). Ensure age.exe is on
PATH. Use a trusted copy of scripts/backup/verify_recovery.py from this repository.
The identity file must be plain text with the matching private age identity,
held privately on an encrypted device. Never put its contents into commands,
chat, Git, CI or cloud storage. Run in PowerShell with your local paths and
the actual 64-character hash.

```powershell
py -3.12 .\verify_recovery.py .\archive.tar.gz.age --identity "E:\Private\identity.txt" --sha256 "HASH_FROM_ACTIONS"
```

For a newer Python installation, substitute its installed version. The checker
streams decrypted bytes into memory, checks the manifest and file hashes, and
does not extract or restore files. A successful result is evidence of a readable
copy. It cannot prove that all application features work after a restore.
If it fails, keep all earlier copies and identities. Do not upload the archive
or identity for troubleshooting. Keep an offline copy of the verifier, age tools,
runbook and access instructions separate from the secrets.
