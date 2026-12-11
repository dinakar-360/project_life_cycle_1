const $ = (id) => document.getElementById(id);
const api = window.cycle360Local;
async function render() {
  const s = await api.getSettings();
  $('nashelp').textContent = s.platform === 'win32'
    ? 'Pick the studio Jobs folder on the NAS, e.g. Z:\\Jobs (map the NAS share as a drive first).'
    : 'Pick the studio Jobs folder on the NAS, e.g. /Volumes/Studio/Jobs (connect to the share in Finder first).';
  $('nas').textContent = s.nasBase || 'Not set';
  const st = $('nasstatus');
  if (!s.nasBase) { st.className = 'small muted'; st.textContent = 'Until this is set, Open in NAS copies the folder path instead.'; }
  else if (s.nasOk) { st.className = 'small ok'; st.textContent = '✓ Found the studio share. Open in NAS will work.'; }
  else if (s.nasExists) { st.className = 'small err'; st.textContent = 'This folder is not the studio Jobs folder (no .cycle360-nas file inside). Pick the folder the Admin set up.'; }
  else { st.className = 'small err'; st.textContent = 'This folder is not reachable now. Is the NAS connected?'; }
  $('login').checked = s.startAtLogin;
  $('server').textContent = s.server || 'Not connected';
  $('fp').textContent = s.fingerprint || 'public certificate';
  $('ver').textContent = s.version;
}
$('choose').addEventListener('click', async () => { await api.chooseNas(); await render(); });
$('login').addEventListener('change', (e) => api.setStartAtLogin(e.target.checked));
$('change').addEventListener('click', () => { if (confirm('Disconnect from this server and connect to another?')) api.changeServer(); });
render();
