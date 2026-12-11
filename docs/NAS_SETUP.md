# Setting up Cycle 360 on the Synology NAS (BC-NAS, DS425+)

Cycle 360 runs on the NAS itself in Docker (Synology **Container Manager**). Job files stay in a shared folder on the same NAS, so there is no extra server PC. Expect about an hour, once. The first build takes 10–20 minutes of that.

You need the DSM admin account, a Windows PC on the office network, and this guide. Replace `192.168.100.250` below with the NAS's real address.

---

## 1. Prepare the NAS (in DSM, the NAS's web page)

1. **Memory.** Go to **Control Panel → Info Center → General → Physical memory**. The DS425+ comes with 2 GB; Cycle 360 needs the NAS at **6 GB** (add one 4 GB DDR4 SO-DIMM). Do this first: with 2 GB the NAS will slow down for everyone.
2. **DSM up to date.** **Control Panel → Update & Restore**.
3. **Fixed address.** **Control Panel → Network → Network Interface → LAN → Edit → IPv4 → Use manual configuration**. Keep the current address (e.g. `192.168.100.250`), subnet and gateway. A DHCP reservation in the router works too.
4. **Comes back after a power cut.** **Control Panel → Hardware & Power → General → Restart automatically when power supply issue is fixed**.
5. **Install packages.** In **Package Center**, install **Container Manager** and **Git Server**. Git Server only provides the `git` command; nobody uses it as a server.

## 2. A shared folder and a user for Cycle 360

1. **Control Panel → Shared Folder → Create**:
   - Name: `Cycle360`, on Volume 1.
   - Recycle Bin: your choice.
   - **Enable data checksum**: yes (Btrfs).
2. **Control Panel → User & Group → Create**:
   - Name `cycle360`, with a long random password (it is never typed again; keep it in the password book).
   - Group: `users` only.
   - Shared folder permissions: **Cycle360 = Read/Write**, everything else No access.
   - Applications: deny all.
3. Give the studio staff **Read/Write** on `Cycle360` too, so they can open job files from their PCs.
4. **Snapshots (strongly recommended).** Install **Snapshot Replication**, then go to **Snapshots → Cycle360 → Settings**:
   - Schedule: hourly during studio hours plus one daily.
   - Keep 30 days.
   - Tick **immutable snapshots** (7 days) if your DSM offers it.

   This is your protection against deleted files and ransomware while there is no off-site copy.

## 3. Get Cycle 360 onto the NAS (SSH)

1. **Control Panel → Terminal & SNMP → Enable SSH service** (port 22).
2. On the Windows PC, open PowerShell: `ssh YOUR_DSM_ADMIN@192.168.100.250`
3. On the NAS:

```sh
sudo -i                                   # the DSM admin password again
id cycle360                               # note uid= (e.g. 1027) and gid= (users = 100)
mkdir -p /volume1/Cycle360/Jobs /volume1/Cycle360/backups
touch /volume1/Cycle360/Jobs/.cycle360-nas
chown -R cycle360:users /volume1/Cycle360/Jobs
cd /volume1/docker                        # created by Container Manager
git clone https://github.com/dinakar-360/project_life_cycle_1.git cycle360
cd cycle360
docker compose version                    # tell Claude the number it prints
```

If the GitHub repository is private, `git clone` asks for a user name and a **token** instead of a password: GitHub → Settings → Developer settings → Fine-grained token, read-only, this repository only.

The `.cycle360-nas` file tells Cycle 360 the Jobs folder is the real one. Without it, uploads are refused.

## 4. Settings

```sh
cp .env.example .env
openssl rand -base64 24                   # copy this: it becomes DB_PASSWORD
vi .env                                   # i = edit, Esc then :wq = save and quit
```

Set in `.env`:

| Setting | Value |
|---|---|
| `DB_PASSWORD` | the random text from `openssl` (keep it in the password book) |
| `SITE_ADDRESS` | `192.168.100.250` (the NAS address, no `https://`, no port) |
| `NAS_PATH` | `/volume1/Cycle360/Jobs` |
| `BACKUP_PATH` | `/volume1/Cycle360/backups` |
| `HTTP_PORT` / `HTTPS_PORT` | `8080` / `8443` (DSM keeps 80/443 for itself) |
| `APP_UID` / `APP_GID` | the uid and gid from `id cycle360` |

## 5. Start it

```sh
mkdir -p certs downloads
docker compose --profile full up -d --build      # first time: 10–20 minutes
docker compose ps                                # db, app, caddy, backup: running / healthy
curl -sk https://localhost:8443/api/v1/health    # {"ok":true,...}
```

Copy Caddy's **public** root certificate where the app can read it. This file is public; the matching private key stays inside Caddy.

```sh
docker compose cp caddy:/data/caddy/pki/authorities/local/root.crt certs/root.crt
chmod 644 certs/root.crt
```

Base data (job types, studio hours) and the first Super Admin:

```sh
docker compose exec -e SEED_DEMO=false app node dist/seed.js
docker compose exec app node dist/create-admin.js "Your Name" you@360bc.in
```

It prints a **one-time password** once. Open `https://192.168.100.250:8443` in a browser and sign in. The browser warns about the certificate the first time; that is expected. Then set your own password and add the team in **Team → Add person**.

If DSM's firewall is on (**Control Panel → Security → Firewall**), allow port **8443** from the office network.

## 6. Staff PCs

- **Files:** in File Explorer, **This PC → Map network drive** → `Z:` → `\\BC-NAS\Cycle360` (or `\\192.168.100.250\Cycle360`).
- **Desktop app:** put the installers in `/volume1/docker/cycle360/downloads/` (File Station: `docker → cycle360 → downloads`, upload). Then on each PC:
  1. Install from **System** in Cycle 360.
  2. Type `192.168.100.250:8443` on the connect screen.
  3. Check the security code matches **System**, then trust it.
  4. In the app's **Settings**, choose `Z:\Jobs`.
- **From home:** install **Tailscale** from Package Center on the NAS. Laptops use Tailscale and the same address.

## 7. Everyday care

| Task | How |
|---|---|
| Health, backups, restore test | Cycle 360 → **System** (Super Admin) |
| Update to a new version | SSH, `sudo -i`, `cd /volume1/docker/cycle360 && sh deploy/update.sh` |
| See what's running | `docker compose ps` (or Container Manager → Container) |
| App log | `docker compose logs --tail 100 app` |
| Restart | `docker compose restart app` |
| Run the restore test now | `docker compose exec backup sh /restore-test.sh` |

The nightly database backup runs at 11:30 PM into `Cycle360/backups` (kept 30 days). The restore test runs Sundays at 2 AM. Snapshots protect the job files.

**Restore the database from a backup:**

```sh
docker compose stop app
docker compose exec -T db pg_restore -U cycle360 -d cycle360 --clean --if-exists < /volume1/Cycle360/backups/cycle360-YYYY-MM-DD.dump
docker compose start app
```

**Test copy** (optional, for trying updates first). See `deploy/staging.yml`:
- copy `.env` to `.env.staging`
- give it another `DB_PASSWORD`
- set `HTTP_PORT=9080` and `HTTPS_PORT=9443`
- point `NAS_PATH` and `BACKUP_PATH` at `Jobs-test` and `backups-test`

It needs `docker compose` 2.24 or newer.
