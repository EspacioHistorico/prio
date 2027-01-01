(() => {
  let allNews = [];
  let allTiers = [];
  let activePatch = '16.24.1';
  let currentNewsCat = 'all';
  let currentTierRole = 'ALL';

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeUrl(url) {
    const s = String(url || '').trim();
    if (s.startsWith('https://') || s.startsWith('http://') || s.startsWith('#')) return s;
    return '#';
  }

  function formatDate(iso) {
    try {
      const d = new Date(iso);
      const diffH = Math.max(0, Math.round((Date.now() - d.getTime()) / 3600000));
      if (diffH < 1) return 'Hace menos de 1 h';
      if (diffH < 24) return `Hace ${diffH} h`;
      return d.toLocaleDateString('es-CL', { day: 'numeric', month: 'short' });
    } catch {
      return '';
    }
  }

  function renderNews() {
    const featuredEl = document.getElementById('news-featured');
    const gridEl = document.getElementById('news-grid');
    const filtered =
      currentNewsCat === 'all'
        ? allNews
        : allNews.filter((a) => a.category === currentNewsCat);

    if (!filtered.length) {
      featuredEl.innerHTML = '';
      gridEl.innerHTML = '<div class="glass-card skeleton-card">No hay noticias en esta categoría por ahora.</div>';
      return;
    }

    const [first, ...rest] = filtered;
    const isExt = first.link.startsWith('http');
    featuredEl.innerHTML = `
      <a class="news-hero-card" href="${esc(safeUrl(first.link))}" ${isExt ? 'target="_blank" rel="noreferrer"' : ''}>
        <img class="news-hero-img" src="${esc(safeUrl(first.imageUrl))}" alt="${esc(first.title)}" loading="lazy" />
        <div class="news-hero-body">
          <span class="feature-tag ${first.category === 'parche' ? 'gold' : first.category === 'esports' ? 'purple' : first.category === 'meta' ? 'green' : 'cyan'}">
            ${esc(first.category.toUpperCase())} · DESTACADA
          </span>
          <h3 class="news-title" style="font-size:24px">${esc(first.title)}</h3>
          <p class="news-summary">${esc(first.summary || 'Última actualización de la comunidad y torneos de League of Legends.')}</p>
          <div class="news-meta">
            <span>${esc(first.source)}</span>
            <span>${esc(formatDate(first.publishedAt))}</span>
          </div>
        </div>
      </a>
    `;

    gridEl.innerHTML = rest
      .slice(0, 9)
      .map((a) => {
        const ext = a.link.startsWith('http');
        return `
          <a class="glass-card news-card" href="${esc(safeUrl(a.link))}" ${ext ? 'target="_blank" rel="noreferrer"' : ''}>
            <div class="news-thumb-wrap">
              <img class="news-thumb" src="${esc(safeUrl(a.imageUrl))}" alt="${esc(a.title)}" loading="lazy" />
              <span class="news-cat ${esc(a.category)}">${esc(a.category)}</span>
            </div>
            <div class="news-body">
              <h3 class="news-title">${esc(a.title)}</h3>
              <p class="news-summary">${esc(a.summary || 'Lee la cobertura completa de esta novedad de League of Legends.')}</p>
              <div class="news-meta">
                <span>${esc(a.source)}</span>
                <span>${esc(formatDate(a.publishedAt))}</span>
              </div>
            </div>
          </a>
        `;
      })
      .join('');
  }

  function renderTiers() {
    const tbody = document.getElementById('tier-tbody');
    const filtered =
      currentTierRole === 'ALL'
        ? allTiers
        : allTiers.filter((t) => String(t.role || '').toUpperCase() === currentTierRole);

    if (!filtered.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="table-empty">Sin muestras para este rol todavía. Vuelve en unos minutos.</td></tr>';
      return;
    }

    tbody.innerHTML = filtered
      .slice(0, 20)
      .map((t) => {
        const tierCls = t.tier === 'S+' ? 'splus' : t.tier === 'S' ? 's' : 'a';
        const wrCls = t.winRate >= 52 ? 'green' : t.winRate < 48 ? 'red' : 'cyan';
        const icon = t.iconUrl
          ? `<img src="${esc(safeUrl(t.iconUrl))}" alt="${esc(t.championName)}" class="champ-icon" loading="lazy" />`
          : '';
        return `
          <tr>
            <td><span class="tier-badge ${tierCls}">${esc(t.tier)}</span></td>
            <td><div class="champ-cell">${icon}<span>${esc(t.championName || `ID ${t.championId}`)}</span></div></td>
            <td class="muted">${esc(t.role)}</td>
            <td class="${wrCls}" style="font-weight:700">${Number(t.winRate || 0).toFixed(1)}%</td>
            <td>${Number(t.pickRate || 0).toFixed(1)}%</td>
            <td class="muted">${Number(t.games || 0)}</td>
          </tr>
        `;
      })
      .join('');
  }

  function renderProBuilds(records, patch) {
    const grid = document.getElementById('pro-grid');
    const miniFeed = document.getElementById('hero-mini-feed');
    if (!Array.isArray(records) || records.length === 0) {
      grid.innerHTML = '<div class="glass-card skeleton-card">Sincronizando partidas Challenger reales desde KR, EUW, NA, LAS y BR...</div>';
      return;
    }

    const latest = records[0];
    if (miniFeed && latest) {
      miniFeed.innerHTML = `
        <p class="mini-feed-label">Última partida Challenger rastreada</p>
        <div class="mini-feed-row">
          <div class="pro-player">
            ${latest.iconUrl ? `<img src="${esc(safeUrl(latest.iconUrl))}" class="champ-icon" alt="" />` : ''}
            <div>
              <div class="pro-name">${esc(latest.playerName)} · ${esc(latest.championName || '')}</div>
              <div class="pro-sub">${esc(latest.region)} · vs ${esc(latest.enemyChampionName || '—')} · ${esc(latest.kda)}</div>
            </div>
          </div>
          <span class="wl-pill ${latest.win ? 'win' : 'loss'}">${latest.win ? 'WIN' : 'LOSS'}</span>
        </div>
      `;
    }

    grid.innerHTML = records
      .slice(0, 12)
      .map((r) => {
        const items = [r.bootsItem, ...(r.coreItems || [])]
          .filter((id) => Number(id) > 0)
          .slice(0, 5)
          .map(
            (id) =>
              `<img class="item-icon" src="https://ddragon.leagueoflegends.com/cdn/${esc(patch)}/img/item/${Number(id)}.png" alt="Item ${Number(id)}" loading="lazy" />`
          )
          .join('');
        return `
          <article class="glass-card pro-card">
            <div class="pro-top">
              <div class="pro-player">
                ${r.iconUrl ? `<img src="${esc(safeUrl(r.iconUrl))}" alt="${esc(r.championName || '')}" class="champ-icon" loading="lazy" />` : ''}
                <div>
                  <div class="pro-name">${esc(r.playerName)}</div>
                  <div class="pro-sub">${esc(r.region)} · ${esc(r.championName || '')} ${esc(r.role)}</div>
                </div>
              </div>
              <span class="wl-pill ${r.win ? 'win' : 'loss'}">${r.win ? 'WIN' : 'LOSS'} ${esc(r.kda)}</span>
            </div>
            <div class="pro-sub">vs ${esc(r.enemyChampionName || 'Matchup')} · Parche ${esc(r.patch || patch)}</div>
            <div class="items-row">${items}</div>
          </article>
        `;
      })
      .join('');
  }

  function wireFilters() {
    document.querySelectorAll('[data-news-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-news-cat]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        currentNewsCat = btn.getAttribute('data-news-cat') || 'all';
        renderNews();
      });
    });

    document.querySelectorAll('[data-tier-role]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-tier-role]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        currentTierRole = btn.getAttribute('data-tier-role') || 'ALL';
        renderTiers();
      });
    });
  }

  function startAmbientCanvas() {
    const canvas = document.getElementById('ambient-canvas');
    if (!canvas) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let w = (canvas.width = window.innerWidth);
    let h = (canvas.height = window.innerHeight);
    window.addEventListener('resize', () => {
      w = canvas.width = window.innerWidth;
      h = canvas.height = window.innerHeight;
    });

    const colors = ['#22d3ee', '#38bdf8', '#e9b949', '#fde68a'];
    const embers = Array.from({ length: 48 }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      r: 0.7 + Math.random() * 1.9,
      vx: (Math.random() - 0.5) * 0.24,
      vy: -0.15 - Math.random() * 0.35,
      a: 0.2 + Math.random() * 0.5,
      c: colors[Math.floor(Math.random() * colors.length)],
    }));

    const sparks = [];
    const nowDate = new Date();
    const isNewYear = (nowDate.getMonth() === 11 && nowDate.getDate() >= 28) || (nowDate.getMonth() === 0 && nowDate.getDate() <= 3);
    let nextBurst = performance.now() + 800;

    function burst() {
      const left = Math.random() > 0.5;
      const cx = left ? w * (0.06 + Math.random() * 0.16) : w * (0.78 + Math.random() * 0.16);
      const cy = h * (0.14 + Math.random() * 0.35);
      const c = colors[Math.floor(Math.random() * colors.length)];
      for (let i = 0; i < 18; i++) {
        const ang = (Math.PI * 2 * i) / 18;
        const spd = 0.7 + Math.random() * 1.5;
        sparks.push({ x: cx, y: cy, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, life: 0, max: 58, c });
      }
    }

    function frame(now) {
      if (!document.hidden) {
        ctx.clearRect(0, 0, w, h);
        for (const p of embers) {
          p.x += p.vx;
          p.y += p.vy;
          if (p.y < -8) { p.y = h + 8; p.x = Math.random() * w; }
          ctx.globalAlpha = p.a;
          ctx.fillStyle = p.c;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
        if (isNewYear && now >= nextBurst && sparks.length < 80) {
          burst();
          nextBurst = now + 2400 + Math.random() * 2400;
        }
        for (let i = sparks.length - 1; i >= 0; i--) {
          const s = sparks[i];
          s.x += s.vx;
          s.y += s.vy;
          s.vy += 0.012;
          s.vx *= 0.985;
          s.life += 1;
          if (s.life >= s.max) { sparks.splice(i, 1); continue; }
          ctx.globalAlpha = (1 - s.life / s.max) * 0.55;
          ctx.fillStyle = s.c;
          ctx.beginPath();
          ctx.arc(s.x, s.y, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  let countdownTimerId = null;

  function pad2(n) {
    return String(Math.max(0, Math.floor(n))).padStart(2, '0');
  }

  function startPromoCountdown(endsAtIso) {
    const endMs = Date.parse(endsAtIso || '2027-01-31T23:59:59-03:00');
    const safeEnd = Number.isFinite(endMs) ? endMs : Date.parse('2027-01-31T23:59:59-03:00');

    const greetingPill = document.getElementById('seasonal-greeting-pill');
    if (greetingPill) {
      const now = new Date();
      const isNewYearWeek = now.getFullYear() === 2027 && now.getMonth() === 0 && now.getDate() <= 7;
      greetingPill.textContent = isNewYearWeek
        ? '🎆 ¡FELIZ AÑO NUEVO 2027, INVOCADOR! · Que este año subas de Elo en la Grieta'
        : '☀️ PROMO VACACIONES 2027 · Nueva Temporada en la Grieta';
    }

    const tick = () => {
      const diff = Math.max(0, safeEnd - Date.now());
      const days = Math.floor(diff / 86400000);
      const hours = Math.floor((diff % 86400000) / 3600000);
      const mins = Math.floor((diff % 3600000) / 60000);
      const secs = Math.floor((diff % 60000) / 1000);

      const dEl = document.getElementById('cd-days');
      const hEl = document.getElementById('cd-hours');
      const mEl = document.getElementById('cd-mins');
      const sEl = document.getElementById('cd-secs');
      if (dEl) dEl.textContent = pad2(days);
      if (hEl) hEl.textContent = pad2(hours);
      if (mEl) mEl.textContent = pad2(mins);
      if (sEl) sEl.textContent = pad2(secs);

      const label = diff > 0
        ? `${pad2(days)}d ${pad2(hours)}h ${pad2(mins)}m ${pad2(secs)}s`
        : '¡Últimas horas!';
      const topEl = document.getElementById('topbar-countdown');
      if (topEl) topEl.textContent = label;
      const founderEl = document.getElementById('founder-countdown');
      if (founderEl) founderEl.textContent = label;
    };

    tick();
    if (countdownTimerId) clearInterval(countdownTimerId);
    countdownTimerId = setInterval(tick, 1000);
  }

  async function init() {
    wireFilters();
    startAmbientCanvas();
    startPromoCountdown('2027-01-31T23:59:59-03:00');
    const closeBtn = document.getElementById('promo-topbar-close');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        const bar = document.getElementById('promo-topbar');
        if (bar) bar.style.display = 'none';
      });
    }
    const [cfgRes, newsRes, tierRes, proRes] = await Promise.allSettled([
      fetch('/api/site-config.json').then((r) => r.json()),
      fetch('/api/news.json').then((r) => r.json()),
      fetch('/tier-list.json').then((r) => r.json()),
      fetch('/pro-builds.json').then((r) => r.json()),
    ]);

    if (cfgRes.status === 'fulfilled' && cfgRes.value) {
      const cfg = cfgRes.value;
      activePatch = cfg.patch || activePatch;
      document.getElementById('nav-patch').textContent = `PARCHE ${activePatch}`;
      document.getElementById('stat-patch').textContent = activePatch;
      document.getElementById('stat-builds').textContent = String(cfg.totalProBuilds ?? 0);
      document.getElementById('dl-version').textContent = cfg.version || '0.1.0';
      document.getElementById('hero-ticker-text').textContent =
        `Prio Cloud Activo · Parche ${activePatch} · ${cfg.totalProBuilds || 0} Builds Challenger Reales · 0% Ads`;
      if (cfg.promo?.endsAt) {
        startPromoCountdown(cfg.promo.endsAt);
      }

      if (cfg.checkoutMonthlyUrl && cfg.checkoutMonthlyUrl.startsWith('http')) {
        const b = document.getElementById('btn-checkout-monthly');
        if (b) { b.href = cfg.checkoutMonthlyUrl; b.target = '_blank'; b.rel = 'noreferrer'; }
      }
      if (cfg.checkoutAnnualUrl && cfg.checkoutAnnualUrl.startsWith('http')) {
        const b = document.getElementById('btn-checkout-annual');
        if (b) { b.href = cfg.checkoutAnnualUrl; b.target = '_blank'; b.rel = 'noreferrer'; }
      }
      if (cfg.checkoutFounderUrl && cfg.checkoutFounderUrl.startsWith('http')) {
        const b = document.getElementById('btn-checkout-founder');
        if (b) { b.href = cfg.checkoutFounderUrl; b.target = '_blank'; b.rel = 'noreferrer'; }
      }
      const isMac = /mac/i.test(navigator.userAgent || '');
      const dlBtn = document.getElementById('download-main-btn');
      const macBtn = document.getElementById('download-mac-btn');
      const heroBtn = document.getElementById('hero-download-btn');
      const noteEl = document.getElementById('download-note');
      if (cfg.downloadUrl && cfg.downloadUrl.startsWith('http')) {
        dlBtn.href = cfg.downloadUrl;
        dlBtn.textContent = `Descargar Prio v${cfg.version || '0.1.0'} (.exe)`;
        if (!isMac && heroBtn) heroBtn.href = cfg.downloadUrl;
      }
      if (macBtn && cfg.downloadMacUrl && cfg.downloadMacUrl.startsWith('http')) {
        macBtn.href = cfg.downloadMacUrl;
        macBtn.textContent = `Descargar Prio v${cfg.version || '0.1.0'} (.dmg)`;
        if (isMac && heroBtn) {
          heroBtn.href = cfg.downloadMacUrl;
          heroBtn.textContent = 'Descargar Prio para macOS';
        }
      }
      if (noteEl && (cfg.downloadUrl || cfg.downloadMacUrl)) {
        noteEl.textContent =
          'Descarga directa oficial con auto-actualización integrada.';
      }
    }

    // Selector interactivo de los 5 Reinos Vivos en la web
    document.querySelectorAll('[data-realm]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-realm]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        const realm = btn.getAttribute('data-realm') || 'hextech';
        document.documentElement.setAttribute('data-realm', realm);
      });
    });

    if (newsRes.status === 'fulfilled' && Array.isArray(newsRes.value?.articles)) {
      allNews = newsRes.value.articles;
      renderNews();
    }

    if (tierRes.status === 'fulfilled' && Array.isArray(tierRes.value?.entries)) {
      allTiers = tierRes.value.entries;
      renderTiers();
    }

    if (proRes.status === 'fulfilled' && Array.isArray(proRes.value?.records)) {
      renderProBuilds(proRes.value.records, proRes.value.patch || activePatch);
      const badge = document.getElementById('pro-builds-badge');
      badge.textContent = `${proRes.value.records.length} PARTIDAS REALES EN VIVO`;
    }
  }

  void init();
})();
