const $ = (id) => document.getElementById(id);
const q = new URLSearchParams(location.search);
if (q.get('reason') === 'certificate') {
  $('title').textContent = 'Security check failed';
  $('msg').textContent = "The server's security certificate does not match the one this computer trusted. Don't continue; tell your Admin. If the server was really replaced, use Settings → Change server.";
} else {
  $('msg').textContent = 'Check you are on the office network or Tailscale is on. Cycle 360 keeps trying when you press Try again.';
}
$('detail').textContent = q.get('detail') || '';
$('retry').addEventListener('click', () => window.cycle360Local.retry(q.get('url') || ''));
$('settings').addEventListener('click', () => window.cycle360Local.openSettings());
