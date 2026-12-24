// Script externe (et non en ligne) pour respecter la politique de sécurité du site (CSP).
document.getElementById('retry')?.addEventListener('click', () => location.reload());
window.addEventListener('online', () => location.reload());
