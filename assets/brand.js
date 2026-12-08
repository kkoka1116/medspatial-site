/* One place to set the names. Change these strings to rebrand every page. */
window.BRAND = { house: 'Innerform', research: 'Inner Research', labs: 'Inner Labs', studio: 'Inner Studio' };
(function () {
  const apply = () => document.querySelectorAll('[data-b]').forEach(e => { const v = BRAND[e.dataset.b]; if (v) e.textContent = v; });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', apply); else apply();
})();
