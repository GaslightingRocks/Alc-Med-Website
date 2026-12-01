/* =============================================================
   main.js – Alcedo Media
   Struktur:
   1.  Galerie-Video: Hover Play/Pause
   2.  YouTube-Modal: Öffnen & Schließen
   3.  Bild-Lightbox: Öffnen & Schließen
   4.  Kontaktformular
   5.  Hamburger-Menü: Toggle
   6.  Referenzen-Seite: Projekte aus Datenliste rendern

   Tastatur: Kacheln sind per Tab erreichbar (Enter/Leertaste öffnet),
   Esc schließt Menü/Video/Bild, ←/→ blättern in der Lightbox.
   ============================================================= */

document.addEventListener('DOMContentLoaded', () => {
  /* ── 0. Bilder-Schutz ─────────────────────────────────── */

  // Rechtsklick-Menü nur auf Bildern/Videos/Galerie unterbinden
  // (der Rest der Seite behält sein normales Kontextmenü).
  document.addEventListener('contextmenu', (e) => {
    if (e.target.closest('img, video, .gallery-item-wrapper, .lightbox-content, .about-img-wrapper, .gallery-logo')) {
      e.preventDefault();
    }
  });

  // Bilder nicht per Drag & Drop auf den Desktop ziehen lassen
  document.addEventListener('dragstart', (e) => {
    if (e.target.tagName === 'IMG') e.preventDefault();
  });
  
  /* ── 1. Galerie-Video Hover ───────────────────────────── */

  document.querySelectorAll('.gallery-item-wrapper').forEach(wrapper => {
    const video = wrapper.querySelector('video');
    if (!video) return;

    wrapper.addEventListener('mouseenter', () => video.play());
    wrapper.addEventListener('mouseleave', () => {
      video.pause();
      video.currentTime = 0;
    });
  });


  /* ── Hilfsfunktionen: Overlays mit Animation schließen ────
     Fügt kurz die Klasse ".closing" hinzu (spielt die Ausblend-
     Animation aus 08-modal-lightbox.css ab) und versteckt das
     Overlay erst danach wirklich.
     CLOSE_DURATION muss zur Animationsdauer im CSS passen.
  ───────────────────────────────────────────────────────── */

  const CLOSE_DURATION =
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 200;
  const closeTimers = new WeakMap();

  function animateClose(el, onHidden) {
    if (el.classList.contains('closing')) return; // läuft schon
    el.classList.add('closing');
    const timer = setTimeout(() => {
      el.classList.remove('closing');
      closeTimers.delete(el);
      onHidden();
    }, CLOSE_DURATION);
    closeTimers.set(el, timer);
  }

  // Falls während des Ausblendens sofort wieder geöffnet wird
  function cancelClose(el) {
    clearTimeout(closeTimers.get(el));
    closeTimers.delete(el);
    el.classList.remove('closing');
  }

  // Merkt sich, welches Element vor dem Öffnen eines Overlays den Fokus
  // hatte, und gibt ihn beim Schließen zurück (wichtig für Tastatur-Nutzer).
  let lastFocused = null;
  function rememberFocus() { lastFocused = document.activeElement; }
  function restoreFocus() {
    if (lastFocused && document.contains(lastFocused)) lastFocused.focus({ preventScroll: true });
    lastFocused = null;
  }

// Wandelt URLs (http/https) im Text automatisch in klickbare Links um
  function renderCaptionWithLinks(element, text) {
    element.textContent = '';
    if (!text) return;

    // split() mit Capture-Gruppe liefert abwechselnd Text und URL:
    // gerade Indizes = Text, ungerade Indizes = URL.
    text.split(/(https?:\/\/[^\s]+)/).forEach((part, i) => {
      if (part === '') return;
      if (i % 2 === 1) {
        const link = document.createElement('a');
        link.href = part;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = 'DICKMANN LEDER'; // Alternativ z.B. 'Zur Website' schreiben
        element.appendChild(link);
      } else {
        element.appendChild(document.createTextNode(part));
      }
    });
  }


  /* ── 2. YouTube Modal ─────────────────────────────────── */

  const youtubeModal   = document.getElementById('youtube-modal');
  const youtubeIframe  = document.getElementById('youtube-iframe');
  const youtubeClose   = document.querySelector('.close-btn');
  const consentBox     = document.getElementById('youtube-consent');
  const consentBtn     = document.getElementById('youtube-consent-btn');
  const youtubeCaption = document.getElementById('youtube-caption');

  let currentVideoId = null;

  // Event-Delegation statt Einzel-Listener: funktioniert auch für
  // .youtube-link-Elemente, die erst später dynamisch eingefügt werden
  // (z.B. auf referenzen.html über renderReferenzen()).
  document.addEventListener('click', (e) => {
    const link = e.target.closest('.youtube-link');
    if (!link) return;
    e.preventDefault();

    currentVideoId = link.getAttribute('data-youtube');
    const caption = link.getAttribute('data-caption') || '';

    rememberFocus();
    cancelClose(youtubeModal);
    youtubeCaption.textContent = caption;
    youtubeModal.style.display = 'flex';
    consentBox.style.display = 'flex';
    youtubeIframe.src = '';
    youtubeClose.focus({ preventScroll: true });
  });

  consentBtn.addEventListener('click', () => {
    // data-youtube enthält teils noch den Teilen-Parameter ("ID?si=…").
    // Würde man daran "?autoplay=1" hängen, stünde ein zweites "?" in der
    // URL und YouTube ignorierte das Autoplay. Darum nur die reine ID nehmen.
    const videoId = String(currentVideoId || '').split('?')[0];
    if (!videoId) return;
    youtubeIframe.src =
      `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?autoplay=1&rel=0`;
    consentBox.style.display = 'none';
  });

  const closeYoutubeModal = () => {
    youtubeIframe.src = ''; // Video sofort stoppen (Ton!)
    animateClose(youtubeModal, () => {
      // Erst nach dem Ausblenden zurücksetzen, damit das Panel
      // während der Animation nicht springt/leer wird
      youtubeModal.style.display = 'none';
      consentBox.style.display = 'flex';
      youtubeCaption.textContent = '';
      restoreFocus();
    });
  };

  youtubeClose.addEventListener('click', closeYoutubeModal);

  youtubeModal.addEventListener('click', (e) => {
    if (e.target === youtubeModal) closeYoutubeModal();
  });


  /* ── 3. Bild-Lightbox (Optimiert für Sofortstart & Ladespinner) ─────── */

  let lbImages = [];
  let lbIndex  = 0;
  let lbRenderToken = 0;

  const imageCache = new Map();

  function loadImage(src) {
    if (!imageCache.has(src)) {
      const img = new Image();
      img.src = src;
      imageCache.set(src, img.promise = new Promise(resolve => {
        img.onload = () => resolve(img);
        img.onerror = () => resolve(img); // Läuft auch weiter, wenn ein Bild fehlschlägt
      }));
    }
    return imageCache.get(src);
  }

  function openLightbox(images, startIndex) {
    const lightboxEl = document.getElementById('image-lightbox');
    lbImages = images;
    lbIndex  = startIndex;

    // 1. SOFORT öffnen, damit der Klick sich direkt responsiv anfühlt!
    rememberFocus();
    cancelClose(lightboxEl);
    lightboxEl.classList.add('active');
    document.querySelector('.lightbox-close').focus({ preventScroll: true });

    // 2. Inhalt direkt rendern (das große Bild lädt parallel im Tag)
    renderLightbox();
  }

  function closeLightbox() {
    const lightboxEl = document.getElementById('image-lightbox');
    animateClose(lightboxEl, () => {
      lightboxEl.classList.remove('active');
      restoreFocus();
    });
  }

 async function renderLightbox() {
    const token = ++lbRenderToken;
    const item = lbImages[lbIndex];

    const imgElement = document.getElementById('lightbox-img');
    const captionElement = document.getElementById('lightbox-caption');
    const spinner = document.getElementById('lightbox-spinner');

    // 1. Wir starten den Ladevorgang
    let isInstant = false;
    const loadingPromise = loadImage(item.src);
    
    // Wenn das Promise sofort auflöst, markieren wir es als "isInstant"
    loadingPromise.then(() => { isInstant = true; });

    // Wir geben dem Skript 10 Millisekunden Zeit (reicht für Cache-Treffer locker aus)
    await new Promise(r => setTimeout(r, 10));

    // 2. Nur wenn das Bild wirklich noch laden muss, machen wir es transparent + Spinner an
    if (!isInstant) {
      spinner.style.display = 'block';
      imgElement.style.transition = 'none'; // Fade-Out verhindern, direkt ausblenden
      imgElement.style.opacity = '0';
    }

    // 3. Warten, bis das Bild final da ist (falls es nicht ohnehin schon da war)
    await loadingPromise;
    if (token !== lbRenderToken) return; // Falls zwischenzeitlich weitergeklickt wurde

    // 4. Bild-Quelle und Text zuweisen
    imgElement.src = item.src;
    // Erste Zeile der Unterschrift als alt-Text (für Screenreader)
    imgElement.alt = (item.caption || '').split('\n')[0].trim();
    renderCaptionWithLinks(captionElement, item.caption);

    // 5. Einblenden steuern
    if (!isInstant) {
      // Es musste geladen werden -> Spinner aus, sanft einfaden
      spinner.style.display = 'none';
      requestAnimationFrame(() => {
        imgElement.style.transition = 'opacity 0.3s ease';
        imgElement.style.opacity = '1';
      });
    } else {
      // Es war schon im Cache -> direkt und ohne Animation sichtbar machen!
      spinner.style.display = 'none';
      imgElement.style.transition = 'none';
      imgElement.style.opacity = '1';
    }

    // 6. Navigation und Preloading (bleibt wie vorher)
    const nav = document.getElementById('lightbox-nav');
    const lightboxEl = document.getElementById('image-lightbox');
    
    if (lbImages.length > 1) {
      nav.style.display = 'flex';
      lightboxEl.classList.add('has-nav');
      document.getElementById('lb-counter').textContent =
        (lbIndex + 1) + ' / ' + lbImages.length;

      // Nachbarn im Hintergrund vorladen
      loadImage(lbImages[(lbIndex + 1) % lbImages.length].src);
      loadImage(lbImages[(lbIndex - 1 + lbImages.length) % lbImages.length].src);
    } else {
      nav.style.display = 'none';
      lightboxEl.classList.remove('has-nav');
    }
  }

  // Beim Überfahren einer Galerie-Kachel (Desktop) schon das erste
  // große Bild laden – beim Klick ist es dann meist schon da.
  document.addEventListener('mouseover', (e) => {
    const tile = e.target.closest('.gallery-item-wrapper.image-item');
    if (!tile || !tile.dataset.gallery) return;
    try {
      const first = JSON.parse(tile.dataset.gallery)[0];
      if (first) loadImage(first.src);
    } catch (err) { /* ungültiges JSON wird beim Klick gemeldet */ }
  });

  // Event-Delegation: greift auch für Kacheln, die referenzen.html
  // erst nach dem Laden per JS in die Seite rendert.
  document.addEventListener('click', (e) => {
    const item = e.target.closest('.gallery-item-wrapper.image-item');
    if (!item) return;

    const raw = item.dataset.gallery;
    if (raw) {
      try {
        openLightbox(JSON.parse(raw), 0);
      } catch (err) {
        console.error('Ungültiges JSON in data-gallery:', err);
      }
    } else {
      const img = item.querySelector('img');
      openLightbox([{ src: img.src, caption: item.dataset.caption || '' }], 0);
    }
  });

  // Kacheln per Tastatur erreichbar machen (Tab) und mit Enter/Leertaste öffnen.
  // <a>-Kacheln (Videos auf der Startseite) können das von Haus aus.
  function enhanceTiles() {
    document.querySelectorAll('.gallery-item-wrapper.image-item, .gallery-item-wrapper.youtube-link:not(a)')
      .forEach(tile => {
        tile.setAttribute('tabindex', '0');
        tile.setAttribute('role', 'button');
      });
  }
  enhanceTiles();

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const tile = e.target.closest && e.target.closest('.gallery-item-wrapper[role="button"]');
    if (tile && e.target === tile) {
      e.preventDefault();
      tile.click();
      return;
    }
    const closer = e.target.closest && e.target.closest('.close-btn, .lightbox-close');
    if (closer) {
      e.preventDefault();
      closer.click();
    }
  });

  // Esc schließt Bild/Video, ←/→ blättern in der Lightbox.
  document.addEventListener('keydown', (e) => {
    const lightboxEl = document.getElementById('image-lightbox');
    const lbOpen = lightboxEl.classList.contains('active') && !lightboxEl.classList.contains('closing');
    const ytOpen = youtubeModal.style.display === 'flex' && !youtubeModal.classList.contains('closing');

    if (e.key === 'Escape') {
      if (lbOpen) closeLightbox();
      else if (ytOpen) closeYoutubeModal();
    } else if (lbOpen && lbImages.length > 1) {
      if (e.key === 'ArrowLeft')  document.getElementById('lb-prev').click();
      if (e.key === 'ArrowRight') document.getElementById('lb-next').click();
    }
  });

  document.getElementById('lb-prev').addEventListener('click', () => {
    lbIndex = (lbIndex - 1 + lbImages.length) % lbImages.length;
    renderLightbox();
  });

  document.getElementById('lb-next').addEventListener('click', () => {
    lbIndex = (lbIndex + 1) % lbImages.length;
    renderLightbox();
  });

  document.querySelector('.lightbox-close').addEventListener('click', closeLightbox);

  document.getElementById('image-lightbox').addEventListener('click', (e) => {
    if (e.target === document.getElementById('image-lightbox')) closeLightbox();
  });


  /* ── 4. Kontaktformular ───────────────────────────────── */

  const form = document.getElementById('kontaktform');

  if (form) {
    const submitBtn = form.querySelector('button[type="submit"]');

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (submitBtn.disabled) return; // Doppelklick verhindern

      const data = new FormData(form);

      // Das Feld "kontakt" nimmt E-Mail ODER Telefonnummer an. Formspree
      // nutzt "_replyto" als Antwortadresse – wir setzen es nur, wenn
      // wirklich eine E-Mail-Adresse eingegeben wurde.
      const kontakt = String(data.get('kontakt') || '').trim();
      if (kontakt.includes('@')) data.append('_replyto', kontakt);

      const label = submitBtn.textContent;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Wird gesendet …';

      try {
        const response = await fetch('https://formspree.io/f/xvzvwjoo', {
          method: 'POST',
          body: data,
          headers: { 'Accept': 'application/json' }
        });

        if (response.ok) {
          form.reset();
          alert('✅ Nachricht gesendet! Wir melden uns so bald wie möglich.');
        } else {
          alert('❌ Fehler beim Senden. Bitte versuchen Sie es später erneut oder schreiben Sie uns direkt an info.alcedomedia@gmail.com.');
        }
      } catch (err) {
        // z. B. keine Internetverbindung
        alert('❌ Keine Verbindung. Bitte prüfen Sie Ihre Internetverbindung oder schreiben Sie uns direkt an info.alcedomedia@gmail.com.');
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = label;
      }
    });
  }


  /* ── 5. Hamburger-Menü ────────────────────────────────── */

  const hamburger = document.getElementById('hamburger');
  const nav = document.getElementById('nav');
  const menuOverlay = document.getElementById('menuOverlay');
  
  if (hamburger && nav) {
    const setMenu = (open) => {
      hamburger.classList.toggle('open', open);
      nav.classList.toggle('open', open);
      document.body.classList.toggle('menu-open', open); // Abdunklung ein/aus
      hamburger.setAttribute('aria-expanded', String(open));
    };

    hamburger.addEventListener('click', () => setMenu(!nav.classList.contains('open')));

    // Klick auf den abgedunkelten Hintergrund schließt das Menü wieder
    if (menuOverlay) menuOverlay.addEventListener('click', () => setMenu(false));

    nav.querySelectorAll('a').forEach(link => {
      link.addEventListener('click', () => setMenu(false));
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && nav.classList.contains('open')) {
        setMenu(false);
        hamburger.focus();
      }
    });
  }


  /* ── 6. Referenzen-Seite: Projekte aus Datenliste rendern ─
     Jedes neue Projekt = ein neues Objekt hier eintragen.
     Kein HTML anfassen nötig. Drei Typen möglich:

     - "video"   → YouTube-Vorschau, öffnet das YouTube-Modal
     - "image"   → einzelnes Bild, öffnet die Lightbox (ohne Unterschrift)
     - "gallery" → mehrere Bilder, öffnet die Lightbox mit Pfeil-Navigation
  ───────────────────────────────────────────────────────── */

  const projectData = [
    { type: 'video',   thumb: './KBF Jerus.webp',    alt: 'Jerusalema-Challenge Video', youtube: '0O08ParzMEc?si=DoXPtKa6760mO6k_', caption: '2020 wurde der Song Jerusalema von Master KG durch selbstaufgenommene Tanzvideos zu einem weltweiten viralen Hit. Dieses Video ist als Teil dieser Challenge entstanden.\n\n~Ari wirkte an der gesamten Produktion bei AP-Film mit, von der Planung über die Durchführung der Videoaufnahmen bis zur finalen Schnittbearbeitung'},
    { type: 'video',   thumb: './KK RL.webp',        alt: 'Kreiskliniken Reutlingen – Video zur Pflegepetition', youtube: 'JMG1xBxL0fE?si=UpP2_S_4k72Jt41C',  caption: 'Die Kreiskliniken Reutlingen teilen in diesem Video ihre Unterstützung der stern-Pflegepetition mit. Bessere Arbeitsbedingungen, mehr Gehalt, mehr Wertschätzung – das fordert die stern-Bundestagspetition.\n\n~Ari wirkte an der gesamten Produktion bei AP-Film, von der Planung über die Durchführung der Videoaufnahmen bis zur finalen Schnittbearbeitung' },
    { type: 'video',   thumb: './911MilThum.png',    alt: '911 Millennium – Video zum Buchprojekt', youtube: 'L6qSjLmOwjU?si=tO8hRNcLg51GVo6A',  caption: '911 MILLENNIUM haben das größte Buch der Welt über den 911er Porsche geschaffen – exklusiv, streng limitiert und nummeriert.\n\n~Ari hat bei AP-Film in der Postproduktion mitgewirkt' },
    { type: 'gallery', thumb: './LederDeckblatt.webp', alt: 'Produktfotografie für Dickmann Leder', images:['Leder1.webp','Leder2.webp','Leder3.webp','Leder4.webp'], caption: "Produktfotografie für Ledergroßhandel\nhttps://www.d-leder.com/autoleder-leder-f-auto-oldtimer/\n\n~Milian erstellte Produktfotos von Lederprodukten, welche auf der Website von Dickmann Leder verwendet werden."},
    { type: 'gallery', thumb: './DeckHoch2.webp',    alt: 'Hochzeitsfotografie', images: ['./wedding4.webp', './wedding1.webp', './wedding3.webp', './wedding5.webp', './wedding7.webp', './wedding6.webp', './wedding2.webp'], caption: "Hochzeit Fotografie\nEin Einblick in ein paar Bilder einer Hochzeit, welche Ari mit Fotos festgehalten hat.\n*Zensiert zum Schutz der Privatsphäre" },
    { type: 'gallery', thumb: './DeckPort.webp',     alt: 'Portraitfotografie', images:['./l1.webp','./l2.webp', './s1.webp', './s2.webp', './wedding7.webp','./wedding5.webp' , './wedding1.webp'] , caption: "Portraitfotografie\n*Zensiert zum Schutz der Privatsphäre"},
    { type: 'gallery', thumb: './TiereDeck.webp',    alt: 'Tierfotografie aus dem Yala-Nationalpark', images:['./a3.webp','./a4.webp', './a2.webp', './a5.webp', './a1.webp'] , caption: "Diese Bilder entstanden im Yala-Nationalpark in Sri Lanka"},
    { type: 'image',   thumb: './Tripsdrill.jpg',    alt: 'Achterbahn im Erlebnispark Tripsdrill', caption: "Erlebnispark Tripsdrill, Achterbahn. \n\n *Keine direkte geschäftliche Verbindung oder Beauftragung durch Tripsdrill"},
    { type: 'gallery', thumb: './Lak.webp',          alt: 'Lakonikos – Olivenöl aus Griechenland', images: ['./1.jpg', './2.jpg', './3.jpg', './5.jpg', './6.jpg', './LakÖl.png'], caption:"Lakonikos verkauft hochwertiges Olivenöl direkt aus Griechenland, als auch weitere Olivenprodukte.\n\nFür Lakonikos erstellte Ari ein Kochbuch sowie Videos als Werbung für Neu- und Bestandskunden." },
    // ↓ neues Projekt einfach hier als weiteres Objekt anhängen, z.B.:
    // { type: 'image', thumb: './NeuesProjekt.jpg', alt: 'Kurze Bildbeschreibung' },
  ];

  function renderReferenzen() {
    const grid = document.getElementById('referenzen-grid');
    if (!grid) return; // Funktion tut nichts, wenn es die Seite/das Grid gar nicht gibt

    // Vorschaubild mit alt-Text. Die ersten vier Kacheln sind beim Laden
    // sichtbar und werden sofort geladen, alle weiteren erst beim Scrollen.
    const makeThumb = (project, index) => {
      const img = document.createElement('img');
      img.src = project.thumb;
      img.alt = project.alt || '';
      img.decoding = 'async';
      img.loading = index < 4 ? 'eager' : 'lazy';
      return img;
    };

    projectData.forEach((project, index) => {
      const wrapper = document.createElement('div');
      // Kein ".animation"-Klasse hier: Auf referenzen.html soll die
      // Scroll-Einblend-Animation nicht laufen, nur auf der Startseite.
      wrapper.className = 'gallery-item-wrapper';

      if (project.type === 'video') {
        wrapper.classList.add('video-item', 'youtube-link');
        wrapper.setAttribute('data-youtube', project.youtube);
        if (project.caption) wrapper.setAttribute('data-caption', project.caption);
        wrapper.appendChild(makeThumb(project, index));
        const play = document.createElement('div');
        play.className = 'play-icon';
        wrapper.appendChild(play);
      } else if (project.type === 'gallery') {
        wrapper.classList.add('image-item');
        // Jedes Bild der Galerie bekommt die project.caption mit
        const galleryData = project.images.map(src => ({
          src: src,
          caption: project.caption || ''
        }));
        wrapper.setAttribute('data-gallery', JSON.stringify(galleryData));
        wrapper.appendChild(makeThumb(project, index));
      } else {
        wrapper.classList.add('image-item');
        // Auch bei Einzelbildern das data-caption Attribut setzen
        if (project.caption) wrapper.setAttribute('data-caption', project.caption);
        wrapper.appendChild(makeThumb(project, index));
      }

      grid.appendChild(wrapper);
    });
  }

  renderReferenzen();
  enhanceTiles(); // auch die per JS erzeugten Kacheln per Tastatur erreichbar machen

});


/* ── Navbar Brand Reveal beim Scrollen ─────────────────── */

  const topbar = document.querySelector('.topbar');

  if (topbar) {
    // Ab 300px Scrolltiefe wird der Schriftzug "Alcedo Media" eingeblendet
    const updateTopbar = () => {
      topbar.classList.toggle('scrolled', window.scrollY > 300);
    };
    window.addEventListener('scroll', updateTopbar, { passive: true });
    updateTopbar(); // auch nach Reload mitten auf der Seite korrekt
  }
