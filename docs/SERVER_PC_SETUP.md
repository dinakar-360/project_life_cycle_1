# Setting up the Cycle 360 server PC

> **Decided 2026-12-11: Cycle 360 runs on the Synology NAS (DS425+) instead. Follow `docs/NAS_SETUP.md`.** This guide is kept as the alternative if a separate server PC is ever needed. In `.env`, set `APP_UID=1000`, `APP_GID=1000`, `HTTP_PORT=80`, `HTTPS_PORT=443` and `BACKUP_PATH=/mnt/nas/backups`.

About an hour, once. You need: the server PC (any mini-PC with 8 GB RAM and an SSD), a USB stick, the office network, and someone with the NAS admin password.

## 1. Install Ubuntu

1. Download **Ubuntu Server 24.04 LTS** and write it to the USB stick (balenaEtcher or Rufus).
2. Boot the PC from the stick and install. Choose:
   - **Install OpenSSH server**: yes.
   - A user name, for example `studio`, and a strong password. Write it in the studio password book.
3. In the router, give the PC a **fixed IP address** (DHCP reservation), for example `192.168.1.20`.
4. Set the BIOS to **power on after power loss**, so the PC comes back after a power cut.

From here on, work from any office laptop: `ssh studio@192.168.1.20`.

## 2. Install Docker and Git

```sh
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER && newgrp docker
sudo apt install -y git cifs-utils
```

## 3. Connect the NAS

Cycle 360 keeps every job's files on the NAS (`Jobs/Year/Month/Client/Employee/DD-Job`, with `01-Brief`, `02-Working`, `03-Versions`, `04-Approved` inside) and writes nightly database backups there.

1. On the NAS, create a user `cycle360` with read/write access to one shared folder, for example `Cycle360`.
2. On the server PC:

```sh
sudo mkdir -p /mnt/nas
sudo tee /root/.nas-credentials >/dev/null <<'EOF'
username=cycle360
password=THE_NAS_PASSWORD
EOF
sudo chmod 600 /root/.nas-credentials
echo '//NAS_IP/Cycle360 /mnt/nas cifs credentials=/root/.nas-credentials,uid=1000,gid=1000,vers=3.0,_netdev,nofail 0 0' | sudo tee -a /etc/fstab
sudo mount -a && ls /mnt/nas
mkdir -p /mnt/nas/Jobs /mnt/nas/backups
touch /mnt/nas/Jobs/.cycle360-nas
```

The `.cycle360-nas` file tells Cycle 360 the share is really connected: without it, uploads are refused instead of filling the server PC's own disk. `uid=1000` matters: the app runs as user 1000 inside its container and must be able to write to the share. Staff open the same folders from their PCs as `\\NAS_IP\Cycle360\Jobs`.

Replace `NAS_IP` and `THE_NAS_PASSWORD`. If `vers=3.0` fails on an older NAS, try `vers=2.1`.

## 4. Get Cycle 360 and set the secrets

```sh
git clone https://github.com/dinakar-360/project_life_cycle_1.git cycle360
cd cycle360
cp .env.example .env
nano .env
```

In `.env`:

- `DB_PASSWORD`: a long random password. Make one with `openssl rand -base64 24`. Keep it in the password book.
- `SITE_ADDRESS`: the address people will type, for example `cycle360.lan` or `192.168.1.20`.
- `NAS_PATH`: leave as `/mnt/nas/Jobs` unless you mounted the NAS elsewhere.
- `UPLOAD_MAX_MB`: largest single upload, 2048 (2 GB) by default.

Point the backups at the NAS: set `BACKUP_PATH=/mnt/nas/backups` in `.env` (create the folder on the NAS first).

## 5. Start it

```sh
docker compose --profile full up -d --build
docker compose ps
```

All four services (`db`, `app`, `caddy`, `backup`) should show **running** or **healthy** within a minute. The app sets up the database by itself on start.

Copy Caddy's public root certificate where the app can read it (the System page and the desktop app need it; Caddy keeps its own copy readable only by itself):

```sh
mkdir -p certs
docker compose cp caddy:/data/caddy/pki/authorities/local/root.crt certs/root.crt && chmod 644 certs/root.crt
```

Base data (job types, studio hours):

```sh
docker compose exec -e SEED_DEMO=false app node dist/seed.js
```

## 6. Create the first Super Admin

```sh
docker compose exec app node dist/create-admin.js "Your Name" you@360bc.in
```

