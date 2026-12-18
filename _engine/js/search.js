/**
 * Shared Fuse.js Site Search Module
 * - Lazy-loads local _engine/js/fuse.min.js + _engine/search-index.json (public & hidden pages)
 * - Ranks current-page matches first while preserving Fuse relevance scores
 * - Powers both the live navbar quick-preview dropdown and dedicated search.html page
 */

const FUSE_URL = '_engine/js/fuse.min.js';
const INDEX_URL = '_engine/search-index.json';

let cachePromise = null;

function loadFuseLibrary() {
  if (typeof window.Fuse === 'function') return Promise.resolve(window.Fuse);
  return new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-fuse-lib="1"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(window.Fuse), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed loading Fuse.js')), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = FUSE_URL;
    script.async = true;
    script.dataset.fuseLib = '1';
    script.onload = () => resolve(window.Fuse);
    script.onerror = () => reject(new Error('Failed loading Fuse.js'));
    document.head.appendChild(script);
  });
}

export async function getSearchContext() {
  if (cachePromise) return cachePromise;

  cachePromise = (async () => {
    const [FuseCtor, indexResp] = await Promise.all([
      loadFuseLibrary(),
      fetch(INDEX_URL, { cache: 'no-cache' }),
    ]);
    if (!indexResp.ok) throw new Error(`Failed loading ${INDEX_URL}: ${indexResp.status}`);
    const items = await indexResp.json();
    const fuse = new FuseCtor(items, {
      includeScore: true,
      includeMatches: true,
      ignoreLocation: true,
      shouldSort: true,
      threshold: 0.36,
      minMatchCharLength: 1,
      keys: [
        { name: 'title', weight: 0.42 },
        { name: 'tags', weight: 0.24 },
        { name: 'subtitle', weight: 0.14 },
        { name: 'keywords', weight: 0.10 },
        { name: 'description', weight: 0.06 },
        { name: 'body', weight: 0.04 },
      ],
    });
    return { items, fuse };
  })().catch((err) => {
    cachePromise = null;
    throw err;
  });

  return cachePromise;
}

export function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function highlightQuery(text, query) {
  const safeText = String(text || '');
  const tokens = String(query || '')
    .trim()
    .split(/\s+/)
    .filter((t) => t.length >= 2)
    .slice(0, 6);
  if (!tokens.length) return escapeHtml(safeText);

  const escapedTokens = tokens.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const regex = new RegExp(`(${escapedTokens.join('|')})`, 'gi');
  let out = '';
  let lastIndex = 0;
  let match;
  while ((match = regex.exec(safeText)) !== null) {
    out += escapeHtml(safeText.slice(lastIndex, match.index));
    out += `<mark>${escapeHtml(match[0])}</mark>`;
    lastIndex = match.index + match[0].length;
    if (match[0].length === 0) break;
  }
  out += escapeHtml(safeText.slice(lastIndex));
  return out;
}

/**
 * Search indexed items via Fuse.js, ordering current-page entries first.
 */
export async function runSiteSearch(query, { currentSection = '', sectionFilter = 'all', limit = 0 } = {}) {
  const ctx = await getSearchContext();
  const cleanQuery = String(query || '').trim();
  const normCurrent = String(currentSection || '').trim().toLowerCase();
  const normFilter = String(sectionFilter || 'all').trim().toLowerCase();

  let ranked;
  if (!cleanQuery) {
    ranked = ctx.items.map((item) => ({
      item,
      score: 0,
      isCurrent: Boolean(normCurrent && item.sectionKey === normCurrent),
    }));
  } else {
    const rawResults = ctx.fuse.search(cleanQuery);
    ranked = rawResults.map((res) => ({
      item: res.item,
      score: typeof res.score === 'number' ? res.score : 0.5,
      isCurrent: Boolean(normCurrent && res.item.sectionKey === normCurrent),
    }));
  }

  // Sort: current page items always listed first, then preserve Fuse relevance score order
  ranked.sort((a, b) => {
    if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
    return a.score - b.score;
  });

  const sectionCounts = { all: ranked.length };
  for (const r of ranked) {
    const k = r.item.sectionKey || 'other';
    sectionCounts[k] = (sectionCounts[k] || 0) + 1;
  }

  const filtered = normFilter === 'all'
    ? ranked
    : ranked.filter((r) => r.item.sectionKey === normFilter);

  const visible = limit > 0 ? filtered.slice(0, limit) : filtered;
  return {
    query: cleanQuery,
    totalCount: ranked.length,
    filteredCount: filtered.length,
    sectionCounts,
    results: visible,
  };
}

