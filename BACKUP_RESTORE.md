# Backup & Restore

This guide describes two separate backup formats and restore tools:

- **Current application data:** Admin → Backup → **Download Full Supabase JSON** creates a `supabase-json-v1` file. Restore it with `scripts/restore-supabase.js`.
- **Legacy Firestore archive:** `npm run backup` creates a Firestore Admin SDK archive directory. Restore only that format with `npm run restore`.

The formats are not interchangeable. The application uses Supabase for league data. Firebase Authentication remains the admin identity provider; Firestore is not used by the browser application. The Firestore CLI tools remain for historical archive/recovery only.

## Current Supabase backup

### Admin download

In the Admin application, open **Backup** and click **Download Full Supabase JSON**.

The browser downloads a `supabase-json-v1` JSON file containing:

- `league_state`: the canonical row with `id = "main"`, its complete `data` JSON payload, and `updated_at`.
- `nba2k_players`: all rows, paged and ordered by `slug`.
- `nba2k27_pool`: all rows, paged and ordered by `nba2k_ref`.

The backup is built from reads through the signed-in Supabase client. It is downloaded to the admin's computer; the application does not upload it or keep server-side backup history. This view has no restore control. A read failure aborts backup generation rather than producing a partial backup.

The list of included tables is explicit in `js/admin/backup.js`. If the application adds another table that must be backed up, this list and the restore format must be updated deliberately.

There is no `scripts/backup-supabase.js` file or `npm run backup:supabase` command in this repository. The Admin download is the current Supabase backup mechanism.

### Backup file shape

The downloaded file uses this structure (row examples abbreviated):

```json
{
  "metadata": {
    "format": "supabase-json-v1",
    "createdAt": "...",
    "tables": ["league_state", "nba2k_players", "nba2k27_pool"]
  },
  "league_state": { "id": "main", "data": { "...": "..." }, "updated_at": "..." },
  "nba2k_players": [{ "slug": "...", "...": "..." }],
  "nba2k27_pool": [{ "nba2k_ref": "...", "...": "..." }]
}
```

Keep downloaded backups private and protected: the file contains the full canonical league payload and all included player/pool rows.

## Restore a Supabase JSON backup

The Supabase restore tool is `scripts/restore-supabase.js`, exposed as `npm run restore:supabase`. It accepts a single `supabase-json-v1` file.

### Dry run (default)

```bash
node scripts/restore-supabase.js path/to/supabase-backup.json
# equivalent npm command
npm run restore:supabase -- path/to/supabase-backup.json
```

The tool validates the file locally before any network request. It checks the backup format and required datasets, expected columns and row shapes, types and constraints, unique keys, and that each pool row references a player in the backup. Unexpected columns and invalid data are rejected without sending the backup to Supabase.

With no `SUPABASE_SERVICE_ROLE_KEY`, dry run is offline: it validates the file and cannot compare it with live data. With the key configured, dry run reads the current Supabase state and reports row counts, rows that would be overwritten or created, extra live rows that would remain, and whether the live league timestamp is newer than the backup. Dry run performs no writes.

### Apply a restore

Restore writes require `SUPABASE_SERVICE_ROLE_KEY`. `SUPABASE_URL` is optional and defaults to this project URL; set it only when intentionally targeting another Supabase project. The restore script uses direct server-side PostgREST requests and a service-role credential. Keep that credential in a secure environment or secret manager; never commit it, paste it into chat, or put it in browser code.

After securely setting the required environment variable, run:

```bash
npm run restore:supabase -- path/to/supabase-backup.json --apply
```

The tool reads the current live state, then writes a pre-restore safety snapshot before prompting for confirmation. It asks for the exact word `RESTORE`. If input is declined or non-interactive input reaches EOF, the restore aborts and makes no Supabase writes; the already-created snapshot is kept.

Optional flags (only valid with `--apply`):

- `--yes`: skips only the final typed confirmation. The safety snapshot and all other checks still run. This option must be used with `--apply`.
- `--snapshot-dir <dir>`: selects the snapshot directory. This option must be used with `--apply`; the resolved directory must be outside the Git repository.

Example using the accepted options:

```bash
npm run restore:supabase -- path/to/supabase-backup.json --apply --snapshot-dir /secure/backup-location
```

Do not use `--yes` unless the restore has been reviewed and the operator intentionally accepts skipping the prompt. It does not bypass validation, live reads, or the snapshot requirement.

### Safety snapshot

Before the first write, the script stores the current `league_state/main`, `nba2k_players`, and `nba2k27_pool` in a timestamped `supabase-json-v1` snapshot. By default the snapshot is created under the `DraftP-Backups/supabase-restore-snapshots/<timestamp>/` directory next to the repository checkout. A custom `--snapshot-dir` must resolve outside the repository.

