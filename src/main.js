// Stillwatch — se ejecuta en el "MAIN world" para poder usar la API interna del reproductor.
(() => {
  'use strict';

  const CONFIG = {
    quality: 'hd1080',     // calidad máxima deseada (si no existe, la mejor por debajo)
    speed: 1.4,            // velocidad al empezar cada vídeo
    speedStep: 0.1,        // paso de la rueda del ratón sobre el botón de velocidad
    speedMin: 0.25,
    speedMax: 4,
    volume: 60,            // se aplica al empezar cada vídeo; luego puedes cambiarlo
    theater: true,
    dark: true,
    pip: true,
    shortsToWatch: true,   // abre /shorts/ID como vídeo normal
    homeToSubs: true,      // abrir youtube.com o pulsar el logo lleva a Suscripciones
    channelVideos: true,   // al pulsar en un canal se abre su pestaña "Vídeos"
    originalTitles: true,  // títulos y descripciones sin traducción automática
    originalAudio: true,   // pista de audio original en vez del doblaje automático
    hideThanks: true,      // oculta Gracias, Hype, Unirse, Compartir, Clip y Descargar
    historyEntry: true,    // añade "Historial" al menú lateral
  };

  const QUALITY_ORDER = ['highres', 'hd2880', 'hd2160', 'hd1440', 'hd1080', 'hd720', 'large', 'medium', 'small', 'tiny'];
  const COOKIE_ATTRS = '; domain=.youtube.com; path=/; max-age=63072000; secure';
  const CHANNEL_ROOT = /^\/(@[^/]+|channel\/[^/]+|c\/[^/]+|user\/[^/]+)\/?(?:featured\/?)?$/;
  const SUBS = '/feed/subscriptions';

  const getPlayer = () => document.getElementById('movie_player');

  // =====================================================================
  // Redirecciones
  // =====================================================================
  function shortsUrl(path) {
    const m = CONFIG.shortsToWatch && path.match(/^\/shorts\/([\w-]{11})/);
    return m ? '/watch?v=' + m[1] : null;
  }

  function channelVideosUrl(path) {
    const m = path.match(CHANNEL_ROOT);
    return m ? '/' + m[1] + '/videos' : null;
  }

  // Carga completa de página (enlace externo, URL escrita, F5).
  function initialRedirect() {
    const path = location.pathname;
    const target =
      shortsUrl(path) ||
      (CONFIG.homeToSubs && path === '/' ? SUBS : null) ||
      (CONFIG.channelVideos ? channelVideosUrl(path) : null);
    if (target) {
      location.replace(target);
      return true;
    }
    return false;
  }

  // Navegación interna: al entrar en la raíz de un canal desde un clic, saltar a "Vídeos".
  function goToVideosTab(tries = 0) {
    const tabs = document.querySelectorAll(
      'ytd-browse[page-subtype="channels"]:not([hidden]) yt-tab-shape, ' +
      'ytd-browse[page-subtype="channels"]:not([hidden]) tp-yt-paper-tab'
    );
    for (const t of tabs) {
      const name = (t.getAttribute('tab-title') || t.textContent || '').trim();
      if (/^v[ií]deos?$/i.test(name)) {
        (t.querySelector('[role="tab"], .yt-tab-shape__tab') || t).click();
        return;
      }
    }
    if (tries < 15) {
      setTimeout(() => goToVideosTab(tries + 1), 100);
    } else {
      const url = channelVideosUrl(location.pathname);
      if (url) location.replace(url);
    }
  }

  let lastClick = { t: 0, inTabs: false };
  let navFromClick = false;

  document.addEventListener('click', (e) => {
    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const el = e.target instanceof Element ? e.target : null;
    if (!el) return;

    // Logo -> Suscripciones
    if (CONFIG.homeToSubs && el.closest('ytd-topbar-logo-renderer')) {
      e.preventDefault();
      e.stopImmediatePropagation();
      const subs = document.querySelector(
        `ytd-guide-entry-renderer a[href="${SUBS}"], ytd-mini-guide-entry-renderer a[href="${SUBS}"]`
      );
      if (subs) subs.click();
      else location.assign(SUBS);
      return;
    }

    // Las pestañas del propio canal (p. ej. "Inicio") no deben redirigir.
    lastClick = {
      t: Date.now(),
      inTabs: !!el.closest('yt-tab-group-shape, yt-tab-shape, tp-yt-paper-tabs'),
    };
  }, true);

  // =====================================================================
  // Cookies: el servidor las lee en cada carga (tema oscuro y modo cine)
  // =====================================================================
  function getCookie(name) {
    const m = document.cookie.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]*)'));
    return m ? m[1] : null;
  }

  function setPrefs() {
    if (CONFIG.dark) {
      const current = getCookie('PREF') || '';
      const parts = current.split('&').filter(Boolean);
      let found = false;
      for (let i = 0; i < parts.length; i++) {
        if (parts[i].startsWith('f6=')) {
          // 0x400 = oscuro, 0x80000 = claro forzado
          const f6 = ((parseInt(parts[i].slice(3), 16) || 0) | 0x400) & ~0x80000;
          parts[i] = 'f6=' + (f6 >>> 0).toString(16);
          found = true;
        }
      }
      if (!found) parts.push('f6=400');
      const next = parts.join('&');
      if (next !== current) document.cookie = 'PREF=' + next + COOKIE_ATTRS;
      document.documentElement.setAttribute('dark', '');
    }
    if (CONFIG.theater && getCookie('wide') !== '1') {
      document.cookie = 'wide=1' + COOKIE_ATTRS;
    }
  }

  // =====================================================================
  // Reproductor
  // =====================================================================
  let lastVid = null;
  let adSeen = false;
  let retries = 0;
  let userSpeed = CONFIG.speed;   // velocidad actual elegida (por defecto o cambiada a mano)
  let speedBeforeAd = CONFIG.speed;

  const fmtSpeed = (r) => r.toFixed(2).replace(/\.?0+$/, '') + '×';

  function setQuality(p, levels) {
    const target = QUALITY_ORDER.indexOf(CONFIG.quality);
    const q = levels.find((l) => QUALITY_ORDER.indexOf(l) >= target);
    if (!q) return;
    p.setPlaybackQualityRange?.(q, q);
    p.setPlaybackQuality?.(q);
  }

  function setSpeed(p, rate) {
    if (!p || p.getVideoData?.()?.isLive) return;
    rate = Math.round(Math.min(CONFIG.speedMax, Math.max(CONFIG.speedMin, rate)) * 100) / 100;
    p.setPlaybackRate?.(rate);
    const v = p.querySelector('video');
    if (v && Math.abs(v.playbackRate - rate) > 0.001) v.playbackRate = rate;
    userSpeed = rate;
    updateSpeedLabel();
  }

  function updateSpeedLabel() {
    const btn = document.querySelector('#movie_player .stillwatch-speed');
    if (btn) btn.textContent = fmtSpeed(userSpeed);
  }

  // Cualquier cambio de velocidad (menú de YouTube, atajos, nuestro botón) se respeta.
  document.addEventListener('ratechange', (e) => {
    const p = getPlayer();
    const v = e.target;
    if (!p || !(v instanceof HTMLVideoElement) || !p.contains(v)) return;
    if (p.classList.contains('ad-showing')) return;
    userSpeed = v.playbackRate;
    updateSpeedLabel();
  }, true);

  // ---------- Pista de audio original ----------
  // En la respuesta del reproductor la original lleva id "xx.4" y "original" en el nombre;
  // los doblajes automáticos son "xx.3".
  function originalAudioId(p) {
    const formats = p.getPlayerResponse?.()?.streamingData?.adaptiveFormats || [];
    const tracks = formats.map((f) => f.audioTrack).filter(Boolean);
    return (tracks.find((t) => /\.4$/.test(t.id)) || tracks.find((t) => /original/i.test(t.displayName)))?.id || null;
  }

  // Los objetos de pista del reproductor tienen nombres de propiedad ofuscados:
  // se busca el id ("en.4") entre sus valores.
  function trackHasId(track, id, depth = 0, seen = new Set()) {
    if (!track || typeof track !== 'object' || track instanceof Node || depth > 2 || seen.has(track)) return false;
    seen.add(track);
    for (const v of Object.values(track)) {
      if (v === id || (typeof v === 'string' && v.startsWith(id + ';'))) return true;
      if (v && typeof v === 'object' && trackHasId(v, id, depth + 1, seen)) return true;
    }
    return false;
  }

  function setOriginalAudio(p) {
    if (!CONFIG.originalAudio || typeof p.getAvailableAudioTracks !== 'function') return false;
    const id = originalAudioId(p);
    if (!id) return false; // vídeo sin doblajes
    if (trackHasId(p.getAudioTrack?.(), id)) return false;
    const track = p.getAvailableAudioTracks().find((t) => trackHasId(t, id));
    if (!track) return false;
    p.setAudioTrack?.(track);
    return true;
  }

  function ensureTheater() {
    if (!CONFIG.theater || location.pathname !== '/watch') return;
    const flexy = document.querySelector('ytd-watch-flexy');
    if (flexy && !flexy.hasAttribute('theater') && !flexy.hasAttribute('fullscreen')) {
      document.querySelector('#movie_player .ytp-size-button')?.click();
    }
  }

  // Icono SVG de 24×24. Sin innerHTML: YouTube aplica Trusted Types.
  function makeIcon(d) {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('d', d);
    svg.appendChild(path);
    return svg;
  }

  // Copia el tamaño del icono de un botón vecino para quedar alineado
  // (el reproductor ha usado iconos de 36 y de 24 según la versión).
  function makePlayerButton(cls, label, d, refBtn) {
    const btn = document.createElement('button');
    btn.className = 'ytp-button ' + cls;
    btn.title = label;
    btn.setAttribute('aria-label', label);
    const svg = makeIcon(d);
    const refSvg = refBtn?.querySelector('svg');
    const vb = refSvg?.viewBox?.baseVal;
    if (vb && vb.width && vb.width !== 24) {
      // Icono de 24 centrado en la caja del vecino (p. ej. 36×36)
      const pad = (vb.width - 24) / 2;
      svg.setAttribute('viewBox', `${-pad} ${-pad} ${vb.width} ${vb.height}`);
    }
    svg.setAttribute('width', refSvg?.getAttribute('width') || '100%');
    svg.setAttribute('height', refSvg?.getAttribute('height') || '100%');
    svg.setAttribute('fill', '#fff');
    btn.appendChild(svg);
    return btn;
  }

  function addControls() {
    const controls = document.querySelector('#movie_player .ytp-right-controls');
    if (!controls) return;
    const ref = controls.querySelector('.ytp-size-button');
    const insert = (btn) => (ref ? ref.before(btn) : controls.prepend(btn));

    if (!controls.querySelector('.stillwatch-speed')) {
      const btn = document.createElement('button');
      btn.className = 'ytp-button stillwatch-speed';
      btn.title = `Velocidad — rueda: ±${CONFIG.speedStep} · clic: 1× / ${fmtSpeed(CONFIG.speed)}`;
      btn.setAttribute('aria-label', 'Velocidad de reproducción');
      btn.textContent = fmtSpeed(userSpeed);
      btn.addEventListener('click', () => {
        setSpeed(getPlayer(), Math.abs(userSpeed - 1) < 0.001 ? CONFIG.speed : 1);
      });
      btn.addEventListener('wheel', (e) => {
        e.preventDefault();
        e.stopPropagation();
        setSpeed(getPlayer(), userSpeed + (e.deltaY < 0 ? CONFIG.speedStep : -CONFIG.speedStep));
      }, { passive: false });
      insert(btn);
    }

    if (CONFIG.pip && document.pictureInPictureEnabled && !controls.querySelector('.stillwatch-pip')) {
      const btn = makePlayerButton('stillwatch-pip', 'Imagen en imagen',
        'M19 11h-8v6h8v-6zm4 8V4.98C23 3.88 22.1 3 21 3H3c-1.1 0-2 .88-2 1.98V19c0 1.1.9 2 2 2h18c1.1 0 2-.9 2-2zm-2 .02H3V4.97h18v14.05z',
        ref);
      btn.addEventListener('click', async () => {
        try {
          if (document.pictureInPictureElement) await document.exitPictureInPicture();
          else await document.querySelector('#movie_player video')?.requestPictureInPicture();
        } catch { /* rechazado por el navegador */ }
      });
      insert(btn);
    }
  }

  function applyPlayer() {
    const p = getPlayer();
    if (!p || typeof p.getVideoData !== 'function') return;

    if (p.classList.contains('ad-showing')) {
      if (!adSeen) speedBeforeAd = userSpeed;
      adSeen = true;
      return; // se reintenta cuando cargue el vídeo real
    }

    const vid = p.getVideoData()?.video_id;
    if (!vid) return;

    if (vid === lastVid) {
      // Tras un anuncio a mitad de vídeo YouTube puede resetear velocidad/calidad.
      if (adSeen) {
        adSeen = false;
        setOriginalAudio(p);
        setQuality(p, p.getAvailableQualityLevels?.() || []);
        setSpeed(p, speedBeforeAd);
      }
      return;
    }

    const levels = p.getAvailableQualityLevels?.() || [];
    if (!levels.length) {
      if (retries++ < 20) setTimeout(applyPlayer, 250);
      return;
    }

    retries = 0;
    lastVid = vid;
    adSeen = false;
    setOriginalAudio(p);
    setQuality(p, levels);
    setSpeed(p, CONFIG.speed);
    // Algunas veces las pistas aún no están listas: segundo intento.
    setTimeout(() => {
      const speed = userSpeed;
      if (lastVid === vid && setOriginalAudio(p)) setSpeed(p, speed);
    }, 1500);
    p.setVolume?.(CONFIG.volume);
    ensureTheater();
    addControls();
    scheduleScan();
  }

  // =====================================================================
  // Títulos y descripciones originales (sin traducción automática)
  // =====================================================================
  const titleCache = new Map(); // videoId -> título original | null | Promise
  const queue = [];
  let active = 0;

  // Caché persistente (localStorage de youtube.com) para no repetir peticiones entre
  // recargas. Caduca a los 3 días por si el creador cambia el título.
  const CACHE_KEY = 'stillwatch-titles';
  const CACHE_MAX = 1500;
  const CACHE_TTL = 3 * 864e5;
  const savedAt = new Map(); // videoId -> marca de tiempo
  let saveTimer = 0;

  function loadCache() {
    if (!CONFIG.originalTitles) return;
    try {
      localStorage.removeItem('ytlite-titles'); // caché del nombre anterior del proyecto (YT Lite)
      const now = Date.now();
      for (const [id, title, ts] of JSON.parse(localStorage.getItem(CACHE_KEY) || '[]')) {
        if (now - ts < CACHE_TTL) {
          titleCache.set(id, title);
          savedAt.set(id, ts);
        }
      }
    } catch { /* caché corrupta o sin acceso: se ignora */ }
  }

  function saveCache() {
    if (saveTimer) return;
    saveTimer = setTimeout(() => {
      saveTimer = 0;
      const rows = [];
      for (const [id, title] of titleCache) {
        if (typeof title === 'string') rows.push([id, title, savedAt.get(id)]);
      }
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(rows.slice(-CACHE_MAX)));
      } catch { /* sin espacio: no pasa nada */ }
    }, 3000);
  }

  function pump() {
    while (active < 4 && queue.length) {
      const { id, resolve } = queue.shift();
      active++;
      const url = '/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id);
      fetch(url)
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => j?.title ?? null)
        .catch(() => null)
        .then((t) => {
          titleCache.set(id, t);
          if (t) {
            savedAt.set(id, Date.now());
            saveCache();
          }
          resolve(t);
          active--;
          pump();
        });
    }
  }

  function originalTitle(id) {
    if (titleCache.has(id)) return Promise.resolve(titleCache.get(id));
    const prom = new Promise((resolve) => {
      queue.push({ id, resolve });
      pump();
    });
    titleCache.set(id, prom);
    return prom;
  }

  function videoIdFrom(href) {
    try {
      const u = new URL(href, location.origin);
      return u.pathname === '/watch' ? u.searchParams.get('v') : null;
    } catch {
      return null;
    }
  }

  const TITLE_SEL = '#video-title, a.yt-lockup-metadata-view-model__title, a.yt-lockup-metadata-view-model-wiz__title';

  async function fixTitle(el) {
    const a = el.matches('a') ? el : el.closest('a[href]');
    const id = a && videoIdFrom(a.getAttribute('href'));
    if (!id) return;
    const target = el.matches('a') ? (el.querySelector('yt-formatted-string, .yt-core-attributed-string') || el) : el;
    if (el.dataset.stillwatchId === id && target.textContent.trim() === el.dataset.stillwatchTitle) return;
    el.dataset.stillwatchId = id;

    const title = (await originalTitle(id))?.trim();
    // El elemento puede haberse reciclado para otro vídeo mientras tanto.
    if (!title || videoIdFrom(a.getAttribute('href')) !== id) return;
    if (target.textContent.trim() !== title) target.textContent = title;
    el.dataset.stillwatchTitle = title;
    if (a.hasAttribute('title')) a.title = title;
  }

  const TOKEN = /(https?:\/\/[^\s]*[^\s.,;:!?)\]'"]|(?<![\w:])(?:\d{1,2}:)?\d{1,2}:\d{2}(?![\w:]))/g;

  function buildDesc(text, vid) {
    const frag = document.createDocumentFragment();
    let last = 0;
    for (const m of text.matchAll(TOKEN)) {
      if (m.index > last) frag.append(text.slice(last, m.index));
      const tok = m[0];
      const a = document.createElement('a');
      a.textContent = tok;
      if (tok.startsWith('http')) {
        a.href = tok;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
      } else {
        const secs = tok.split(':').reduce((acc, n) => acc * 60 + Number(n), 0);
        a.href = `/watch?v=${vid}&t=${secs}s`;
        a.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          getPlayer()?.seekTo?.(secs, true);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        });
      }
      frag.append(a);
      last = m.index + tok.length;
    }
    frag.append(text.slice(last));
    return frag;
  }

  function clearDesc() {
    document.querySelectorAll('.stillwatch-desc').forEach((n) => n.remove());
    document.querySelectorAll('.stillwatch-has-desc').forEach((n) => n.classList.remove('stillwatch-has-desc'));
  }

  function fixDescription(vid, text) {
    if (!text) return;
    const hosts = document.querySelectorAll('ytd-watch-metadata #description-inline-expander yt-attributed-string');
    for (const host of hosts) {
      const mine = host.querySelector(':scope > .stillwatch-desc');
      if (mine?.dataset.vid === vid) continue;
      mine?.remove();
      // No se borra el contenido de YouTube (rompería su render); se oculta por CSS.
      const span = document.createElement('span');
      span.className = 'stillwatch-desc';
      span.dataset.vid = vid;
      span.append(buildDesc(text, vid));
      host.append(span);
      host.classList.add('stillwatch-has-desc');
    }
  }

  let metaVid = null;
  let metaTranslated = false;

  function fixWatchMeta() {
    if (location.pathname !== '/watch') return;
    const vid = new URLSearchParams(location.search).get('v');
    const d = getPlayer()?.getPlayerResponse?.()?.videoDetails;
    if (!vid || !d || d.videoId !== vid) return;
    if (document.querySelector('ytd-watch-flexy')?.getAttribute('video-id') !== vid) return;

    if (metaVid !== vid) {
      metaVid = vid;
      metaTranslated = false;
      clearDesc();
    }

    const h1 = document.querySelector('ytd-watch-metadata #title h1 yt-formatted-string');
    const shown = h1?.textContent.trim();
    if (!shown) return;
    if (shown !== d.title) {
      h1.textContent = d.title;
      if (document.title.includes(shown)) document.title = document.title.replace(shown, d.title);
    }

    // La descripción se comprueba aparte: puede venir traducida aunque el título no.
    const orig = d.shortDescription || '';
    if (!metaTranslated && orig) {
      const host = document.querySelector('ytd-watch-metadata #description-inline-expander yt-attributed-string');
      const visible = host && [...host.children].filter((n) => !n.classList.contains('stillwatch-desc'));
      const shownDesc = visible?.map((n) => n.textContent).join('') || '';
      if (shownDesc && !normDesc(orig).startsWith(normDesc(shownDesc).slice(0, 120))) metaTranslated = true;
    }
    if (metaTranslated) fixDescription(vid, orig);
  }

  // Sin URLs (YouTube las acorta al mostrarlas), espacios ni signos: solo para comparar.
  const normDesc = (s) => s.replace(/https?:\/\/\S+/g, '').replace(/[\s.,;:!?¡¿'"()…-]+/g, '').toLowerCase();

  // =====================================================================
  // Botón "Gracias" (Super Thanks)
  // =====================================================================
  // Botones bajo el vídeo y en la cabecera de canales que se ocultan por su texto
  // o, si solo tienen icono (p. ej. Compartir), por su aria-label.
  const THANKS = /^(gracias|thanks|hype\w*|dar hype|unirse|join|compartir|share|clip|crear clip|descargar|download|descargado|downloaded)(\s|$)/i;
  const CLICKABLE = ':is(button, a, [role="button"])';
  const ACTION_ITEM = '#top-level-buttons-computed > *, #flexible-item-buttons > *, yt-flexible-actions-view-model > *';
  const HYPE_BADGE = ':is(ytd-rich-item-renderer, yt-lockup-view-model, ytd-video-renderer) :is(' +
    'ytd-badge-supported-renderer, badge-shape, yt-badge-shape, .yt-content-metadata-view-model__metadata-row)';

  function labelOf(el) {
    const text = el.textContent.trim();
    if (text) return text;
    const aria = el.getAttribute('aria-label') || el.querySelector('[aria-label]')?.getAttribute('aria-label');
    return (aria || '').trim();
  }

  function hideThanks() {
    if (!CONFIG.hideThanks) return;
    // Botones bajo el vídeo y en la cabecera del canal. Se oculta el elemento entero de
    // la fila; si YouTube lo reutiliza para otro botón, se vuelve a mostrar.
    const hide = new Set();
    for (const c of document.querySelectorAll(
      `ytd-watch-metadata #actions ${CLICKABLE}, yt-page-header-view-model ${CLICKABLE}`
    )) {
      if (!THANKS.test(labelOf(c))) continue;
      hide.add(c.closest(ACTION_ITEM) || c.closest('yt-button-view-model, ytd-button-renderer') || c);
    }
    // Insignias de Hype en los feeds ("N.º 83 con más hype")
    for (const b of document.querySelectorAll(HYPE_BADGE)) {
      if (/hype/i.test(b.textContent)) hide.add(b);
    }
    for (const el of document.querySelectorAll('[data-stillwatch-hidden]')) {
      if (!hide.has(el)) {
        el.style.display = '';
        delete el.dataset.stillwatchHidden;
      }
    }
    for (const el of hide) {
      if (el.dataset.stillwatchHidden) continue;
      el.style.display = 'none';
      el.dataset.stillwatchHidden = '1';
    }
    // Opción dentro del menú "…" (los elementos del menú se reutilizan: se recalcula siempre)
    for (const item of document.querySelectorAll(
      'ytd-menu-popup-renderer ytd-menu-service-item-renderer, ytd-menu-popup-renderer ytd-menu-service-item-download-renderer'
    )) {
      item.style.display = THANKS.test(item.textContent.trim()) ? 'none' : '';
    }
  }

  // =====================================================================
  // Entrada "Historial" en el menú lateral (compacto y desplegado)
  // =====================================================================
  const HISTORY = '/feed/history';
  const HISTORY_ICON = 'M13 3c-4.97 0-9 4.03-9 9H1l3.89 3.89.07.14L9 12H6c0-3.87 3.13-7 7-7s7 3.13 7 7-3.13 7-7 7c-1.93 0-3.68-.79-4.94-2.06l-1.42 1.42C8.27 19.99 10.51 21 13 21c4.97 0 9-4.03 9-9s-4.03-9-9-9zm-1 5v5l4.28 2.54.72-1.21-3.5-2.08V8H12z';

  function goHistory(e) {
    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey) return; // nueva pestaña: normal
    e.preventDefault();
    e.stopPropagation();
    // Navegación interna de YouTube (sin recargar) usando su propia entrada del menú.
    const native = document.querySelector(`ytd-guide-entry-renderer a[href="${HISTORY}"]`);
    if (native) native.click();
    else location.assign(HISTORY);
  }

  function makeHistoryEntry(cls) {
    const a = document.createElement('a');
    a.className = cls;
    a.href = HISTORY;
    a.title = 'Historial';
    a.append(makeIcon(HISTORY_ICON));
    const label = document.createElement('span');
    label.textContent = 'Historial';
    a.append(label);
    a.addEventListener('click', goHistory);
    return a;
  }

  function addHistoryEntries() {
    if (!CONFIG.historyEntry) return;
    // Consultas directas (sin :has) y solo mientras falte alguna de las dos entradas.
    if (!document.querySelector('.stillwatch-mini-entry')) {
      const mini = document.querySelector(`ytd-mini-guide-renderer a[href="${SUBS}"]`)?.closest('ytd-mini-guide-entry-renderer');
      if (mini) {
        const entry = makeHistoryEntry('stillwatch-mini-entry');
        // Menú compacto nuevo: solo iconos (el texto va en un tooltip). Se copia el formato
        // de las entradas vecinas para quedar alineado.
        const label = mini.querySelector('.title');
        if (label && (label.hidden || getComputedStyle(label).display === 'none')) {
          entry.classList.add('stillwatch-icon-only');
        }
        mini.after(entry);
      }
    }
    // Menú desplegado: el actual ya trae "Historial" dentro del grupo "Tú"; solo se
    // añade si YouTube no lo muestra.
    const nativeHistory = document.querySelector(`ytd-guide-renderer a[href="${HISTORY}"]:not(.stillwatch-guide-entry)`);
    if (nativeHistory) {
      document.querySelector('.stillwatch-guide-entry')?.remove();
    } else if (!document.querySelector('.stillwatch-guide-entry')) {
      const full = document.querySelector(`ytd-guide-renderer a[href="${SUBS}"]`)?.closest('ytd-guide-entry-renderer');
      full?.after(makeHistoryEntry('stillwatch-guide-entry'));
    }

    const here = location.pathname === HISTORY;
    document.querySelectorAll('.stillwatch-guide-entry, .stillwatch-mini-entry')
      .forEach((n) => n.classList.toggle('stillwatch-active', here));
  }

  // =====================================================================
  // Revisión periódica del DOM (agrupada: como mucho una cada 250 ms)
  // =====================================================================
  let scanTimer = 0;
  function scheduleScan() {
    if (scanTimer) return;
    scanTimer = setTimeout(() => {
      scanTimer = 0;
      if (CONFIG.originalTitles) {
        document.querySelectorAll(TITLE_SEL).forEach(fixTitle);
        fixWatchMeta();
      }
      hideThanks();
      addHistoryEntries();
    }, 250);
  }

  // =====================================================================
  // Arranque y navegación SPA
  // =====================================================================
  if (initialRedirect()) return;
  setPrefs();

  document.addEventListener('yt-navigate-start', () => {
    navFromClick = Date.now() - lastClick.t < 1500 && !lastClick.inTabs;
  });

  document.addEventListener('yt-navigate-finish', () => {
    const shorts = shortsUrl(location.pathname);
    if (shorts) return location.replace(shorts);

    if (CONFIG.channelVideos && navFromClick && CHANNEL_ROOT.test(location.pathname)) {
      goToVideosTab();
    }
    navFromClick = false;

    applyPlayer();
    ensureTheater();
    addControls();
    scheduleScan();
  });

  document.addEventListener('yt-player-updated', applyPlayer);
  // Los eventos de <video> no burbujean, pero sí se capturan.
  document.addEventListener('loadeddata', (e) => {
    if (e.target instanceof HTMLVideoElement) applyPlayer();
  }, true);

  loadCache();

  // Solo se revisa la página cuando cambia algo fuera del reproductor: el reproductor
  // (contador de tiempo, barra de progreso…) cambia varias veces por segundo mientras
  // se ve un vídeo y no afecta a nada de lo que hace la extensión.
  new MutationObserver((records) => {
    if (scanTimer) return;
    const player = getPlayer();
    for (const r of records) {
      if (r.addedNodes.length && !(player && player.contains(r.target))) {
        scheduleScan();
        return;
      }
    }
  }).observe(document.documentElement, { childList: true, subtree: true });
})();
