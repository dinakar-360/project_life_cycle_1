# Setting up the Cycle 360 server PC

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

Point the backups at the NAS: `ln -s /mnt/nas/backups backups` (create the folder on the NAS first).

## 5. Start it

```sh
docker compose --profile full up -d --build
docker compose ps
```

All four services (`db`, `app`, `caddy`, `backup`) should show **running** or **healthy** within a minute. The app sets up the database by itself on start.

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

## Everyday care

| Task | Command |
|---|---|
| Update to the latest version | `git pull && docker compose --profile full up -d --build` |
| See what's running | `docker compose ps` |
| Read the app log | `docker compose logs --tail 100 app` |
| Restart | `docker compose restart app` |
| Backups | Nightly at 11:30 PM into `backups/`, kept 30 days |
| Check the NAS is reachable | `docker compose exec app ls /nas` (should list the year folders) |

If the NAS drops off the network, uploads fail with a clear message and nothing is lost; run `sudo mount -a` and then `docker compose restart app`. Previews for files uploaded while the app was down are made again on start.

### Restore a backup

```sh
docker compose stop app
docker compose exec -T db pg_restore -U cycle360 -d cycle360 --clean --if-exists < backups/cycle360-YYYY-MM-DD.dump
docker compose start app
```

Test a restore once a month on a spare PC: a backup is only good if it restores.