export function initSearchPage() {
  const form = document.getElementById('searchPageForm');
  const input = document.getElementById('searchPageInput');
  const clearBtn = document.getElementById('searchPageClear');
  const filterBar = document.getElementById('searchSectionFilters');
  const statusRow = document.getElementById('searchStatusRow');
  const resultsGrid = document.getElementById('searchResultsGrid');
  if (!input || !resultsGrid) return;

  const SECTION_LABELS = {
    all: 'All',
    home: 'Home',
    vfx: 'VFX',
    'ai-comfy': 'AI / Comfy',
    photography: 'Photography',
    about: 'About',
    blog: 'Blog',
    more: 'More (Hidden)',
    extra: 'Extra (Hidden)',
  };
  const SECTION_ORDER = ['all', 'vfx', 'ai-comfy', 'photography', 'about', 'blog', 'more', 'extra', 'home'];

  const params = new URLSearchParams(window.location.search);
  let activeQuery = (params.get('q') || '').trim();
  const originSection = (params.get('from') || '').trim().toLowerCase();
  let activeSection = (params.get('section') || 'all').trim().toLowerCase() || 'all';
  if (!SECTION_ORDER.includes(activeSection)) activeSection = 'all';

  input.value = activeQuery;
  if (clearBtn) clearBtn.hidden = !activeQuery;

  function syncUrl() {
    if (!window.history || !window.history.replaceState) return;
    const url = new URL(window.location.href);
    if (activeQuery) url.searchParams.set('q', activeQuery);
    else url.searchParams.delete('q');
    if (activeSection && activeSection !== 'all') url.searchParams.set('section', activeSection);
    else url.searchParams.delete('section');
    window.history.replaceState(null, '', `${url.pathname}${url.search}`);
  }

  function renderSectionFilters(counts) {
    if (!filterBar) return;
    const buttons = [];
    for (const key of SECTION_ORDER) {
      const cnt = counts[key] || 0;
      if (key !== 'all' && cnt === 0 && key !== activeSection) continue;
      const activeCls = key === activeSection ? ' active' : '';
      const label = SECTION_LABELS[key] || key;
      buttons.push(
        `<button type="button" class="filter-btn${activeCls}" data-search-section="${escapeHtml(key)}">${escapeHtml(label)} <span class="search-count-chip">${cnt}</span></button>`
      );
    }
    filterBar.innerHTML = buttons.join('');
  }

  async function renderSearch() {
    if (statusRow) statusRow.textContent = 'Searching site index...';
    try {
      const res = await runSiteSearch(activeQuery, {
        currentSection: originSection,
        sectionFilter: activeSection,
      });

      renderSectionFilters(res.sectionCounts);

      if (statusRow) {
        if (!activeQuery) {
          const fromNote = originSection && SECTION_LABELS[originSection]
            ? ` · Prioritizing ${SECTION_LABELS[originSection].replace(' (Hidden)', '')} items first`
            : '';
          statusRow.textContent = `Showing all ${res.filteredCount} indexed items across public & hidden pages${fromNote}`;
        } else {
          const scopeLabel = activeSection === 'all' ? 'across all pages' : `in ${SECTION_LABELS[activeSection] || activeSection}`;
          const fromNote = originSection && SECTION_LABELS[originSection]
            ? ` · ${SECTION_LABELS[originSection].replace(' (Hidden)', '')} listed first`
            : '';
          statusRow.textContent = `${res.filteredCount} result${res.filteredCount === 1 ? '' : 's'} for "${activeQuery}" ${scopeLabel}${fromNote}`;
        }
      }

      if (res.results.length === 0) {
        resultsGrid.innerHTML = `
          <div class="search-empty-state">
            <h2>No matches found</h2>
            <p>No items matched "${escapeHtml(activeQuery)}". Try a shorter keyword, tool tag, or switch to All sections.</p>
          </div>`;
        return;
      }

      resultsGrid.innerHTML = res.results.map(({ item, isCurrent }) => {
        const thumbHtml = item.thumb
          ? `<div class="search-card-thumb"><img src="${escapeHtml(item.thumb)}" alt="${escapeHtml(item.title)}" loading="lazy" decoding="async"></div>`
          : `<div class="search-card-thumb search-card-thumb-fallback" aria-hidden="true"><span>${escapeHtml((item.section || '?').slice(0, 2).toUpperCase())}</span></div>`;

        const currentBadge = isCurrent
          ? '<span class="search-badge search-badge-current">Current Page</span>'
          : '';
        const hiddenBadge = item.hidden
          ? '<span class="search-badge search-badge-hidden">Hidden Page</span>'
          : '';
        const tagsHtml = (item.tags || []).slice(0, 5).map((t) =>
          `<span class="search-tag-chip">${highlightQuery(t, activeQuery)}</span>`
        ).join('');

        return `
          <article class="search-result-card">
            ${thumbHtml}
            <div class="search-card-body">
              <div class="search-card-badges">
                <span class="search-badge search-badge-section">${escapeHtml(item.section)}</span>
                ${currentBadge}
                ${hiddenBadge}
              </div>
              <h2 class="search-card-title">
                <a href="${escapeHtml(item.url)}">${highlightQuery(item.title, activeQuery)}</a>
              </h2>
              ${item.subtitle ? `<div class="search-card-subtitle">${highlightQuery(item.subtitle, activeQuery)}</div>` : ''}
              ${item.description ? `<p class="search-card-desc">${highlightQuery(item.description, activeQuery)}</p>` : ''}
              ${tagsHtml ? `<div class="search-card-tags">${tagsHtml}</div>` : ''}
            </div>
            <div class="search-card-action">
              <a href="${escapeHtml(item.url)}" class="btn btn-secondary search-visit-btn">Open</a>
            </div>
          </article>`;
      }).join('');
    } catch (err) {
      if (statusRow) statusRow.textContent = 'Could not load search index.';
      resultsGrid.innerHTML = `<div class="search-empty-state"><h2>Search Unavailable</h2><p>${escapeHtml(err.message)}</p></div>`;
    }
  }

  let debounceTimer = null;
  input.addEventListener('input', () => {
    activeQuery = input.value.trim();
    if (clearBtn) clearBtn.hidden = !activeQuery;
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      syncUrl();
      renderSearch();
    }, 90);
  });

  if (form) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      activeQuery = input.value.trim();
      syncUrl();
      renderSearch();
    });
  }

  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      input.value = '';
      activeQuery = '';
      clearBtn.hidden = true;
      syncUrl();
      renderSearch();
      input.focus();
    });
  }

  if (filterBar) {
    filterBar.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-search-section]');
      if (!btn) return;
      activeSection = btn.getAttribute('data-search-section') || 'all';
      syncUrl();
      renderSearch();
    });
  }

  window.addEventListener('popstate', () => {
    const p = new URLSearchParams(window.location.search);
    activeQuery = (p.get('q') || '').trim();
    activeSection = (p.get('section') || 'all').trim().toLowerCase() || 'all';
    input.value = activeQuery;
    if (clearBtn) clearBtn.hidden = !activeQuery;
    renderSearch();
  });

  renderSearch();
}