The snapshot is written with exclusive file creation and read back for verification; its SHA-256 is printed. If the live league row is missing, the snapshot path is invalid or inside the repository, directory/file creation fails, or snapshot read-back validation fails, the script aborts before any Supabase writes. A file created before a read-back failure may remain, but it is not a verified recovery snapshot and must not be used as one. If the operator declines confirmation after a successful snapshot, the snapshot remains available.

### Restore order, concurrency, and partial failure

The restore is **not atomic** and does not automatically roll back earlier writes. After validation, live reads, safety snapshot, and confirmation, the script:

1. Upserts `nba2k_players` by `slug`, in batches of 500.
2. Upserts `nba2k27_pool` by `nba2k_ref`, in batches of 500.
3. Replaces `league_state.data` through the current compare-and-swap RPC contract:
   `save_league_state(p_data, p_expected_updated_at)`.
   The restore sends the backup's `league_state.data` as `p_data` and the live row's `updated_at` captured during the initial live read as `p_expected_updated_at`. The database updates `updated_at`; the restore does not write `id` or `updated_at` directly.

The league-state RPC replaces the entire JSON payload; it does not merge keys. Any league changes made after the backup was taken are replaced by the backup if the restore succeeds. The expected timestamp provides CAS protection: if another save changes the live row after the restore's initial read, the RPC rejects the stale expected version instead of overwriting that newer row. Since the two NBA tables are restored first, such a conflict can leave those tables restored while the league state remains unchanged. Coordinate a maintenance window and ask admins to stop editing for the entire restore and verification period; CAS is a final concurrency guard, not a maintenance lock.

The tool uses upserts only for the two NBA tables. It does not delete rows absent from the backup. Extra live rows remain unchanged, so this is not a point-in-time replacement of those tables.

If an NBA table write fails, earlier batches may already have succeeded and later steps are stopped. If the league-state RPC fails or reports a CAS conflict, both NBA tables may already have been restored. A timeout can leave the outcome of that request unknown. The script stops at the first failure, reports the safety snapshot path, and does not attempt automatic rollback. To recover, inspect the reported state carefully and use the safety snapshot with this same Supabase restore tool after reviewing a new dry run.

### Read-back verification

After all writes are issued, the tool reads the league row and both tables back. It checks that `league_state.data` matches the backup and that every backed-up player/pool row exists with the whitelisted backed-up columns. Extra live rows are allowed and left untouched. If read-back fails or finds differences, the command reports failure even though some or all writes may have succeeded; the safety snapshot path is printed for recovery. A successful `RESTORE COMPLETE` message is emitted only after these checks pass.

The restore test uses stubbed network calls; it does not contact Supabase:

```bash
node tests_restore_supabase/restore_supabase_test.js
```

## Legacy Firestore archive and recovery

These commands use the Firebase Admin SDK and operate on Firestore. They do not back up or restore the current Supabase application state.

### Create a legacy archive

The verified command is:

```bash
npm run backup
```

The script discovers Firestore root collections and nested subcollections, writes a timestamped directory under `backups/`, stores collection data under `firestore/`, and writes `metadata.json` last as the completion marker. `scripts/backup.js` also accepts `--out <directory>` to choose a different output parent:

```bash
node scripts/backup.js --out ./legacy-firestore-archives
```

The tool is read-only with respect to Firestore. It uses Firebase Admin credentials. Configure either `GOOGLE_APPLICATION_CREDENTIALS` with the service-account JSON path or `FIRESTORE_EMULATOR_HOST` for a local emulator. `FIREBASE_PROJECT_ID` may override the project ID. Keep service-account credentials secure and outside version control; they are not browser credentials.

A failed archive run removes its partial output directory and exits with an error. Protect completed archive directories as sensitive data.

### Restore a legacy archive

Use `npm run restore` only with a legacy archive directory created by `npm run backup`:

```bash
# Dry run (default): reports target and overwrite counts; writes nothing.
npm run restore -- backups/<timestamp-directory>

# Apply to Firestore (writes require the legacy Admin credentials).
npm run restore -- backups/<timestamp-directory> --confirm
```

The script warns if the archive project ID differs from the credential target. Without `--confirm`, it only reads and reports which Firestore documents already exist and would be overwritten. With `--confirm`, it writes archived documents with full-document set semantics in batches of up to 500 operations. It does not delete Firestore documents absent from the archive. This procedure is for legacy Firestore recovery only; it cannot read `supabase-json-v1` files and does not restore Supabase tables.

The Supabase restore tool cannot read legacy Firestore archive directories. Always select the restore command that matches the backup's format.

