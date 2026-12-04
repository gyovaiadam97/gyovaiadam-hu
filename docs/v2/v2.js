// gyovaiadam.hu v2: kattintható szoftver-bemutató és görgetéses megjelenés.
(() => {
  // --- bemutató: fül → kép elmosódó áttűnéssel ---
  const fulek = [...document.querySelectorAll('.fulek [role="tab"]')];
  const szinpad = document.getElementById('szinpad');
  if (fulek.length && szinpad) {
    const valt = (gomb) => {
      if (gomb.getAttribute('aria-selected') === 'true') return;
      fulek.forEach((f) => f.setAttribute('aria-selected', f === gomb ? 'true' : 'false'));
      const regi = szinpad.querySelectorAll('img');
      const uj = new Image();
      uj.alt = gomb.dataset.alt || '';
      uj.decoding = 'async';
      if (gomb.dataset.telefon) uj.className = 'telefon';
      const mutat = () => {
        requestAnimationFrame(() => uj.classList.add('aktiv'));
        regi.forEach((r) => { r.classList.remove('aktiv'); setTimeout(() => r.remove(), 600); });
      };
      uj.addEventListener('load', mutat, { once: true });
      uj.addEventListener('error', () => console.error('A bemutató képe nem töltődött be:', gomb.dataset.kep), { once: true });
      uj.src = gomb.dataset.kep;
      szinpad.appendChild(uj);
    };
    fulek.forEach((f, i) => {
      f.addEventListener('click', () => valt(f));
      f.addEventListener('keydown', (e) => {
        const irany = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
        if (!irany) return;
        e.preventDefault();
        const kov = fulek[(i + irany + fulek.length) % fulek.length];
        kov.focus();
        valt(kov);
      });
    });
    // a képek előtöltése, hogy a váltás ne várjon a hálózatra
    window.addEventListener('load', () => fulek.forEach((f) => { const i = new Image(); i.src = f.dataset.kep; }));
  }

  // --- görgetéses megjelenés; JS nélkül minden látszik ---
  // Szándékosan nem IntersectionObserver és nem rAF: háttérben lévő fülön és
  // headless böngészőben ezek nem jeleznek, és a tartalom láthatatlan maradna.
  // Helyette görgetés-esemény + 250 ms-os ellenőrzés, amíg van rejtett elem.
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  let rejtett = [...document.querySelectorAll('.felfed')];
  if (!rejtett.length) return;
  document.documentElement.classList.add('mozog');
  const ellenoriz = () => {
    const hatar = window.innerHeight * 0.92;
    rejtett = rejtett.filter((e) => {
      if (e.getBoundingClientRect().top < hatar) { e.classList.add('lathato'); return false; }
      return true;
    });
    if (!rejtett.length) { clearInterval(ora); window.removeEventListener('scroll', ellenoriz); }
  };
  const ora = setInterval(ellenoriz, 250);
  window.addEventListener('scroll', ellenoriz, { passive: true });
  ellenoriz();
})();
