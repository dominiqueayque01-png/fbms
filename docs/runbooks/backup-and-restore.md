# FBMS PostgreSQL Backup & Restore Runbook

> **Rule:** A backup is not complete until restoration into a separate test database has been verified. Never rely solely on a free-tier database provider's internal retention without an independent off-provider copy.

## 1. Automated / Manual Logical Backup (`pg_dump`)

Export a compressed custom-format dump (`-Fc`) from PostgreSQL:

```bash
export PGSSLMODE=require
pg_dump "$PRODUCTION_DATABASE_URL" \
  --format=custom \
  --no-owner \
  --no-privileges \
  --file="fbms_backup_$(date -u +%Y%m%d_%H%M%S).dump"
```

Store copies in **at least one independent off-provider location** (for example, encrypted cloud object storage such as Cloudflare R2 / Backblaze B2 / S3, plus a periodic local encrypted archive).

## 2. Verification Restore Test (Into a Separate Test Database)

Never test a restore directly against the live production database. Always restore into a clean test database first:

```bash
createdb fbms_restore_test
pg_restore \
  --dbname="postgresql://user:pass@localhost:5432/fbms_restore_test" \
  --clean \
  --if-exists \
  --no-owner \
  --no-privileges \
  fbms_backup_YYYYMMDD_HHMMSS.dump
```

Verify critical record counts and financial integrity:

```sql
SELECT count(*) AS users FROM users;
SELECT count(*) AS sales, COALESCE(SUM(total_amount), 0) AS total_sales FROM sales WHERE status = 'ACTIVE';
SELECT direction, COALESCE(SUM(amount), 0) AS total FROM cash_transactions WHERE status = 'POSTED' GROUP BY direction;
SELECT closing_date, closing_working_capital FROM daily_cash_closings ORDER BY closing_date DESC LIMIT 5;
```

## 3. Production Recovery Procedure

1. Put the backend service into maintenance mode (stop incoming writes).
2. Capture a pre-recovery snapshot of the current database if accessible.
3. Restore the verified backup archive into the target production PostgreSQL instance using `pg_restore`.
4. Run `npm --prefix backend run migration:show` to confirm schema alignment.
5. Restart the backend service and verify `/api/v1/health/ready`, login, recent sales, and the shared cash balance.
