const $ = (id) => document.getElementById(id);
const api = window.cycle360Local;
$('addr').focus();
$('f').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('err').hidden = true; $('trust').hidden = true; $('go').disabled = true; $('go').textContent = 'Connecting…';
  const r = await api.connect($('addr').value);
  $('go').disabled = false; $('go').textContent = 'Connect';
  if (r.error) { $('err').textContent = r.error; $('err').hidden = false; return; }
  if (r.trusted) { await api.trust(); return; }
  $('fp').textContent = r.fingerprint; $('trust').hidden = false; $('yes').focus();
});
$('yes').addEventListener('click', async () => { $('yes').disabled = true; await api.trust(); });
$('no').addEventListener('click', () => { $('trust').hidden = true; $('addr').focus(); });