It prints a **one-time password** once. Open `https://SITE_ADDRESS` in a browser, sign in with it, and set your own password. Then add the team from **Team → Add person**.

The browser will warn about the certificate the first time, because Caddy makes its own certificate for the office network. To stop the warning on each PC, install Caddy's root certificate (`docker compose cp caddy:/data/caddy/pki/authorities/local/root.crt .`) as a trusted root once.

## 7. Working from outside the office (Tailscale)

1. Make a free Tailscale account for the studio.
2. On the server PC: `curl -fsSL https://tailscale.com/install.sh | sh && sudo tailscale up --advertise-routes=192.168.1.0/24`
3. In the Tailscale admin page, approve the route.
4. Install Tailscale on each laptop that needs remote access, signed in to the studio account.

Cycle 360 is then reachable from home at the same address, and is never exposed to the open internet.

## 8. Desktop app (Windows and Mac)

1. Build the installers (see `desktop/README.md`): on a Windows PC `npm run dist:win` in `desktop/`, and on a Mac `npm run dist:mac`. Or run GitHub → Actions → **Desktop installers** and download both results.
2. Copy everything from `desktop/release/` (the `.exe`, `.dmg`, `.zip`, `.blockmap` and `latest*.yml` files) into `downloads/` on the server PC.
3. Super Admin → **System** now shows the two download buttons and the **server security code**.
4. On each PC: install, open Cycle 360, type the server address, and check the security code shown matches the System page before pressing **Trust and continue**.
5. In the app's **Settings** (tray menu), choose the NAS Jobs folder on that PC (e.g. `Z:\Jobs` or `/Volumes/Studio/Jobs`) so **Open in NAS** works.

The installers are not signed yet: Windows shows "Windows protected your PC" → **More info → Run anyway** once; on a Mac, open it once from **System Settings → Privacy & Security → Open Anyway**.

Updates: put a newer version's files in `downloads/`. Windows apps download it within an hour and show **Restart now**; Mac apps show **Download** for the new `.dmg` (unsigned Mac apps cannot replace themselves).

## 9. Health, backups and the restore test

- The app checks the database, NAS, server disk, last night's backup and the weekly restore test every 5 minutes. **System** (Super Admin) shows the results; when one starts failing, Super Admins get a bell notification and a desktop pop-up, and another when it is OK again.
- If the whole app is down, nothing inside it can send an alert: Docker restarts it automatically, and the desktop app shows "Can't reach the studio server".
- Restore test: Sundays at 2 AM the backup container restores the newest dump into a throwaway database and counts the rows. Run it by hand any time: `docker compose exec backup sh /restore-test.sh`.
- Backups are only on the NAS for now (no off-site copy). The System page keeps reminding you.

## 10. Test copy and updating

A second copy runs beside the real one with its own database and a test NAS folder, at `https://SITE_ADDRESS:8443`:

```sh
cp .env .env.staging          # then change DB_PASSWORD and set NAS_PATH=/mnt/nas/Jobs-test
mkdir -p backups-test /mnt/nas/Jobs-test && touch /mnt/nas/Jobs-test/.cycle360-nas
docker compose -p cycle360-test --env-file .env.staging -f docker-compose.yml -f deploy/staging.yml --profile full up -d --build
```

Update the test copy first, try it, then the real one:

```sh
sh deploy/update.sh --staging
sh deploy/update.sh
```

The script backs up the database, keeps the running version, pulls and starts the new one, and waits for it to report healthy. If it doesn't, it starts the previous version again and prints the command to restore the database backup it took.

## Everyday care

| Task | Command |
|---|---|
| Update to the latest version | `sh deploy/update.sh` (test copy first: `--staging`; section 10) |
| See what's running | `docker compose ps` |
| Read the app log | `docker compose logs --tail 100 app` |
| Restart | `docker compose restart app` |
| Backups | Nightly at 11:30 PM into `backups/`, kept 30 days; restore test Sundays 2 AM |
| Health | Super Admin → **System** |
| Check the NAS is reachable | `docker compose exec app ls /nas` (should list the year folders) |

If the NAS drops off the network, uploads fail with a clear message and nothing is lost; run `sudo mount -a` and then `docker compose restart app`. Previews for files uploaded while the app was down are made again on start.

### Restore a backup

```sh
docker compose stop app
docker compose exec -T db pg_restore -U cycle360 -d cycle360 --clean --if-exists < backups/cycle360-YYYY-MM-DD.dump
docker compose start app
```

The weekly restore test (section 9) proves the dumps restore. Once in a while, also try a full restore on a spare PC.
