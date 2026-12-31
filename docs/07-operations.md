# Operations and Deployment

## 1. Environments

- **Local:** developer-owned database and sandbox adapters; fake SMS only in local/test.
- **Test/CI:** isolated ephemeral database, deterministic fixtures, no real customer data or live payment credentials.
- **Staging:** production-like configuration with sandbox integrations and synthetic data.
- **Production:** managed runtime, managed PostgreSQL, private object storage, secret manager, domain/TLS, backups, monitoring.

Environment configuration is validated at startup. Missing required production configuration fails deployment/readiness rather than silently disabling security or integrations.

## 2. Deployment shape

Deploy the Next.js application and PostgreSQL independently. Use a platform-managed database with automated backups, point-in-time recovery if available, private network access, and TLS. Use private object storage for images and exports. Keep background job processing restartable and idempotent.

Database migrations run as a controlled release step before compatible application rollout. Use expand/migrate/contract for breaking schema changes. Keep previous application version deployable during rollback where schema compatibility permits.

## 3. Configuration inventory

Production must explicitly configure and validate:
- Database URL and TLS policy.
- Session signing/encryption secret and cookie domain/security settings.
- Public application/storefront origin and allowed origins.
- Object storage credentials/bucket and lifecycle policies.
- SMS verification provider, sender identity, timeout, and rate limits.
- Email provider only if enabled.
- Error/metrics/tracing destinations and redaction rules.
- Backup schedule, retention, alert destination, and restore owner.
- Tax/payment/shop settings are shop-level data, not global environment secrets.
- Payment gateway credentials/webhooks only after a separately approved integration.

No sample/default credentials are valid in production. Secrets rotate with a documented procedure.

## 4. Backups and recovery

- Automated encrypted database backups at least daily; enable point-in-time recovery where supported.
- Object storage versioning/backup for product images and required export artifacts.
- **Initial recovery targets:** RPO 24 hours, RTO 8 hours.
- Alert on failed backup, missing backup, or restore failure.
- Perform a restore drill before pilot launch and at least quarterly thereafter.
- A drill records date, operator, restore point, recovered data checks, measured RPO/RTO, and remediation.
- Backup retention period is selected to meet provider cost and applicable legal requirements before production.

## 5. Monitoring and alerts

Monitor:
- HTTP availability, latency, error rate, and rate-limit spikes.
- Database saturation, connection pool, slow queries, storage, and failed migrations.
- Sale completion failures, idempotency conflicts, stock projection mismatches, and queue age.
- SMS delivery/verification failures and public endpoint abuse.
- Export/import job failures and storage lifecycle failures.
- Backup completion, age, and restore readiness.

Alerts must identify an actionable owner and runbook. Do not include secrets or unnecessary customer data in alert payloads.

## 6. Logging and support

Structured logs include timestamp, severity, environment, request ID, route, outcome, duration, and safe actor/shop identifiers. Exclude credentials, OTPs, session cookies, full addresses, and payment secrets. Use access-controlled audit logs for shop-visible actions, distinct from operational logs.

Support staff access to a shop is disabled by default. Any approved support access is time-bound, least-privileged, disclosed where required, and audited.

## 7. Operational runbooks required before pilot

1. Database backup failure and restore.
2. Failed/slow database migration.
3. Payment provider outage or false confirmation report.
4. SMS/OTP delivery outage.
5. Stock projection reconciliation.
6. Stuck import/export or outbox job.
7. Suspected account takeover / lost device.
8. Tenant isolation or data exposure incident.
9. Offline sale sync conflict and recovery.
10. Customer data export and account closure request.

## 8. Release procedure

1. Review changes, tests, migration plan, security impact, and release notes.
2. Deploy compatible migration; verify health and migration status.
3. Deploy application to staging; run smoke suite and integration checks.
4. Confirm backup age, alerts, provider sandbox, and rollback path.
5. Deploy production progressively; monitor errors, latency, sale success, and queue health.
6. Roll back application if needed; use forward migration unless rollback is explicitly safe.
7. Record deployment version, operator, time, outcome, and follow-up actions.

## 9. Service targets

Initial pilot targets are 99.5% monthly availability, RPO 24 hours, RTO 8 hours. These are service objectives, not a contractual guarantee until measured and operationally supported. Revisit after three months of production telemetry.
