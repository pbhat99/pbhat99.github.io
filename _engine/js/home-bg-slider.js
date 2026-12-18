/**
 * Pra - Motions: Home Page Multi-Background Parallax Wipe Slider
 * - Direct interactive scroll-driven wipe scrub matching scroll speed
 * - Arbitrary angle diagonal polygon clipping
 * - Non-priority progressive lazy loading for images & videos
 * - Desktop-only auto-hiding header (stays static/visible on mobile <= 860px)
 */

const MOBILE_MQ = '(max-width: 860px)';

export function initHomeHeaderScroll() {
  const header = document.querySelector('.site-header');
  if (!header) return;

  const isMobile = () => window.matchMedia(MOBILE_MQ).matches;
  if (isMobile()) {
    header.classList.remove('header-hidden');
    return;
  }

  let isHeaderHidden = false;

  function setHeaderVisibility(show) {
    if (isMobile()) {
      header.classList.remove('header-hidden');
      isHeaderHidden = false;
      return;
    }

    if (show && isHeaderHidden) {
      header.classList.remove('header-hidden');
      isHeaderHidden = false;
    } else if (!show && !isHeaderHidden) {
      const navLinks = document.querySelector('.nav-links');
      if (navLinks && navLinks.classList.contains('active')) return;
      header.classList.add('header-hidden');
      isHeaderHidden = true;
    }
  }

  // Hide strictly on scroll down; do NOT unhide on scroll up (ArrowUp / PageUp / wheel up)
  window.addEventListener('wheel', (e) => {
    if (e.deltaY > 3) setHeaderVisibility(false);
  }, { passive: true });

  window.addEventListener('keydown', (e) => {
    if (['ArrowDown', 'PageDown', ' '].includes(e.key)) {
      setHeaderVisibility(false);
    }
  });

  // Unhide on mouse movement anywhere across the full viewport
  let lastMouseX = -1;
  let lastMouseY = -1;
  window.addEventListener('mousemove', (e) => {
    if (lastMouseX === e.clientX && lastMouseY === e.clientY) return;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
    setHeaderVisibility(true);
  }, { passive: true });

  window.addEventListener('resize', () => {
    if (isMobile()) {
      header.classList.remove('header-hidden');
      isHeaderHidden = false;
    }
  }, { passive: true });
}

