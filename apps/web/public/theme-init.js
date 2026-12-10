// Apply the saved theme before first paint so there is no flash. (External file: the CSP blocks inline scripts.)
(function () {
  var t = localStorage.getItem('cycle360.theme');
  if (t !== 'light' && t !== 'dark') t = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.dataset.theme = t;
})();
