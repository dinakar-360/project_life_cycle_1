# Production requirements: assessment of the 107-item checklist for Cycle 360

Source: `Vibe_Coding_Checklist.pdf`. Context: an internal app with about 10–30 users, one office NAS, no public internet exposure (access over VPN).
Legend: **Yes** = built in · **Later** = by go-live (phase 7) · **No** = skipped, with the reason.

## Security, auth, access (all Yes; this is where the risk is)
| Items | Decision |
|---|---|
| 005 Authentication, 006 Authorization, 096 RBAC, 034 Least privilege, 089 IDOR, 097 Row-level checks | **Yes**: roles + "can this user see this job" checked on every API call |
| 007/039 Input + server validation, 088 Mass assignment | **Yes**: Zod schemas on every endpoint; only listed fields are accepted |
| 030 SQL injection | **Yes**: Prisma parameterised queries only |
| 031 XSS, 081 CSP, 082 Security headers, 083 Clickjacking | **Yes**: React escaping + helmet headers |
| 032 CSRF, 100 Cookie flags, 028 Sessions, 099 Expiry/refresh | **Yes**: HttpOnly + Secure + SameSite=strict cookies, idle timeout |
| 090 Brute force, 091 Lockout, 002 Rate limiting | **Yes** |
| 105 Hashing, 106 Salting | **Yes**: Argon2id |
| 029 2FA | **Yes, optional** (TOTP) for Super Admin / Admin |
| 092 Password reset | **Yes**: by Super Admin in v1 (no email server needed) |
| 040 File upload security, 086 Path traversal, 087 Command injection | **Yes**: type/size checks, server-built NAS paths only |
| 084 SSRF, 085 Open redirects | **Yes**: no user-supplied URLs are fetched; no redirects |
| 102 Audit logs | **Yes** |
| 003 Env vars, 004 Secrets, 101 Secret rotation | **Yes**: `.env` never committed; rotation documented |
| 027/104 HTTPS / encryption in transit | **Yes**: HTTPS inside the LAN + VPN encryption |
| 103 Encryption at rest | **Later**: NAS volume encryption + encrypted off-site backups (off-site copy deferred by decision, Phase 7) |
| 033 Dependency vulnerabilities | **Yes**: `npm audit` + Dependabot on GitHub |
| 093 Magic links, 094 Passkeys, 095 SSO, 098 API keys | **No**: password + optional 2FA is enough for an internal team |
| 107 Penetration testing | **Yes** (Phase 7): self-check in `docs/SECURITY_CHECK.md`; ZAP scan on the test copy at go-live |
| 074 Data privacy | **Yes**: personal stats visible only to the person + management |

## Data
| Items | Decision |
|---|---|
| 011 Indexing, 012 Migrations, 037 Normalisation, 036 Connection pooling | **Yes** (Prisma) |
| 038 Soft deletes | **Yes**: nothing is erased, only archived/cancelled |
| 013 Backups, 073 Disaster recovery | **Yes**: nightly dump + off-site copy + a tested restore |
| 035 Race conditions, 069 Concurrency, 020 Idempotency | **Yes**: two Admins approving the same job → only the first counts |
| 067 Time zones, 068 Encoding | **Yes**: stored as UTC, shown in Asia/Kolkata; UTF-8 for Tamil/English text |
| 045 Read replicas | **No**: data volume is tiny |

## API, reliability, ops
| Items | Decision |
|---|---|
| 008 HTTP codes, 009 Error handling, 018 Timeouts, 019 Backoff | **Yes** |
| 016 Logging, 052 Structured logs, 053 Error tracking, 048 Health checks, 049 Graceful shutdown | **Yes** (pino logs, `/health`) |
| 017 Monitoring, 050 Alerting, 054 Uptime | **Yes** (Phase 7): health checks every 5 min, System page, bell + pop-up alerts to Super Admin, Docker restarts |
| 042 Background jobs, 043 Cron jobs | **Yes**: reminders, daily summary, stats, backups |
| 024 Docker, 025 CI/CD, 058 Code review, 059 Branching, 060 SemVer | **Yes**: GitHub Actions builds + tests; `main` + feature branches |
| 056 Staging | **Yes** (Phase 7): test copy on the server PC (`deploy/staging.yml`), `deploy/update.sh` with roll-back |
| 061 API versioning, 062 API docs | **Yes**: `/api/v1`, OpenAPI docs generated |
| 010/063 Tests | **Yes**: unit (rules: deadlines, ratings), integration (API), a few end-to-end (approval flow) |
| 022 Reverse proxy | **Yes**: Caddy in front for HTTPS |
| 001 Load balancing, 023 API gateway, 026 Message queues, 021 Circuit breakers, 046 Scaling, 047 Stateless, 051 Tracing, 015 CDN, 057 IaC, 064 Load testing, 072 Cost monitoring | **No**: one server for about 30 users doesn't need them; revisit if the app is used outside the studio |
| 014 Caching, 044 Invalidation | **Later**: only for stats if they get slow |
| 041 Webhooks, 055 Feature flags | **No** in v1 (WhatsApp alerts would need webhooks later) |

## Frontend and maintenance
| Items | Decision |
|---|---|
| 075 Accessibility | **Yes**: the design system already sets contrast + focus rings |
| 076 Responsive | **Yes**: desktop first; works on a phone for approvals |
| 077 Performance budgets, 071 Memory leaks, 066 Profiling | **Yes**: image previews resized; a year of data checked in Phase 7 (all screens < 200 ms) |
| 065, 070, 078, 079, 080 | Normal engineering practice |