export function initHomeBackgroundSlider(containerId = 'home-bg-slider') {
  initHomeHeaderScroll();

  const container = document.getElementById(containerId);
  if (!container) return;

  const slides = Array.from(container.querySelectorAll('.home-bg-slide'));
  const totalSlides = slides.length;
  if (totalSlides <= 1) return;

  if (window.matchMedia(MOBILE_MQ).matches) {
    ensureSlideMediaLoaded(slides[0]);
    slides[0].style.visibility = 'visible';
    slides[0].style.zIndex = '1';
    slides[0].style.clipPath = 'none';
    slides[0].classList.add('is-active');

    slides.forEach((s, idx) => {
      const v = s.querySelector('video');
      if (v) v.pause();
      if (idx > 0) {
        s.style.display = 'none';
        s.style.visibility = 'hidden';
      }
    });
    return;
  }

  const globalWipeAngle = (container.getAttribute('data-wipe-angle') || container.getAttribute('data-wipe-from') || '45').toLowerCase().trim();
  const namedAngles = {
    'bottom': 0,
    'bottom-left': 45,
    'bottomleft': 45,
    'left': 90,
    'top-left': 135,
    'topleft': 135,
    'top': 180,
    'top-right': 225,
    'topright': 225,
    'right': 270,
    'bottom-right': 315,
    'bottomright': 315
  };

  function resolveAngleDegrees(directionOrAngle) {
    const raw = (directionOrAngle !== undefined && directionOrAngle !== null
      ? String(directionOrAngle)
      : globalWipeAngle || '45'
    ).toLowerCase().trim();

    let angle = 45;
    if (Object.prototype.hasOwnProperty.call(namedAngles, raw)) {
      angle = namedAngles[raw];
    } else {
      const parsed = parseFloat(raw);
      if (!Number.isNaN(parsed)) angle = parsed;
    }
    return ((angle % 360) + 360) % 360;
  }

  function evaluateCubicBezierEase(x, p1x = 0.65, p1y = 0, p2x = 0.35, p2y = 1) {
    const tClamp = Math.max(0, Math.min(1, x));
    if (tClamp <= 0 || tClamp >= 1) return tClamp;
    const sampleX = (t) => ((1 - 3 * p2x + 3 * p1x) * t * t * t) + ((3 * p2x - 6 * p1x) * t * t) + (3 * p1x * t);
    const sampleY = (t) => ((1 - 3 * p2y + 3 * p1y) * t * t * t) + ((3 * p2y - 6 * p1y) * t * t) + (3 * p1y * t);
    let lo = 0;
    let hi = 1;
    let t = tClamp;
    for (let i = 0; i < 12; i++) {
      const estX = sampleX(t);
      if (Math.abs(estX - tClamp) < 1e-5) break;
      if (estX < tClamp) lo = t;
      else hi = t;
      t = 0.5 * (lo + hi);
    }
    return sampleY(t);
  }

  function getWipeGeometry(directionOrAngle, progress) {
    const p = Math.max(0, Math.min(1, progress));
    if (p <= 0.0001) return { clipPath: 'polygon(0% 0%, 0% 0%, 0% 0%)', edge: null };
    if (p >= 0.9999) return { clipPath: 'polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)', edge: null };

    const rad = (resolveAngleDegrees(directionOrAngle) * Math.PI) / 180;
    const dx = Math.sin(rad);
    const dy = -Math.cos(rad);

    const corners = [[0.0, 0.0], [1.0, 0.0], [1.0, 1.0], [0.0, 1.0]];
    const dots = corners.map(([x, y]) => x * dx + y * dy);
    const vMin = Math.min(...dots);
    const vMax = Math.max(...dots);
    const thresh = vMin + p * (vMax - vMin);

    const out = [];
    const len = corners.length;
    for (let i = 0; i < len; i++) {
      const curr = corners[i];
      const prev = corners[(i - 1 + len) % len];
      const currIn = (curr[0] * dx + curr[1] * dy) <= thresh + 1e-7;
      const prevIn = (prev[0] * dx + prev[1] * dy) <= thresh + 1e-7;

      if (currIn !== prevIn) {
        const denom = (curr[0] - prev[0]) * dx + (curr[1] - prev[1]) * dy;
        const t = Math.abs(denom) < 1e-9 ? 0 : (thresh - (prev[0] * dx + prev[1] * dy)) / denom;
        out.push([
          prev[0] + t * (curr[0] - prev[0]),
          prev[1] + t * (curr[1] - prev[1])
        ]);
      }
      if (currIn) out.push(curr);
    }

    // Solve exact unit-box boundary segment [u1,v1] -> [u2,v2] for dx*u + dy*v = thresh
    const hits = [];
    const clamp01 = (v) => Math.max(0, Math.min(1, v));
    const pushHit = (u, v) => {
      if (hits.some(([hx, hy]) => Math.hypot(hx - u, hy - v) < 1e-4)) return;
      hits.push([u, v]);
    };
    if (Math.abs(dy) > 1e-7) {
      const v0 = thresh / dy;
      if (v0 >= -1e-5 && v0 <= 1 + 1e-5) pushHit(0, clamp01(v0));
      const v1 = (thresh - dx) / dy;
      if (v1 >= -1e-5 && v1 <= 1 + 1e-5) pushHit(1, clamp01(v1));
    }
    if (Math.abs(dx) > 1e-7) {
      const u0 = thresh / dx;
      if (u0 >= -1e-5 && u0 <= 1 + 1e-5) pushHit(clamp01(u0), 0);
      const u1 = (thresh - dy) / dx;
      if (u1 >= -1e-5 && u1 <= 1 + 1e-5) pushHit(clamp01(u1), 1);
    }

    const clipPath = out.length === 0
      ? 'polygon(0% 0%, 0% 0%, 0% 0%)'
      : `polygon(${out.map(([x, y]) => `${(x * 100).toFixed(2)}% ${(y * 100).toFixed(2)}%`).join(', ')})`;

    return { clipPath, edge: hits.length >= 2 ? [hits[0], hits[1]] : null };
  }

  let wipeLineEl = container.parentElement ? container.parentElement.querySelector('.home-wipe-line') : null;
  if (!wipeLineEl && container.parentElement) {
    wipeLineEl = document.createElement('div');
    wipeLineEl.className = 'home-wipe-line';
    wipeLineEl.setAttribute('aria-hidden', 'true');
    container.parentElement.appendChild(wipeLineEl);
  }

  function updateWipeLineVisual(edge, rawProgress) {
    if (!wipeLineEl) return;
    if (!edge || rawProgress <= 0.002 || rawProgress >= 0.998) {
      wipeLineEl.style.opacity = '0';
      return;
    }
    const cw = container.clientWidth || window.innerWidth;
    const ch = container.clientHeight || window.innerHeight;
    const x1 = edge[0][0] * cw;
    const y1 = edge[0][1] * ch;
    const x2 = edge[1][0] * cw;
    const y2 = edge[1][1] * ch;
    const lineLen = Math.hypot(x2 - x1, y2 - y1);
    if (lineLen < 2) {
      wipeLineEl.style.opacity = '0';
      return;
    }
    const angleDeg = Math.atan2(y2 - y1, x2 - x1) * (180 / Math.PI);
    const fadeIn = Math.min(1, (rawProgress - 0.002) / 0.025);
    const fadeOut = Math.min(1, (0.998 - rawProgress) / 0.025);
    wipeLineEl.style.width = `${lineLen.toFixed(2)}px`;
    wipeLineEl.style.transform = `translate3d(${x1.toFixed(2)}px, ${(y1 - 1).toFixed(2)}px, 0) rotate(${angleDeg.toFixed(3)}deg)`;
    wipeLineEl.style.opacity = Math.max(0, Math.min(fadeIn, fadeOut)).toFixed(3);
  }

  function scheduleIdle(fn, timeoutMs, fallbackMs) {
    if ('requestIdleCallback' in window) {
      requestIdleCallback(fn, { timeout: timeoutMs });
    } else {
      setTimeout(fn, fallbackMs);
    }
  }

  function ensureSlideMediaLoaded(slide) {
    if (!slide || slide.getAttribute('data-loaded') === 'true') return;
    const mediaType = slide.getAttribute('data-type') || 'image';

    if (mediaType === 'video') {
      const video = slide.querySelector('video');
      const videoSrc = slide.getAttribute('data-video-src');
      const videoType = slide.getAttribute('data-video-type') || 'video/mp4';

      if (video && videoSrc && !video.querySelector('source')) {
        const source = document.createElement('source');
        source.src = videoSrc;
        source.type = videoType;
        video.appendChild(source);
        video.load();
        slide.removeAttribute('data-video-src');
      }
    } else {
      const bgUrl = slide.getAttribute('data-bg');
      if (bgUrl) {
        const inner = slide.querySelector('.home-bg-slide-inner');
        if (inner && (!inner.style.backgroundImage || inner.style.backgroundImage === 'none')) {
          inner.style.backgroundImage = `url('${bgUrl}')`;
        }
        slide.removeAttribute('data-bg');
      }
    }
    slide.setAttribute('data-loaded', 'true');
  }

  function startLazyProgressiveLoading() {
    let queueIdx = 1;
    function loadNext() {
      if (queueIdx >= totalSlides) return;
      const slide = slides[queueIdx];
      if (!slide || slide.getAttribute('data-loaded') === 'true') {
        queueIdx++;
        scheduleIdle(loadNext, 2500, 200);
        return;
      }

      const mediaType = slide.getAttribute('data-type') || 'image';
      if (mediaType === 'video') {
        ensureSlideMediaLoaded(slide);
        queueIdx++;
        scheduleIdle(loadNext, 3500, 350);
      } else {
        const bgUrl = slide.getAttribute('data-bg');
        if (!bgUrl) {
          queueIdx++;
          scheduleIdle(loadNext, 2000, 150);
          return;
        }
        const img = new Image();
        // Lowest network priority so page resources & background_00.webp always finish first
        if ('fetchPriority' in img) img.fetchPriority = 'low';
        img.decoding = 'async';
        img.onload = () => {
          ensureSlideMediaLoaded(slide);
          queueIdx++;
          scheduleIdle(loadNext, 3000, 250);
        };
        img.onerror = () => {
          queueIdx++;
          scheduleIdle(loadNext, 3000, 250);
        };
        img.src = bgUrl;
      }
    }

    const beginLastPriorityPrefetch = () => {
      // Wait for post-load settle (fonts, scripts, canvas) before queuing lowest-priority slides
      setTimeout(() => scheduleIdle(loadNext, 4000, 500), 1500);
    };

    if (document.readyState === 'complete') {
      beginLastPriorityPrefetch();
    } else {
      window.addEventListener('load', beginLastPriorityPrefetch, { once: true });
    }
  }

  let targetScroll = 0;
  let currentScroll = 0;
  let isRunning = false;
  let keyAnim = null;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function renderWipe(s) {
    const normalized = ((s % totalSlides) + totalSlides) % totalSlides;
    const baseIndex = Math.floor(normalized);
    const incomingIndex = (baseIndex + 1) % totalSlides;
    const progress = normalized - baseIndex;

    const baseSlide = slides[baseIndex];
    const incomingSlide = slides[incomingIndex];

    // Load only the visible slide immediately; incoming slide loads on demand once wiping starts
    ensureSlideMediaLoaded(baseSlide);

    baseSlide.style.visibility = 'visible';
    baseSlide.style.zIndex = '1';
    baseSlide.style.clipPath = 'none';
    baseSlide.classList.add('is-active');

    const baseVideo = baseSlide.querySelector('video');
    if (baseVideo && baseVideo.paused && !document.hidden) {
      baseVideo.play().catch(() => {});
    }

    if (progress < 0.0005) {
      incomingSlide.style.visibility = 'hidden';
      incomingSlide.style.zIndex = '0';
      incomingSlide.style.clipPath = 'none';
      incomingSlide.classList.remove('is-active');
      updateWipeLineVisual(null, 0);
    } else {
      ensureSlideMediaLoaded(incomingSlide);
      const wipeAngle = incomingSlide.getAttribute('data-wipe-angle') || incomingSlide.getAttribute('data-wipe-from') || globalWipeAngle;
      const easedProgress = reducedMotion ? progress : evaluateCubicBezierEase(progress, 0.65, 0, 0.35, 1);
      const { clipPath, edge } = getWipeGeometry(wipeAngle, easedProgress);
      incomingSlide.style.visibility = 'visible';
      incomingSlide.style.zIndex = '2';
      incomingSlide.style.clipPath = clipPath;
      incomingSlide.classList.add('is-active');
      updateWipeLineVisual(edge, easedProgress);

      const incomingVideo = incomingSlide.querySelector('video');
      if (incomingVideo && incomingVideo.paused && !document.hidden) {
        incomingVideo.play().catch(() => {});
      }
    }

    for (let i = 0; i < totalSlides; i++) {
      if (i !== baseIndex && i !== incomingIndex) {
        const other = slides[i];
        other.style.visibility = 'hidden';
        other.style.zIndex = '0';
        other.style.clipPath = 'none';
        other.classList.remove('is-active');

        const otherVideo = other.querySelector('video');
        if (otherVideo && !otherVideo.paused) {
          otherVideo.pause();
        }
      }
    }
  }

  function updateLoop(now) {
    if (keyAnim) {
      const elapsed = Math.max(0, (now || performance.now()) - keyAnim.startTime);
      const t = Math.min(1, elapsed / keyAnim.duration);
      const k = reducedMotion ? t : evaluateCubicBezierEase(t, 0.65, 0, 0.35, 1);
      currentScroll = keyAnim.from + (keyAnim.to - keyAnim.from) * k;
      targetScroll = currentScroll;
      renderWipe(currentScroll);
      if (t >= 1) {
        currentScroll = keyAnim.to;
        targetScroll = keyAnim.to;
        keyAnim = null;
        isRunning = false;
        renderWipe(currentScroll);
        return;
      }
      requestAnimationFrame(updateLoop);
      return;
    }

    const diff = targetScroll - currentScroll;
    if (Math.abs(diff) > 0.0003) {
      currentScroll += diff * 0.22;
      renderWipe(currentScroll);
      requestAnimationFrame(updateLoop);
    } else {
      currentScroll = targetScroll;
      renderWipe(currentScroll);
      isRunning = false;
    }
  }

  function startAnimation() {
    if (!isRunning) {
      isRunning = true;
      requestAnimationFrame(updateLoop);
    }
  }

  window.addEventListener('wheel', (e) => {
    e.preventDefault();
    keyAnim = null;
    const scrollDistance = Math.max(500, window.innerHeight * 0.85);
    targetScroll += e.deltaY / scrollDistance;
    startAnimation();
  }, { passive: false });

  // Touch scrubbing (uses resolved angle to choose horizontal vs vertical drag)
  let lastTouchY = 0;
  let lastTouchX = 0;
  let isTouching = false;
  const resolvedBaseDeg = resolveAngleDegrees(globalWipeAngle);
  const isHorizontalWipe = (resolvedBaseDeg >= 45 && resolvedBaseDeg <= 135) || (resolvedBaseDeg >= 225 && resolvedBaseDeg <= 315);

  window.addEventListener('touchstart', (e) => {
    if (e.touches && e.touches.length > 0) {
      lastTouchY = e.touches[0].clientY;
      lastTouchX = e.touches[0].clientX;
      isTouching = true;
    }
  }, { passive: true });

  window.addEventListener('touchmove', (e) => {
    if (!isTouching || !e.touches || e.touches.length === 0) return;
    keyAnim = null;
    const currentY = e.touches[0].clientY;
    const currentX = e.touches[0].clientX;
    const deltaY = lastTouchY - currentY;
    const deltaX = lastTouchX - currentX;
    lastTouchY = currentY;
    lastTouchX = currentX;

    const primaryDelta = isHorizontalWipe && Math.abs(deltaX) > Math.abs(deltaY) ? deltaX : deltaY;
    const scrollDistance = Math.max(380, window.innerHeight * 0.8);
    targetScroll += primaryDelta / scrollDistance;
    startAnimation();
  }, { passive: true });

  window.addEventListener('touchend', () => { isTouching = false; }, { passive: true });

  window.addEventListener('keydown', (e) => {
    if (e.target && ['input', 'textarea', 'select'].includes(e.target.tagName.toLowerCase())) return;

    if (e.key === 'ArrowDown' || e.key === 'PageDown' || (e.key === ' ' && !e.shiftKey)) {
      e.preventDefault();
      const base = keyAnim ? keyAnim.to : currentScroll;
      const dest = Math.floor(base + 1);
      keyAnim = { from: currentScroll, to: dest, startTime: performance.now(), duration: 680 };
      targetScroll = dest;
      startAnimation();
    } else if (e.key === 'ArrowUp' || e.key === 'PageUp' || (e.key === ' ' && e.shiftKey)) {
      e.preventDefault();
      const base = keyAnim ? keyAnim.to : currentScroll;
      const dest = Math.ceil(base - 1);
      keyAnim = { from: currentScroll, to: dest, startTime: performance.now(), duration: 680 };
      targetScroll = dest;
      startAnimation();
    }
  });

  window.addEventListener('resize', () => {
    if (!window.matchMedia(MOBILE_MQ).matches) {
      renderWipe(currentScroll);
    }
  }, { passive: true });

  document.addEventListener('visibilitychange', () => {
    slides.forEach((s) => {
      const v = s.querySelector('video');
      if (!v) return;
      if (document.hidden) v.pause();
      else if (s.classList.contains('is-active')) v.play().catch(() => {});
    });
  });

  renderWipe(0);
  startLazyProgressiveLoading();
}
