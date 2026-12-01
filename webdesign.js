/* =============================================================
   webdesign.js – Alcedo Media
   Schlankes Script nur für webdesign.html.

   Warum nicht JSFIle.js? Das erwartet auf jeder Seite das
   YouTube-Modal und die Bild-Lightbox im HTML. Die Webdesign-Seite
   braucht beides nicht (Referenzen verlinken direkt auf die
   echten Websites), daher hier nur, was die Seite wirklich nutzt:
   1. Hamburger-Menü (identisch zur Startseite)
   2. Navbar-Schriftzug beim Scrollen einblenden
   ============================================================= */

document.addEventListener('DOMContentLoaded', () => {

  /* ── 1. Hamburger-Menü ────────────────────────────────── */

  const hamburger   = document.getElementById('hamburger');
  const nav         = document.getElementById('nav');
  const menuOverlay = document.getElementById('menuOverlay');

  if (hamburger && nav) {
    const setMenu = (open) => {
      hamburger.classList.toggle('open', open);
      nav.classList.toggle('open', open);
      document.body.classList.toggle('menu-open', open);
      hamburger.setAttribute('aria-expanded', String(open));
    };

    hamburger.addEventListener('click', () => setMenu(!nav.classList.contains('open')));

    if (menuOverlay) menuOverlay.addEventListener('click', () => setMenu(false));
    nav.querySelectorAll('a').forEach(link => link.addEventListener('click', () => setMenu(false)));

    // Esc schließt das Menü (wie in JSFIle.js)
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && nav.classList.contains('open')) {
        setMenu(false);
        hamburger.focus();
      }
    });
  }

  /* ── 2. Navbar-Schriftzug beim Scrollen ───────────────── */

  const topbar = document.querySelector('.topbar');

  if (topbar) {
    const updateTopbar = () => {
      topbar.classList.toggle('scrolled', window.scrollY > 300);
    };
    window.addEventListener('scroll', updateTopbar, { passive: true });
    updateTopbar();
  }

});