import { initLightbox } from './lightbox.js';

function initMainApp() {
  // 1. Mobile Navigation Drawer
  const mobileToggle = document.querySelector('.mobile-nav-toggle');
  const navLinks = document.querySelector('.nav-links');

  if (mobileToggle && navLinks) {
    function toggleNav(forceState) {
      const willOpen = typeof forceState === 'boolean' ? forceState : !navLinks.classList.contains('active');
      navLinks.classList.toggle('active', willOpen);
      mobileToggle.classList.toggle('active', willOpen);
      mobileToggle.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
      document.documentElement.classList.toggle('mobile-nav-open', willOpen);
      document.body.classList.toggle('mobile-nav-open', willOpen);
    }

    mobileToggle.addEventListener('pointerup', () => {
      setTimeout(() => mobileToggle.blur(), 0);
    });

    mobileToggle.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleNav();
    });

    document.addEventListener('click', (e) => {
      if (navLinks.classList.contains('active') && !navLinks.contains(e.target) && !mobileToggle.contains(e.target)) {
        toggleNav(false);
      }
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && navLinks.classList.contains('active')) {
        toggleNav(false);
      }
    });

    navLinks.addEventListener('click', (e) => {
      if (e.target.closest('a[href]')) toggleNav(false);
    });
  }

  // 2. VFX Portfolio Category & Tag Filtering (with URL persistence & smooth staged transitions)
  const isVfxPage = Boolean(document.querySelector('.company-section'));
  if (isVfxPage) {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const validCategories = new Set(
      Array.from(document.querySelectorAll('.filter-bar .filter-btn[data-filter]'))
        .map((btn) => (btn.getAttribute('data-filter') || '').trim().toLowerCase())
        .filter(Boolean)
    );

    let currentCategory = 'all';
    let currentTag = null;
    let filterTimer = null;

    function readUrlFilters() {
      const params = new URLSearchParams(window.location.search);
      const urlCat = (params.get('filter') || params.get('category') || 'all').trim().toLowerCase();
      currentCategory = validCategories.has(urlCat) ? urlCat : 'all';
      const urlTag = (params.get('tag') || '').trim();
      currentTag = urlTag || null;
    }

    function syncUrlFilters() {
      if (!window.history || !window.history.replaceState) return;
      const url = new URL(window.location.href);
      if (currentCategory && currentCategory !== 'all') url.searchParams.set('filter', currentCategory);
      else url.searchParams.delete('filter');
      url.searchParams.delete('category');
      if (currentTag) url.searchParams.set('tag', currentTag);
      else url.searchParams.delete('tag');
      window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
    }

    function updateCategoryButtons() {
      document.querySelectorAll('.filter-bar .filter-btn[data-filter]').forEach((btn) => {
        btn.classList.toggle('active', btn.getAttribute('data-filter') === currentCategory);
      });
    }

    function updateTagControls() {
      document.querySelectorAll('.tile-tag').forEach((tagEl) => {
        const tagVal = tagEl.getAttribute('data-tag');
        tagEl.classList.toggle('active', Boolean(currentTag && tagVal && tagVal.toLowerCase() === currentTag.toLowerCase()));
      });

      const tagStatus = document.querySelector('.tag-filter-status');
      if (tagStatus) {
        if (currentTag) {
          tagStatus.textContent = '';
          const label = document.createElement('span');
          label.textContent = 'Filter: ';
          const strong = document.createElement('strong');
          strong.textContent = `#${currentTag}`;
          const clearBtn = document.createElement('button');
          clearBtn.type = 'button';
          clearBtn.className = 'tag-filter-clear';
          clearBtn.title = 'Clear tag filter';
          clearBtn.setAttribute('aria-label', 'Clear tag filter');
          clearBtn.innerHTML = '&times;';
          tagStatus.append(label, strong, clearBtn);
          tagStatus.style.display = 'inline-flex';
        } else {
          tagStatus.style.display = 'none';
        }
      }
    }

    function applyFilters({ immediate = false } = {}) {
      const tiles = document.querySelectorAll('.project-tile');
      const companySections = Array.from(document.querySelectorAll('.company-section'));

      clearTimeout(filterTimer);
      updateTagControls();

      const commitFilterDom = (animateIn) => {
        tiles.forEach((tile) => {
          const category = tile.getAttribute('data-category');
          const tagsAttr = tile.getAttribute('data-tags') || '';
          const tags = tagsAttr.split(',').map((t) => t.trim().toLowerCase());

          const matchCategory = currentCategory === 'all' || category === 'all' || category === currentCategory;
          const matchTag = !currentTag || tags.includes(currentTag.toLowerCase());

          tile.style.display = (matchCategory && matchTag) ? 'block' : 'none';
          tile.style.opacity = '';
        });

        let visibleIdx = 0;
        companySections.forEach((section) => {
          const hasVisible = Array.from(section.querySelectorAll('.project-tile'))
            .some((t) => t.style.display !== 'none');
          section.classList.remove('is-filtering-out', 'is-filtering-in');
          section.style.display = hasVisible ? 'block' : 'none';
          if (hasVisible && animateIn) {
            section.style.setProperty('--stagger-delay', `${Math.min(visibleIdx * 35, 140)}ms`);
            void section.offsetWidth;
            section.classList.add('is-filtering-in');
            visibleIdx++;
          } else {
            section.style.removeProperty('--stagger-delay');
          }
        });
      };

      if (immediate || reducedMotion) {
        commitFilterDom(false);
        return;
      }

      companySections.forEach((section) => {
        if (section.style.display !== 'none') {
          section.classList.remove('is-filtering-in');
          section.classList.add('is-filtering-out');
        }
      });

      filterTimer = setTimeout(() => {
        requestAnimationFrame(() => commitFilterDom(true));
      }, 145);
    }

    readUrlFilters();
    updateCategoryButtons();
    if (currentCategory !== 'all' || currentTag) {
      applyFilters({ immediate: true });
    }

    window.addEventListener('popstate', () => {
      readUrlFilters();
      updateCategoryButtons();
      applyFilters({ immediate: true });
    });

    document.addEventListener('pointerup', (e) => {
      const interactivePill = e.target.closest('.filter-bar .filter-btn, .tile-category-pill, .tile-tag, .tag-filter-clear');
      if (interactivePill) setTimeout(() => interactivePill.blur(), 0);
    });

    document.addEventListener('click', (e) => {
      const btn = e.target.closest('.filter-bar .filter-btn[data-filter]');
      if (btn) {
        e.preventDefault();
        const nextCategory = btn.getAttribute('data-filter') || 'all';
        if (nextCategory === currentCategory && !currentTag) return;
        currentCategory = nextCategory;
        currentTag = null;
        updateCategoryButtons();
        syncUrlFilters();
        applyFilters();
        return;
      }

      const tagBtn = e.target.closest('.tile-tag');
      if (tagBtn) {
        e.preventDefault();
        e.stopPropagation();
        const clickedTag = tagBtn.getAttribute('data-tag');
        currentTag = (currentTag && currentTag.toLowerCase() === clickedTag.toLowerCase()) ? null : clickedTag;
        syncUrlFilters();
        applyFilters();
        return;
      }

      const catPill = e.target.closest('.tile-category-pill');
      if (catPill) {
        e.preventDefault();
        e.stopPropagation();
        currentCategory = catPill.getAttribute('data-filter-category') || 'all';
        currentTag = null;
        updateCategoryButtons();
        syncUrlFilters();
        applyFilters();
        return;
      }

      if (e.target.closest('.tag-filter-clear')) {
        e.preventDefault();
        currentTag = null;
        syncUrlFilters();
        applyFilters();
      }
    });
  }

  // 3. Scroll-to-Top Floating Button
  const backToTopBtn = document.getElementById('back-to-top');
  if (backToTopBtn) {
    const handleScroll = () => {
      const scrollY = window.scrollY || document.documentElement.scrollTop || 0;
      const threshold = Math.min(280, (window.innerHeight || 600) * 0.5);
      backToTopBtn.classList.toggle('visible', scrollY > threshold);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    backToTopBtn.addEventListener('click', (e) => {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    handleScroll();
  }

  // 4. Initialize GLightbox when present on page
  initLightbox();

  // Release URL-pending pre-paint cloak now that URL filters & layouts are applied
  document.documentElement.classList.remove('fx-url-pending');

  // Scroll cleanly & highlight deep-linked search targets (#proj-..., #link-..., #dl-..., etc.)
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function scrollToHashTarget({ immediate = false } = {}) {
    const rawHash = (window.location.hash || '').replace(/^#/, '').trim();
    if (!rawHash) return;
    let decodedId = rawHash;
    try { decodedId = decodeURIComponent(rawHash); } catch (_) {}
    const target = document.getElementById(decodedId);
    if (!target || target.style.display === 'none') return;

    const runScroll = () => {
      target.scrollIntoView({ behavior: (immediate || reducedMotion) ? 'auto' : 'smooth', block: 'center' });
      target.classList.remove('search-target-pulse');
      void target.offsetWidth;
      target.classList.add('search-target-pulse');
      clearTimeout(target._pulseTimer);
      target._pulseTimer = setTimeout(() => target.classList.remove('search-target-pulse'), 2300);
    };
    requestAnimationFrame(() => requestAnimationFrame(runScroll));
  }
  scrollToHashTarget();
  window.addEventListener('hashchange', () => scrollToHashTarget());

  // 5. Progressive Page-Exit Transition Fallback (for browsers without cross-document View Transitions)
  if (!reducedMotion && !('onpagereveal' in window)) {
    document.addEventListener('click', (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = e.target.closest('a[href]');
      if (!link || link.hasAttribute('download')) return;
      const targetAttr = (link.getAttribute('target') || '').trim().toLowerCase();
      if (targetAttr && targetAttr !== '_self') return;
      const href = link.getAttribute('href') || '';
      if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) return;

      let dest;
      try {
        dest = new URL(link.href, window.location.href);
      } catch (_) {
        return;
      }
      if (dest.origin !== window.location.origin) return;
      if (dest.pathname === window.location.pathname && dest.search === window.location.search && dest.hash) return;

      e.preventDefault();
      document.documentElement.classList.add('is-page-leaving');
      setTimeout(() => { window.location.href = dest.href; }, 140);
    });
  }

  // 6. Traveling Desktop Navigation Underline (View Transition + Non-VT FLIP)
  function initNavUnderline() {
    const navLinksEl = document.querySelector('.nav-links');
    const underline = navLinksEl && navLinksEl.querySelector('.nav-underline');
    const activeLink = navLinksEl && navLinksEl.querySelector('a.active');
    if (!navLinksEl || !underline || !activeLink) return;

    const root = document.documentElement;
    root.classList.add('has-nav-underline');

    const measureActive = () => {
      const nr = navLinksEl.getBoundingClientRect();
      const ar = activeLink.getBoundingClientRect();
      return { x: ar.left - nr.left, w: ar.width };
    };

    const saveCurrentRect = () => {
      if (window.innerWidth <= 860) return;
      const rect = measureActive();
      if (rect.w > 0) {
        try {
          sessionStorage.setItem('pm_nav_prev', JSON.stringify({
            x: rect.x,
            w: rect.w,
            path: window.location.pathname
          }));
        } catch (_) {}
      }
    };

    const snapToActive = () => {
      if (window.innerWidth <= 860) {
        underline.style.opacity = '0';
        return;
      }
      const rect = measureActive();
      root.classList.add('nav-underline-instant');
      underline.style.setProperty('--nav-ul-x', `${rect.x.toFixed(2)}px`);
      underline.style.setProperty('--nav-ul-w', `${rect.w.toFixed(2)}px`);
      underline.style.opacity = rect.w > 0 ? '1' : '0';
      void navLinksEl.offsetWidth;
      root.classList.remove('nav-underline-instant');
    };
    window.pmSyncNavUnderline = snapToActive;

    const runFlipFromStored = () => {
      if (window.innerWidth <= 860 || reducedMotion) {
        snapToActive();
        return;
      }
      let prev = null;
      try {
        const raw = sessionStorage.getItem('pm_nav_prev');
        if (raw) prev = JSON.parse(raw);
      } catch (_) {}

      const target = measureActive();
      if (prev && typeof prev.x === 'number' && typeof prev.w === 'number' && prev.path !== window.location.pathname && target.w > 0) {
        root.classList.add('nav-underline-instant');
        underline.style.setProperty('--nav-ul-x', `${prev.x.toFixed(2)}px`);
        underline.style.setProperty('--nav-ul-w', `${prev.w.toFixed(2)}px`);
        underline.style.opacity = '1';
        void navLinksEl.offsetWidth;
        root.classList.remove('nav-underline-instant');
        requestAnimationFrame(() => {
          underline.style.setProperty('--nav-ul-x', `${target.x.toFixed(2)}px`);
          underline.style.setProperty('--nav-ul-w', `${target.w.toFixed(2)}px`);
        });
      } else {
        snapToActive();
      }
    };

    if (underline.dataset.targetX !== undefined) {
      delete underline.dataset.targetX;
      delete underline.dataset.targetW;
      runFlipFromStored();
    } else if ('onpagereveal' in window) {
      snapToActive();
    } else {
      snapToActive();
    }

    window.addEventListener('pagereveal', (e) => {
      if (e.viewTransition) {
        snapToActive();
      } else {
        runFlipFromStored();
      }
    });

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => snapToActive()).catch(() => {});
    }

    let resizeRaf = 0;
    window.addEventListener('resize', () => {
      if (resizeRaf) return;
      resizeRaf = requestAnimationFrame(() => {
        resizeRaf = 0;
        if (window.innerWidth > 860 && getComputedStyle(root).overflowY === 'hidden') {
          const probe = document.createElement('div');
          probe.style.cssText = 'position:fixed;top:-9999px;width:100px;height:100px;overflow-y:scroll;scrollbar-width:thin;scrollbar-color:transparent transparent;visibility:hidden;';
          root.appendChild(probe);
          const sbw = probe.offsetWidth - probe.clientWidth;
          probe.remove();
          root.style.setProperty('--sb-comp', sbw > 0 ? `${sbw}px` : '0px');
        } else {
          root.style.removeProperty('--sb-comp');
        }
        snapToActive();
      });
    }, { passive: true });

    window.addEventListener('pagehide', saveCurrentRect);
    window.addEventListener('pageshow', (e) => {
      if (e.persisted) snapToActive();
    });

    document.addEventListener('click', (e) => {
      const link = e.target.closest('a[href]');
      if (!link) return;
      saveCurrentRect();
    }, true);
  }
  initNavUnderline();

  // 7. Custom Spring Morph Cursor (Mouse/Trackpad only, ZenSciences-inspired)
  function initCustomCursor() {
    if (reducedMotion || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

    const LERP = 0.18;
    const MAX_GAP = 120;
    const MAX_STRETCH = 0.55;
    const MAX_SQUISH = 0.30;
    const POS_KEY = 'pm_cursor_pos';
    const CLICKABLE_SELECTOR = [
      'a[href]',
      'button:not(:disabled)',
      '[role="button"]',
      'input:not([type="hidden"])',
      'textarea',
      'select',
      'summary',
      'label[for]',
      '.tile-category-pill',
      '.tile-tag',
      '.blog-card-media',
      '.blog-card-title',
      '.blog-category-badge',
      '.blog-tag-pill',
      '.photo-tile',
      '.pano-tile',
      '.filmstrip-item',
      '.filmstrip-pano-item',
      '.tree-node',
      '.tree-month',
      '.ai-graph-img',
      '.pnlm-controls-container',
      '[data-lightbox]',
      '[onclick]'
    ].join(', ');

    const wrap = document.createElement('div');
    wrap.className = 'pm-cursor-wrap';
    wrap.setAttribute('aria-hidden', 'true');
    const ring = document.createElement('div');
    ring.className = 'pm-cursor-ring';
    wrap.appendChild(ring);
    document.body.appendChild(wrap);

    const root = document.documentElement;
    const TIP_SHIFT = -15;
    let tx = -120;
    let ty = -120;
    let cx = -120;
    let cy = -120;
    let curAngle = -135;
    let curShift = TIP_SHIFT;
    let curSx = 1;
    let curSy = 1;
    let isOver = false;
    let isDown = false;
    let visible = false;
    let rafId = 0;

    try {
      const saved = JSON.parse(sessionStorage.getItem(POS_KEY) || 'null');
      if (saved && typeof saved.x === 'number' && typeof saved.y === 'number' && Date.now() - saved.t < 4000) {
        tx = cx = saved.x;
        ty = cy = saved.y;
        if (typeof saved.a === 'number') curAngle = saved.a;
        visible = true;
        wrap.classList.add('is-visible');
        root.classList.add('pm-cursor-active');
        const hit = document.elementFromPoint(tx, ty);
        isOver = isInteractiveTarget(hit);
        curShift = isOver ? 0 : TIP_SHIFT;
        ring.classList.toggle('is-over', isOver);
        wrap.style.transform = `translate3d(${cx.toFixed(2)}px, ${cy.toFixed(2)}px, 0)`;
        ring.style.transform = `rotate(${curAngle.toFixed(2)}deg) scale(${curSx.toFixed(3)}, ${curSy.toFixed(3)}) translate3d(${curShift.toFixed(2)}px, 0, 0)`;
      }
    } catch (_) {}

    function isInteractiveTarget(el) {
      if (!el || el.nodeType !== 1) return false;
      if (el.tagName === 'IFRAME') return false;
      if (el.closest('.about-profile-tile, .known-tool-card')) return false;
      if (el.closest(CLICKABLE_SELECTOR)) return true;
      try {
        const cursorStyle = window.getComputedStyle(el).cursor;
        return cursorStyle === 'pointer' || cursorStyle === 'grab' || cursorStyle === 'grabbing' || cursorStyle === 'zoom-in';
      } catch (_) {
        return false;
      }
    }

    function ensureLoop() {
      if (!rafId && visible) {
        rafId = requestAnimationFrame(tick);
      }
    }

    function showCursor(x, y) {
      if (!visible) {
        visible = true;
        cx = x;
        cy = y;
        curShift = isOver ? 0 : TIP_SHIFT;
        wrap.style.transform = `translate3d(${cx.toFixed(2)}px, ${cy.toFixed(2)}px, 0)`;
        ring.style.transform = `rotate(${curAngle.toFixed(2)}deg) scale(${curSx.toFixed(3)}, ${curSy.toFixed(3)}) translate3d(${curShift.toFixed(2)}px, 0, 0)`;
        root.classList.add('pm-cursor-active');
        wrap.classList.add('is-visible');
      }
    }

    function hideCursor() {
      if (visible) {
        visible = false;
        wrap.classList.remove('is-visible');
        root.classList.remove('pm-cursor-active');
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      }
    }

    function savePosition() {
      if (!visible) return;
      try {
        sessionStorage.setItem(POS_KEY, JSON.stringify({ x: tx, y: ty, a: curAngle, t: Date.now() }));
      } catch (_) {}
    }

    function tick() {
      rafId = 0;
      if (!visible) return;

      const dx = tx - cx;
      const dy = ty - cy;
      cx += dx * LERP;
      cy += dy * LERP;

      const dist = Math.hypot(dx, dy);
      const tNorm = Math.min(1, dist / MAX_GAP);
      const targetShift = isOver ? 0 : TIP_SHIFT;
      curShift += (targetShift - curShift) * 0.24;

      if (isOver) {
        const targetScale = isDown ? 0.88 : 1;
        curSx += (targetScale - curSx) * 0.22;
        curSy += (targetScale - curSy) * 0.22;
        const angleDiff = ((((0 - curAngle) % 360) + 540) % 360) - 180;
        curAngle += angleDiff * 0.2;
      } else {
        const pressMul = isDown ? 0.85 : 1;
        const targetSx = (1 + MAX_STRETCH * tNorm) * pressMul;
        const targetSy = (1 - MAX_SQUISH * tNorm) * pressMul;
        curSx += (targetSx - curSx) * 0.24;
        curSy += (targetSy - curSy) * 0.24;
        if (dist > 0.6) {
          const targetAngle = Math.atan2(dy, dx) * (180 / Math.PI);
          const angleDiff = ((((targetAngle - curAngle) % 360) + 540) % 360) - 180;
          curAngle += angleDiff * 0.28;
        }
      }

      wrap.style.transform = `translate3d(${cx.toFixed(2)}px, ${cy.toFixed(2)}px, 0)`;
      ring.style.transform = `rotate(${curAngle.toFixed(2)}deg) scale(${curSx.toFixed(3)}, ${curSy.toFixed(3)}) translate3d(${curShift.toFixed(2)}px, 0, 0)`;

      const settled =
        Math.abs(tx - cx) < 0.08 &&
        Math.abs(ty - cy) < 0.08 &&
        Math.abs(curShift - targetShift) < 0.05 &&
        Math.abs(curSx - (isOver ? (isDown ? 0.88 : 1) : (isDown ? 0.85 : 1))) < 0.004 &&
        Math.abs(curSy - (isOver ? (isDown ? 0.88 : 1) : (isDown ? 0.85 : 1))) < 0.004;

      if (!settled) {
        rafId = requestAnimationFrame(tick);
      }
    }

    document.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') {
        hideCursor();
        return;
      }
      if (e.target && e.target.tagName === 'IFRAME') {
        hideCursor();
        return;
      }
      tx = e.clientX;
      ty = e.clientY;
      showCursor(tx, ty);
      const nextOver = isInteractiveTarget(e.target);
      if (nextOver !== isOver) {
        isOver = nextOver;
        ring.classList.toggle('is-over', isOver);
      }
      ensureLoop();
    }, { passive: true });

    document.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse') {
        hideCursor();
        return;
      }
      isDown = true;
      ensureLoop();
    }, { passive: true });

    document.addEventListener('pointerup', (e) => {
      if (e.pointerType !== 'mouse') return;
      isDown = false;
      ensureLoop();
    }, { passive: true });

    document.addEventListener('mouseleave', hideCursor);
    window.addEventListener('blur', hideCursor);
    window.addEventListener('pagehide', savePosition);
  }
  initCustomCursor();

  // 8. Expandable Navbar Search (Index 0, Fuse.js live preview + search.html)
  function initNavSearch() {
    const searchItem = document.getElementById('navSearchItem');
    const toggleBtn = document.getElementById('navSearchToggle');
    const searchInput = document.getElementById('navSearchInput');
    const clearBtn = document.getElementById('navSearchClear');
    const dropdown = document.getElementById('navSearchDropdown');
    if (!searchItem || !toggleBtn || !searchInput || !dropdown) return;

    const currentSection = (document.body.dataset.page || '').trim().toLowerCase();
    let searchModPromise = null;
    let searchTimer = null;
    let activeResultIdx = -1;
    let syncTimerId = 0;

    function loadSearchModule() {
      if (!searchModPromise) {
        searchModPromise = import('./search.js').then(async (mod) => {
          mod.getSearchContext().catch(() => {});
          return mod;
        });
      }
      return searchModPromise;
    }

    function syncUnderlineDuringTransition() {
      cancelAnimationFrame(syncTimerId);
      const start = performance.now();
      function step(now) {
        if (typeof window.pmSyncNavUnderline === 'function') {
          window.pmSyncNavUnderline();
        }
        if (now - start < 350) {
          syncTimerId = requestAnimationFrame(step);
        }
      }
      syncTimerId = requestAnimationFrame(step);
    }

    function buildSearchPageUrl(rawQuery) {
      const url = new URL('search.html', window.location.href);
      if (rawQuery) url.searchParams.set('q', rawQuery);
      if (currentSection && currentSection !== 'search') url.searchParams.set('from', currentSection);
      return `${url.pathname}${url.search}`;
    }

    function hideDropdown() {
      dropdown.hidden = true;
      dropdown.innerHTML = '';
      activeResultIdx = -1;
    }

    function openSearch() {
      const wasOpen = searchItem.classList.contains('is-open');
      searchItem.classList.add('is-open');
      toggleBtn.setAttribute('aria-expanded', 'true');
      searchInput.tabIndex = 0;
      if (!wasOpen) syncUnderlineDuringTransition();
      loadSearchModule().catch(() => {});
      requestAnimationFrame(() => {
        searchInput.focus({ preventScroll: true });
      });
    }

    function closeSearch() {
      if (!searchItem.classList.contains('is-open')) return;
      searchItem.classList.remove('is-open');
      toggleBtn.setAttribute('aria-expanded', 'false');
      searchInput.tabIndex = -1;
      searchInput.blur();
      hideDropdown();
      syncUnderlineDuringTransition();
    }

    function updateSelectedRow(nextIdx) {
      const rows = Array.from(dropdown.querySelectorAll('.nav-search-result'));
      if (!rows.length) {
        activeResultIdx = -1;
        return;
      }
      activeResultIdx = ((nextIdx % rows.length) + rows.length) % rows.length;
      rows.forEach((row, i) => {
        row.classList.toggle('is-selected', i === activeResultIdx);
        row.setAttribute('aria-selected', i === activeResultIdx ? 'true' : 'false');
      });
    }

    async function renderQuickResults(rawQuery) {
      const q = rawQuery.trim();
      if (clearBtn) clearBtn.hidden = !q;
      if (!q) {
        hideDropdown();
        return;
      }

      try {
        const mod = await loadSearchModule();
        if (searchInput.value.trim() !== q || !searchItem.classList.contains('is-open')) return;
        const res = await mod.runSiteSearch(q, { currentSection, limit: 6 });
        if (searchInput.value.trim() !== q || !searchItem.classList.contains('is-open')) return;

        if (!res.results.length) {
          dropdown.innerHTML = `
            <div class="nav-search-empty">No quick matches for "${mod.escapeHtml(q)}"</div>
            <a href="${buildSearchPageUrl(q)}" class="nav-search-footer">
              <span>Search full page</span>
              <span>&rarr;</span>
            </a>`;
          dropdown.hidden = false;
          activeResultIdx = -1;
          return;
        }

        const rowsHtml = res.results.map(({ item, isCurrent }) => {
          const curBadge = isCurrent ? '<span class="nav-search-badge is-current">This Page</span>' : '';
          const hidBadge = item.hidden ? '<span class="nav-search-badge is-hidden">Hidden</span>' : '';
          return `
            <a href="${mod.escapeHtml(item.url)}" class="nav-search-result" role="option" aria-selected="false">
              <div class="nav-search-result-top">
                <span class="nav-search-result-title">${mod.highlightQuery(item.title, q)}</span>
                <span class="nav-search-result-badges">
                  ${curBadge}${hidBadge}<span class="nav-search-badge">${mod.escapeHtml(item.section)}</span>
                </span>
              </div>
              ${item.subtitle ? `<span class="nav-search-result-sub">${mod.highlightQuery(item.subtitle, q)}</span>` : ''}
            </a>`;
        }).join('');

        dropdown.innerHTML = `
          ${rowsHtml}
          <a href="${buildSearchPageUrl(q)}" class="nav-search-footer">
            <span>View all ${res.filteredCount} results on Search page</span>
            <span>&rarr;</span>
          </a>`;
        dropdown.hidden = false;
        activeResultIdx = -1;
      } catch (_) {
        hideDropdown();
      }
    }

    toggleBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const q = searchInput.value.trim();
      if (!searchItem.classList.contains('is-open')) {
        openSearch();
        if (q) renderQuickResults(q);
      } else if (q) {
        window.location.href = buildSearchPageUrl(q);
      } else {
        closeSearch();
      }
    });

    searchInput.addEventListener('input', () => {
      const val = searchInput.value;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => renderQuickResults(val), 85);
    });

    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeSearch();
      } else if (e.key === 'ArrowDown' && !dropdown.hidden) {
        e.preventDefault();
        updateSelectedRow(activeResultIdx + 1);
      } else if (e.key === 'ArrowUp' && !dropdown.hidden) {
        e.preventDefault();
        updateSelectedRow(activeResultIdx <= 0 ? -1 : activeResultIdx - 1);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const selected = dropdown.querySelector('.nav-search-result.is-selected');
        if (selected && selected.href) {
          window.location.href = selected.href;
          return;
        }
        const q = searchInput.value.trim();
        window.location.href = buildSearchPageUrl(q);
      }
    });

    if (clearBtn) {
      clearBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        searchInput.value = '';
        clearBtn.hidden = true;
        hideDropdown();
        searchInput.focus({ preventScroll: true });
      });
    }

    document.addEventListener('click', (e) => {
      if (searchItem.classList.contains('is-open') && !searchItem.contains(e.target)) {
        closeSearch();
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const tag = (e.target && e.target.tagName) || '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target && e.target.isContentEditable)) return;
        e.preventDefault();
        openSearch();
      }
    });
  }
  initNavSearch();

  window.addEventListener('pageshow', () => {
    document.documentElement.classList.remove('is-page-leaving', 'fx-url-pending');
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initMainApp);
} else {
  initMainApp();
}
