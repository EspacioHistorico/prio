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

  async function init() {
    wireFilters();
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

      if (cfg.downloadUrl && cfg.downloadUrl.startsWith('http')) {
        const dlBtn = document.getElementById('download-main-btn');
        const heroBtn = document.getElementById('hero-download-btn');
        dlBtn.href = cfg.downloadUrl;
        dlBtn.textContent = `Descargar Prio Setup v${cfg.version || '0.1.0'} (.exe)`;
        heroBtn.href = cfg.downloadUrl;
        document.getElementById('download-note').textContent =
          'Descarga directa oficial para Windows 10/11 (64-bit).';
      }
    }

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
