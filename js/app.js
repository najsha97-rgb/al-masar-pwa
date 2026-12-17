// === Global Early Modal Trigger Helpers ===
window.openPeradabanModal = window.openPeradabanModal || function() {
  const m = document.getElementById('modalPeradabanSpotlight');
  if (m) {
    m.style.display = 'flex';
    document.body.style.overflow = 'hidden';
  }
};
window.togglePeradabanModal = window.togglePeradabanModal || function(show) {
  const m = document.getElementById('modalPeradabanSpotlight');
  if (m) {
    m.style.display = show ? 'flex' : 'none';
    document.body.style.overflow = show ? 'hidden' : '';
  }
};

/**
 * AL-MASAR PWA - CORE LOGIC
 * Fiqh Perancangan Dakwah - Syeikh Muhammad Ahmad Ar-Rasyid
 */

document.addEventListener('DOMContentLoaded', () => {
  // Sync dynamic sticky header height for responsive mobile drawer offset
  const appHeaderEl = document.querySelector('.app-header');
  const syncHeaderHeight = () => {
    if (appHeaderEl) {
      document.documentElement.style.setProperty('--header-h', `${appHeaderEl.offsetHeight}px`);
    }
  };
  syncHeaderHeight();
  if (appHeaderEl && 'ResizeObserver' in window) {
    new ResizeObserver(syncHeaderHeight).observe(appHeaderEl);
  } else {
    window.addEventListener('resize', syncHeaderHeight);
  }

  // 1. Data Initialization
  const data = (typeof window !== 'undefined' && (window.ALMASAR_DATA || window.almasarData))
    || (typeof ALMASAR_DATA !== 'undefined' ? ALMASAR_DATA : (typeof almasarData !== 'undefined' ? almasarData : null));
  const allHikmahQuotes = (typeof window !== 'undefined' && window.ALMASAR_QUOTES)
    || (typeof ALMASAR_QUOTES !== 'undefined' ? ALMASAR_QUOTES : []);
  const EXTRAS = (typeof window !== 'undefined' && window.ALMASAR_EXTRAS) || { modules: [], infographics: [], glossary: [], scholars: [], bibliography: [] };
  if (!data) {
    console.error('Data Al-Masar tidak dijumpai!');
    return;
  }

  // Update dynamic counters
  const promoTitleEl = document.querySelector('.hikmah-promo-title');
  const promoSubEl = document.querySelector('.hikmah-promo-sub');
  if (promoTitleEl && allHikmahQuotes.length > 0) {
    promoTitleEl.textContent = `${allHikmahQuotes.length} Mutiara Kata`;
  }
  if (promoSubEl) {
    promoSubEl.textContent = "(Hadis Nabi SAW + Tokoh & Pejuang)";
  }


  // App State
  const state = {
    currentChapter: 0,
    currentSubtopic: 0,
    layer: localStorage.getItem('almasar_layer') || 'layer1', // 'layer1' = Lengkap, 'layer2' = Ringkasan, 'layer3' = Hikmah, 'layer4' = Kuiz, 'layer5' = Modul, 'layer6' = Glosari, 'layer7' = Arkib
    langMode: localStorage.getItem('almasar_lang_mode') || 'bilingual', // 'bilingual' | 'melayu' | 'arab'
    showTasykil: localStorage.getItem('almasar_tasykil') !== 'off',
    theme: localStorage.getItem('almasar_theme') || 'dark',
    proseFont: localStorage.getItem('almasar_prose_font') || 'serif',
    fontSize: parseFloat(localStorage.getItem('almasar_fontsize') || '1.05'),
    bookmarks: JSON.parse(localStorage.getItem('almasar_bookmarks') || '[]'),
    mobileNavOpen: false,
    activeSearchQuery: null,
    activeMatchIndex: 0,
    searchResults: [],
    currentSearchResultIndex: -1,
    arVoice: localStorage.getItem('almasar_ar_voice') || '',
    ttsRate: parseFloat(localStorage.getItem('almasar_tts_rate') || '0.95') || 0.95,
    ttsSessionId: 0,
    speakingScope: null // { type: 'featured' | 'subtopic' | 'card' | 'para' | 'extra', id }
  };
  let currentArabicUtterance = null;
  const hikmahPlaylist = { active: false, list: [], index: 0, timer: null };
  const arSubtopicPlaylist = { active: false, list: [], index: 0, timer: null };
  const extrasState = {
    phase: 'all',
    glossaryQuery: '',
    glossaryCat: 'all',
    arkibView: 'footnotes',
    arkibQuery: '',
    arkibEra: 'all'
  };

  const ALMASAR_TASHKIL_RE = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g;
  function fmtAlmasarAr(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    return state.showTasykil ? s : s.replace(ALMASAR_TASHKIL_RE, '').replace(/\u0671/g, '\u0627');
  }

  function applyAlmasarLangUi() {
    const isFull = state.layer === 'layer1';
    const langGroup = document.getElementById('almasarLangGroup');
    if (langGroup) {
      langGroup.style.display = isFull ? '' : 'none';
      langGroup.querySelectorAll('.lang-mode-btn').forEach(btn => {
        const isAct = btn.getAttribute('data-lang') === state.langMode;
        btn.classList.toggle('active', isAct);
        btn.setAttribute('aria-pressed', isAct ? 'true' : 'false');
      });
    }
    const tBtn = document.getElementById('tasykilToggleBtn');
    if (tBtn) {
      tBtn.classList.toggle('active', state.showTasykil);
      tBtn.setAttribute('aria-pressed', state.showTasykil ? 'true' : 'false');
      tBtn.textContent = state.showTasykil ? 'Tasykil: HIDUP' : 'Tasykil: PADAM';
      const arVisibleInExtras = ['layer3', 'layer5', 'layer6', 'layer7'].includes(state.layer);
      tBtn.style.display = ((isFull && state.langMode !== 'melayu') || arVisibleInExtras) ? '' : 'none';
    }
  }

  window.setAlmasarLangMode = function(mode) {
    if (!['bilingual', 'melayu', 'arab'].includes(mode)) return;
    stopArabicSpeech();
    state.langMode = mode;
    localStorage.setItem('almasar_lang_mode', mode);
    applyAlmasarLangUi();
    renderContent();
  };

  window.toggleAlmasarTasykil = function() {
    state.showTasykil = !state.showTasykil;
    localStorage.setItem('almasar_tasykil', state.showTasykil ? 'on' : 'off');
    applyAlmasarLangUi();
    renderContent();
  };

  applyAlmasarLangUi();

  // DOM Elements
  const chapterNavList = document.getElementById('chapterNavList');
  const readerArea = document.getElementById('readerArea');
  const heroCard = document.getElementById('heroCard');
  const readerContainer = document.getElementById('readerContainer');
  const contentBody = document.getElementById('contentBody');
  
  const layerBtnLengkap = document.getElementById('btnLayerLengkap');
  const layerBtnRingkasan = document.getElementById('btnLayerRingkasan');
  const layerBtnModul = document.getElementById('btnLayerModul');
  const layerBtnHikmah = document.getElementById('btnLayerHikmah');
  const layerBtnGlosari = document.getElementById('btnLayerGlosari');
  const layerBtnKuiz = document.getElementById('btnLayerKuiz');
  const layerBtnArkib = document.getElementById('btnLayerArkib');
  const QUIZ_STORAGE_KEY = 'almasar_quiz_state_v1';
  let quizState = { activeGroupId: 'g1', answers: {}, responses: {}, schemaOpen: {}, endBoxOpen: {} };
  try {
    const savedQuiz = JSON.parse(localStorage.getItem(QUIZ_STORAGE_KEY) || 'null');
    if (savedQuiz && typeof savedQuiz === 'object') {
      quizState = Object.assign(quizState, savedQuiz);
    }
  } catch (e) {}
  const sidebarHikmahBtn = document.getElementById('sidebarHikmahBtn');
  const sidebarPeradabanBtn = document.getElementById('sidebarPeradabanBtn');
  const btnHeaderPeradaban = document.getElementById('btnHeaderPeradaban');
  const modalPeradabanSpotlight = document.getElementById('modalPeradabanSpotlight');
  const btnClosePeradabanModal = document.getElementById('btnClosePeradabanModal');
  const btnPeradabanModalCloseFooter = document.getElementById('btnPeradabanModalCloseFooter');
  const themeToggleBtn = document.getElementById('themeToggleBtn');
  const fontDecBtn = document.getElementById('fontDecBtn');
  const fontIncBtn = document.getElementById('fontIncBtn');
  const fontResetBtn = document.getElementById('fontResetBtn');
  const bookmarkBtn = document.getElementById('bookmarkBtn');
  const copyBtn = document.getElementById('copyBtn');
  const mobileMenuBtn = document.getElementById('mobileMenuBtn');
  const appSidebar = document.getElementById('appSidebar');

  const prevSubBtn = document.getElementById('prevSubBtn');
  const nextSubBtn = document.getElementById('nextSubBtn');

  const searchInput = document.getElementById('searchInput');
  const searchOverlay = document.getElementById('searchOverlay');
  const searchResultsList = document.getElementById('searchResultsList');
  const closeSearchBtn = document.getElementById('closeSearchBtn');
  const searchCountBadge = document.getElementById('searchCountBadge');

  const toast = document.getElementById('toastNotice');
  const toastMsg = document.getElementById('toastMsg');

  // 2. Initialize Theme, Prose Font & Font Size
  if (!['dark', 'light', 'sepia'].includes(state.theme)) state.theme = 'dark';
  function applyThemeAttrs(theme) {
    if (theme === 'sepia') {
      document.documentElement.setAttribute('data-theme', 'light');
      document.documentElement.setAttribute('data-surface', 'sepia');
    } else {
      document.documentElement.setAttribute('data-theme', theme);
      document.documentElement.removeAttribute('data-surface');
    }
  }
  applyThemeAttrs(state.theme);
  document.documentElement.setAttribute('data-prose-font', state.proseFont);
  updateThemeIcon();
  applyFontSize();
  const fontFamilyToggleBtn = document.getElementById('fontFamilyToggleBtn');
  function updateFontFamilyBtn() {
    if (!fontFamilyToggleBtn) return;
    const isSerif = state.proseFont === 'serif';
    fontFamilyToggleBtn.classList.toggle('active', isSerif);
    fontFamilyToggleBtn.setAttribute('aria-pressed', String(isSerif));
    fontFamilyToggleBtn.textContent = isSerif ? 'Aa Serif' : 'Aa Sans';
  }
  updateFontFamilyBtn();
  if (fontFamilyToggleBtn) {
    fontFamilyToggleBtn.addEventListener('click', () => {
      state.proseFont = state.proseFont === 'serif' ? 'sans' : 'serif';
      document.documentElement.setAttribute('data-prose-font', state.proseFont);
      localStorage.setItem('almasar_prose_font', state.proseFont);
      updateFontFamilyBtn();
      showToast(`Tulisan bacaan: ${state.proseFont === 'serif' ? 'Serif Buku' : 'Sans Moden'}`);
    });
  }
  const readingProgressFill = document.getElementById('readingProgressFill');
  if (readingProgressFill) {
    window.addEventListener('scroll', () => {
      const y = Math.max(0, window.scrollY);
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      readingProgressFill.style.width = `${Math.min(100, Math.round((y / maxScroll) * 100))}%`;
    }, { passive: true });
  }
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (window.innerWidth <= 960 && typeof appSidebar !== 'undefined' && appSidebar) appSidebar.classList.add('open');
      if (searchInput) { searchInput.focus(); searchInput.select(); }
    }
  });

  // 3. Register Service Worker for PWA
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js')
      .then(reg => {
        console.log('Service Worker Registered:', reg.scope);
        reg.addEventListener('updatefound', () => {
          const newWorker = reg.installing;
          if (newWorker) {
            newWorker.addEventListener('statechange', () => {
              if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                console.log('Versi baharu Al-Masar dikesan, memuat semula...');
                window.location.reload();
              }
            });
          }
        });
      })
      .catch(err => console.log('Service Worker Failed:', err));
  }

  // 4. Render Sidebar Tree
  function renderSidebar() {
    chapterNavList.innerHTML = '';

    data.chapters.forEach((ch, chIdx) => {
      const li = document.createElement('li');
      li.className = `chapter-nav-item ${chIdx === state.currentChapter ? 'active-chapter' : ''}`;
      li.id = `nav-ch-${chIdx}`;

      // Chapter Header Button
      const headerBtn = document.createElement('button');
      headerBtn.className = 'chapter-header-btn';
      headerBtn.innerHTML = `
        <span class="chapter-num-badge">${ch.number.replace('BAB ', '').replace('Bab ', 'B')}</span>
        <span class="chapter-title-text" title="${ch.title}">${ch.title}</span>
        <span class="chevron-icon">›</span>
      `;

      // Subtopics Container
      const subUl = document.createElement('ul');
      subUl.className = 'subtopic-list';

      ch.subtopics.forEach((sub, sIdx) => {
        const subLi = document.createElement('li');
        const subBtn = document.createElement('button');
        subBtn.className = `subtopic-nav-btn ${chIdx === state.currentChapter && sIdx === state.currentSubtopic ? 'active-sub' : ''}`;
        subBtn.innerHTML = `
          <span class="subtopic-num">${sIdx + 1}.</span>
          <span class="subtopic-title-text">${sub.title.replace(/\(([\u0600-\u06FF\s\.\,\?\:\!ـ]+)\)/g, '(<span class="arabic-inline-almarai" dir="rtl">$1</span>)')}</span>
        `;
        subBtn.title = sub.title;

        subBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          navigateTo(chIdx, sIdx);
          if (window.innerWidth <= 1024) {
            toggleMobileNav(false);
          }
        });

        subLi.appendChild(subBtn);
        subUl.appendChild(subLi);
      });

      headerBtn.addEventListener('click', () => {
        // Toggle open/close accordion
        const isOpen = li.classList.contains('open');
        document.querySelectorAll('.chapter-nav-item').forEach(item => item.classList.remove('open'));
        if (!isOpen) {
          li.classList.add('open');
        }
      });

      li.appendChild(headerBtn);
      li.appendChild(subUl);
      chapterNavList.appendChild(li);
    });

    // Auto-open current chapter
    const currentNavItem = document.getElementById(`nav-ch-${state.currentChapter}`);
    if (currentNavItem) {
      currentNavItem.classList.add('open');
    }
  }  
  // Global Event Delegation for Interactive Jump Links (e.g. Prolog <-> Keterangan)
  document.addEventListener('click', (e) => {
    const jumpBtn = e.target.closest('[data-jump-ch]');
    if (jumpBtn) {
      e.preventDefault();
      const chIdx = parseInt(jumpBtn.getAttribute('data-jump-ch'), 10);
      const subIdx = parseInt(jumpBtn.getAttribute('data-jump-sub'), 10);
      navigateTo(chIdx, subIdx);
    }
  });

  function smartScrollToY(targetY) {
    const clamped = Math.max(0, Math.round(targetY));
    const dist = Math.abs(clamped - window.scrollY);
    window.scrollTo({ top: clamped, behavior: dist > 2200 ? 'instant' : 'smooth' });
  }

  function scrollToReaderContainer() {
    requestAnimationFrame(() => {
      const header = document.querySelector('.app-header');
      const headerH = header ? header.getBoundingClientRect().height : 68;
      const anchor = readerContainer || document.getElementById('subtopicMainTitle');
      if (anchor) {
        const anchorTop = anchor.getBoundingClientRect().top + window.scrollY;
        smartScrollToY(anchorTop - headerH - 12);
      } else {
        smartScrollToY(0);
      }
    });
  }

  function goHomeToFrontpage() {
    stopArabicSpeech();
    if (state.mobileNavOpen) {
      toggleMobileNav(false);
    }
    navigateTo(0, 0, 'layer1', { scrollToTop: true, showHero: true });
  }

  // 5. Navigate to Chapter and Subtopic
  window.navigateTo = function(chIdx, sIdx = 0, targetLayer = null, navOpts = {}) { return navigateTo(chIdx, sIdx, targetLayer, navOpts); };
  function navigateTo(chIdx, sIdx = 0, targetLayer = null, navOpts = {}) {
    stopArabicSpeech();
    state.currentChapter = chIdx;
    state.currentSubtopic = sIdx;

    if (targetLayer && (targetLayer === 'layer1' || targetLayer === 'layer2')) {
      state.layer = targetLayer;
      localStorage.setItem('almasar_layer', targetLayer);
      layerBtnLengkap.classList.toggle('active', targetLayer === 'layer1');
      layerBtnRingkasan.classList.toggle('active', targetLayer === 'layer2');
      [layerBtnModul, layerBtnHikmah, layerBtnGlosari, layerBtnKuiz, layerBtnArkib].forEach(b => {
        if (b) { b.classList.remove('active'); b.setAttribute('aria-selected', 'false'); }
      });
      layerBtnLengkap.setAttribute('aria-selected', targetLayer === 'layer1');
      layerBtnRingkasan.setAttribute('aria-selected', targetLayer === 'layer2');
    }
    state.currentChapter = chIdx;
    state.currentSubtopic = sIdx;

    if (['layer3', 'layer4', 'layer5', 'layer6', 'layer7'].includes(state.layer)) {
      state.layer = 'layer1';
      localStorage.setItem('almasar_layer', 'layer1');
      layerBtnLengkap.classList.add('active');
      layerBtnRingkasan.classList.remove('active');
      [layerBtnModul, layerBtnHikmah, layerBtnGlosari, layerBtnKuiz, layerBtnArkib].forEach(b => {
        if (b) { b.classList.remove('active'); b.setAttribute('aria-selected', 'false'); }
      });
      layerBtnLengkap.setAttribute('aria-selected', 'true');
      layerBtnRingkasan.setAttribute('aria-selected', 'false');
    }

    // Update active classes in sidebar
    document.querySelectorAll('.chapter-nav-item').forEach((item, idx) => {
      item.classList.toggle('active-chapter', idx === chIdx);
      if (idx === chIdx) item.classList.add('open');
    });

    document.querySelectorAll('.subtopic-nav-btn').forEach(btn => {
      btn.classList.remove('active-sub');
    });

    const activeChElem = document.getElementById(`nav-ch-${chIdx}`);
    if (activeChElem) {
      const activeSubBtn = activeChElem.querySelectorAll('.subtopic-nav-btn')[sIdx];
      if (activeSubBtn) activeSubBtn.classList.add('active-sub');
    }

    renderContent();
    if (navOpts && navOpts.showHero && heroCard) {
      heroCard.style.display = 'block';
    }
    if (navOpts && navOpts.scrollToTop) {
      window.scrollTo({ top: 0, behavior: 'instant' });
    } else if (!navOpts || !navOpts.skipScroll) {
      scrollToReaderContainer();
    }
  }

  // 6. Render Reader Content
  function renderContent() {
    const ch = data.chapters[state.currentChapter];
    if (!ch) return;
    const sub = ch.subtopics[state.currentSubtopic];
    if (!sub) return;

    if (state.layer === 'layer3') {
      heroCard.style.display = 'none';
      readerContainer.style.display = 'block';

      document.getElementById('chBadgePill').textContent = '💎 KOLEKSI EMAS DAKWAH';
      document.getElementById('chArabicTitle').textContent = 'درر الحكمة والدعوة';
      document.getElementById('subtopicMainTitle').textContent = 'Mutiara Hikmah & Kata-Kata Tokoh';

      const modeBadge = document.getElementById('activeModeBadge');
      modeBadge.textContent = `${allHikmahQuotes.length} Mutiara Kata (Hadis Nabi SAW + Tokoh & Pejuang)`;

      updateBookmarkBtnStatus();
      applyAlmasarLangUi();
      const contentBody = document.getElementById('contentBody');
      contentBody.innerHTML = '';
      const endQuizMount = document.getElementById('readerEndQuiz');
      if (endQuizMount) endQuizMount.innerHTML = '';
      renderHikmahView(contentBody);
      updateBottomNav();
      return;
    }

    if (state.layer === 'layer4') {
      heroCard.style.display = 'none';
      readerContainer.style.display = 'block';

      document.getElementById('chBadgePill').textContent = '📝 MODUL KUIZ INTERAKTIF';
      const arTitleEl = document.getElementById('chArabicTitle');
      if (arTitleEl) {
        arTitleEl.textContent = fmtAlmasarAr('اِخْتِبَارُ الِاسْتِيعَابِ وَالتَّخْطِيطِ الْحَرَكِيِّ');
        arTitleEl.style.display = 'inline-block';
      }
      document.getElementById('subtopicMainTitle').textContent = 'Kuiz Pengukuhan Al-Masār (5 Jenis Soalan)';

      const modeBadge = document.getElementById('activeModeBadge');
      if (modeBadge) modeBadge.textContent = 'Skema Jawapan Terkunci Sehingga Semua Soalan Dijawab';

      updateBookmarkBtnStatus();
      applyAlmasarLangUi();
      const contentBody = document.getElementById('contentBody');
      contentBody.innerHTML = '';
      const endQuizMount = document.getElementById('readerEndQuiz');
      if (endQuizMount) endQuizMount.innerHTML = '';
      renderQuizDashboard(contentBody);
      updateBottomNav();
      return;
    }

    if (state.layer === 'layer5') {
      heroCard.style.display = 'none';
      readerContainer.style.display = 'block';
      document.getElementById('chBadgePill').textContent = '🗺️ MODUL & PETA KONSEP';
      const arEl = document.getElementById('chArabicTitle');
      if (arEl) {
        arEl.textContent = fmtAlmasarAr('خَرِيطَةُ الْكِتَابِ وَالْوَحَدَاتُ');
        arEl.style.display = 'inline-block';
      }
      document.getElementById('subtopicMainTitle').textContent = 'Peta Konsep, 6 Infografik & 22 Modul Al-Masār';
      document.getElementById('activeModeBadge').textContent = `${(EXTRAS.modules || []).length} Modul Bahagian • ${(EXTRAS.infographics || []).length} Poster Infografik`;
      updateBookmarkBtnStatus();
      applyAlmasarLangUi();
      const contentBody = document.getElementById('contentBody');
      contentBody.innerHTML = '';
      const endQuizMount = document.getElementById('readerEndQuiz');
      if (endQuizMount) endQuizMount.innerHTML = '';
      renderModulPetaView(contentBody);
      updateBottomNav();
      return;
    }

    if (state.layer === 'layer6') {
      heroCard.style.display = 'none';
      readerContainer.style.display = 'block';
      document.getElementById('chBadgePill').textContent = '📚 GLOSARI ISTILAH';
      const arEl = document.getElementById('chArabicTitle');
      if (arEl) {
        arEl.textContent = fmtAlmasarAr('مُعْجَمُ الْمُصْطَلَحَاتِ التَّخْطِيطِيَّةِ وَالْحَرَكِيَّةِ');
        arEl.style.display = 'inline-block';
      }
      document.getElementById('subtopicMainTitle').textContent = 'Glosari Istilah Perancangan & Harakah — Al-Masār';
      document.getElementById('activeModeBadge').textContent = `${(EXTRAS.glossary || []).length} Istilah Kunci (Teks Arab, Rumi & Rujukan Bab)`;
      updateBookmarkBtnStatus();
      applyAlmasarLangUi();
      const contentBody = document.getElementById('contentBody');
      contentBody.innerHTML = '';
      const endQuizMount = document.getElementById('readerEndQuiz');
      if (endQuizMount) endQuizMount.innerHTML = '';
      renderGlosariView(contentBody);
      updateBottomNav();
      return;
    }

    if (state.layer === 'layer7') {
      heroCard.style.display = 'none';
      readerContainer.style.display = 'block';
      document.getElementById('chBadgePill').textContent = '🗂️ NOTA & ARKIB RUJUKAN';
      const arEl = document.getElementById('chArabicTitle');
      if (arEl) {
        arEl.textContent = fmtAlmasarAr('التَّخْرِيجُ وَالْأَعْلَامُ وَالْمَصَادِرُ');
        arEl.style.display = 'inline-block';
      }
      const totalFns = buildAllFootnotesIndex().length;
      document.getElementById('subtopicMainTitle').textContent = 'Nota Kaki Takhrij, Tokoh Ulama & Bibliografi';
      document.getElementById('activeModeBadge').textContent = `${totalFns} Nota Kaki • ${(EXTRAS.scholars || []).length} Tokoh Ulama • ${(EXTRAS.bibliography || []).length} Kategori Bibliografi`;
      updateBookmarkBtnStatus();
      applyAlmasarLangUi();
      const contentBody = document.getElementById('contentBody');
      contentBody.innerHTML = '';
      const endQuizMount = document.getElementById('readerEndQuiz');
      if (endQuizMount) endQuizMount.innerHTML = '';
      renderArkibView(contentBody);
      updateBottomNav();
      return;
    }

    // Hide hero after navigation or show meta
    heroCard.style.display = (state.currentChapter === 0 && state.currentSubtopic === 0) ? 'block' : 'none';
    readerContainer.style.display = 'block';

    // Banner metadata
    document.getElementById('chBadgePill').textContent = ch.number;
    const arTitleEl = document.getElementById('chArabicTitle');
    if (arTitleEl) {
      if (ch.title_ar && ch.title_ar.trim() !== '') {
        arTitleEl.textContent = ch.title_ar;
        arTitleEl.style.display = 'inline-block';
      } else {
        arTitleEl.textContent = '';
        arTitleEl.style.display = 'none';
      }
    }
    const mainTitleEl = document.getElementById('subtopicMainTitle');
    if (mainTitleEl) {
      if (sub.title_ar && sub.title_ar.trim() !== '') {
        const safeAr = sub.title_ar.trim().startsWith('(') && sub.title_ar.trim().endsWith(')')
          ? sub.title_ar.trim()
          : `(${sub.title_ar.trim()})`;
        mainTitleEl.innerHTML = `<span class="subtopic-title-ms">${sub.title}</span> <span class="subtopic-title-ar-amiri-gold" dir="rtl">${safeAr}</span>`;
      } else {
        if (/\(([\u0600-\u06FF\s\.\,\?\:\!ـ]+)\)/.test(sub.title)) {
          mainTitleEl.innerHTML = sub.title.replace(/\(([\u0600-\u06FF\s\.\,\?\:\!ـ]+)\)/g, '(<span class="arabic-inline-almarai" dir="rtl">$1</span>)');
        } else {
          mainTitleEl.textContent = sub.title;
        }
      }
    }

    // Active layer indicator text
    const modeBadge = document.getElementById('activeModeBadge');
    const subFnCount = (sub.footnotes && sub.footnotes.length > 0) ? sub.footnotes.length : 0;
    const hasArCount = Array.isArray(sub.arabic_paragraphs) && sub.arabic_paragraphs.length > 0;
    modeBadge.textContent = state.layer === 'layer1' 
      ? `Versi Lengkap (${sub.paragraphs ? sub.paragraphs.length : 0} Perenggan${hasArCount ? ` · ${sub.arabic_paragraphs.length} Blok Arab` : ''}${subFnCount > 0 ? ` & ${subFnCount} Nota Kaki` : ''})` 
      : 'Ringkasan Eksklusif (Layer 2 - Fiqh Haraki & Intipati)';

    // Update bookmark status & language UI
    updateBookmarkBtnStatus();
    applyAlmasarLangUi();

    // Render Body according to layer
    const contentBody = document.getElementById('contentBody');
    contentBody.innerHTML = '';

    if (state.layer === 'layer1') {
      // LAYER 1: Full text paragraphs (Bilingual / BM / BA)
      const hasArabic = Array.isArray(sub.arabic_paragraphs) && sub.arabic_paragraphs.length > 0;
      const hasMissingNote = Boolean(sub.arabic_missing_note);
      const showArCol = (state.langMode === 'bilingual' && (hasArabic || hasMissingNote)) || state.langMode === 'arab';
      const showMsCol = state.langMode === 'melayu' || state.langMode === 'bilingual';

      if (state.langMode === 'bilingual' && !hasArabic && !hasMissingNote) {
        const phaseNote = document.createElement('div');
        phaseNote.className = 'bi-ar-phase-banner';
        phaseNote.innerHTML = '<span>🕌</span><span>Teks Arab selari bagi bab ini dijadualkan dalam <strong>Fasa Transkripsi Teks Asal Arab (Fasa C)</strong>. Paparan Bahasa Melayu penuh dipaparkan di bawah.</span>';
        contentBody.appendChild(phaseNote);
      }

      const biGrid = document.createElement('div');
      biGrid.className = 'almasar-bi-grid' + (state.langMode === 'bilingual' && (hasArabic || hasMissingNote) ? ' two-cols' : '');

      if (showMsCol && sub.paragraphs && sub.paragraphs.length > 0) {
        const msCol = document.createElement('div');
        msCol.className = 'almasar-col-ms';
        sub.paragraphs.forEach(para => {
          const trimmed = para.trim();

          // 0. Ignore markdown horizontal rules
          if (trimmed === '***' || trimmed === '---' || /^[\*\-]{3,}$/.test(trimmed)) {
            return;
          }

          // 1. Direct Custom HTML Block (e.g. Lauhah Khithathiyah Infographic / Hierarchy Card)
          if (trimmed.startsWith('<div') || trimmed.startsWith('<section')) {
            const wrapper = document.createElement('div');
            wrapper.className = 'custom-html-block';
            wrapper.innerHTML = trimmed;
            msCol.appendChild(wrapper);
            return;
          }

          // 1.5. Internal Thematic Subheading (e.g. ### Header or **Header (Arabic)**)
          const isHeading = (trimmed.startsWith('### ') || (trimmed.startsWith('**') && trimmed.endsWith('**') && !trimmed.includes('\n') && trimmed.length < 220));
          const startsWithLatin = /^[#\*\s]*[a-zA-Z]/.test(trimmed);

          if (isHeading && startsWithLatin) {
            const card = document.createElement('div');
            card.className = 'internal-subheading-card';
            const cleanHeader = trimmed.replace(/^###\s*/, '').replace(/^\*\*/, '').replace(/\*\*$/, '').trim();
            card.innerHTML = `<span class="subheading-accent" aria-hidden="true"></span><span class="subheading-title">${formatSmartItalicHtml(cleanHeader)}</span>`;
            msCol.appendChild(card);
            return;
          }

          // 2. Intelligent Multi-line Grouping (Quran / Hadith / Syair Arab + Malay Translation)
          // Normalize <br> to \n so mixed paragraphs split reliably
          const normalizedPara = para.replace(/<br\s*\/?>/gi, '\n');
          const lines = normalizedPara.split('\n');
          const groups = [];
          for (let rawLine of lines) {
            const l = rawLine.trim();
            if (!l || l === '>') continue;
            const arC = (l.match(/[\u0600-\u06FF]/g) || []).length;
            const latC = (l.match(/[a-zA-Z]/g) || []).length;
            const isLineArabic = !/^[#\*\s]*[a-zA-Z]/.test(l) && arC > 6 && arC > latC;
            const gtype = isLineArabic ? 'ar' : 'lat';
            if (groups.length === 0 || groups[groups.length - 1].type !== gtype) {
              groups.push({ type: gtype, lines: [l] });
            } else {
              groups[groups.length - 1].lines.push(l);
            }
          }

          // Case A: Mixed Arabic lines + Malay translation lines
          if (groups.length > 1) {
            const card = document.createElement('div');
            card.className = 'quote-highlight-box arabic-quote-box';
            let innerHtml = '';
            groups.forEach(g => {
              if (g.type === 'ar') {
                let arContent = '';
                g.lines.forEach(l => {
                  arContent += formatArabicPoetryOrLine(l);
                });
                innerHtml += `<div class="ar-quote-block" dir="rtl">${fmtAlmasarAr(arContent)}</div>`;
              } else {
                const cleanLines = g.lines.map(l => l.replace(/^[>\s]+/, '').trim()).filter(Boolean).join('<br>');
                const formatted = cleanLines.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
                innerHtml += `<div class="lat-quote-block" dir="ltr">${formatSmartItalicHtml(formatted)}</div>`;
              }
            });
            card.innerHTML = innerHtml;
            msCol.appendChild(card);
            return;
          }

          // Case B: Pure Arabic Paragraph (single or multi-line)
          if (groups.length === 1 && groups[0].type === 'ar') {
            const isBlockquote = trimmed.startsWith('>');
            const card = document.createElement('div');
            card.className = isBlockquote ? 'quote-highlight-box arabic-quote-box' : 'arabic-text';
            card.setAttribute('dir', 'rtl');
            let arContent = '';
            groups[0].lines.forEach(l => {
              arContent += formatArabicPoetryOrLine(l);
            });
            const formattedAr = fmtAlmasarAr(arContent);
            card.innerHTML = isBlockquote ? `<div class="ar-quote-block" dir="rtl">${formattedAr}</div>` : formattedAr;
            msCol.appendChild(card);
            return;
          }

          // Case C: Standard Latin or Other Paragraphs
          const p = document.createElement('p');
          
          // Fallback check if contains mostly Arabic
          const arabicChars = (para.match(/[\u0600-\u06FF]/g) || []).length;
          const latinChars = (para.match(/[a-zA-Z]/g) || []).length;
          const isMainlyArabic = !startsWithLatin && arabicChars > 0 && arabicChars >= latinChars;

          if (isMainlyArabic) {
            p.className = 'arabic-text';
            p.setAttribute('dir', 'rtl');
            const cleanText = para.replace(/^[>\s]+/, '');
            p.innerHTML = fmtAlmasarAr(formatArabicPoetryOrLine(cleanText));
          } else if (trimmed.startsWith('“') || trimmed.startsWith('"') || trimmed.startsWith('«') || trimmed.startsWith('”') || trimmed.startsWith('>')) {
            p.className = 'quote-highlight-box';
            p.innerHTML = formatQuoteText(para);
          } else {
            // Check for numbered list item (e.g. 1. **Dua Peringkat...:** Penjelasan...)
            const numMatch = para.match(/^(\d+)\.\s+\*\*(.*?)\*\*:?\s*(.*)$/);
            if (numMatch) {
              p.className = 'numbered-item-card';
              const titleHtml = formatSmartItalicHtml(numMatch[2]);
              let descHtml = formatSmartItalicHtml(numMatch[3].replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>'));
              p.innerHTML = `
                <div class="num-card-badge">${numMatch[1]}</div>
                <div class="num-card-content">
                  <div class="num-card-title">${titleHtml}</div>
                  <div class="num-card-desc">${descHtml}</div>
                </div>
              `;
            } else {
              // Standard paragraph with markdown formatting (bold, italic)
              p.className = 'reader-paragraph';
              const bolded = para.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
              p.innerHTML = formatSmartItalicHtml(bolded);
            }
          }
          msCol.appendChild(p);
        });
        biGrid.appendChild(msCol);
      }

      // ==================== KOLUM BAHASA ARAB + TTS PER PERENGGAN ====================
      if (showArCol) {
        const arCol = document.createElement('div');
        arCol.className = 'almasar-col-ar';
        arCol.setAttribute('dir', 'rtl');
        arCol.setAttribute('lang', 'ar');

        if (hasArabic) {
          const hdr = document.createElement('div');
          hdr.className = 'almasar-ar-panel-hdr';
          const arTitleLabel = sub.title_ar ? fmtAlmasarAr(sub.title_ar) : fmtAlmasarAr('النَّصُّ العَرَبِيُّ الأَصْلِيُّ');
          const rateOpts = [0.85, 0.95, 1.1].map(r =>
            `<option value="${r}" ${state.ttsRate === r ? 'selected' : ''}>${r === 0.85 ? 'Perlahan' : r === 0.95 ? 'Biasa' : 'Pantas'} (${r}x)</option>`
          ).join('');
          hdr.innerHTML = `
            <div class="almasar-ar-hdr-titles">
              <span class="almasar-ar-hdr-badge">${fmtAlmasarAr('النَّصُّ العَرَبِيُّ الأَصْلِيُّ')}</span>
              <div class="almasar-ar-hdr-sub">${arTitleLabel}</div>
            </div>
            <div class="almasar-ar-voice-controls" dir="ltr">
              <button type="button" class="hikmah-card-btn btn-listen-ar-subtopic" id="btnPlayAllArSubtopic" title="Dengar semua perenggan Arab bahagian ini secara berterusan">▶ Dengar Semua</button>
              <select id="selReaderArRate" class="almasar-ar-rate-select" aria-label="Kelajuan bacaan suara Arab">${rateOpts}</select>
            </div>
          `;
          arCol.appendChild(hdr);

          sub.arabic_paragraphs.forEach((arItem, aIdx) => {
            const arType = (typeof arItem === 'object' && arItem !== null) ? (arItem.type || 'text') : 'text';
            const rawAr = (typeof arItem === 'object' && arItem !== null) ? (arItem.text || '') : String(arItem || '');
            const displayAr = fmtAlmasarAr(rawAr);
            if (!displayAr) return;

            const row = document.createElement('div');
            row.className = `almasar-ar-para-row ar-type-${arType}`;
            row.setAttribute('data-ar-idx', String(aIdx));
            row.setAttribute('data-ar-tts', rawAr);

            const bar = document.createElement('div');
            bar.className = 'almasar-ar-para-bar';
            bar.setAttribute('dir', 'ltr');
            bar.innerHTML = `
              <button type="button" class="btn-listen-ar-para" data-ar-idx="${aIdx}" aria-label="Dengar bacaan Arab perenggan ${aIdx + 1}" title="Dengar bacaan suara Arab Fusha perenggan ini">
                <span>🔊</span><span>Dengar</span>
              </button>
            `;
            row.appendChild(bar);

            if (arType === 'heading2') {
              const h4 = document.createElement('h4');
              h4.className = 'almasar-ar-subheading';
              h4.setAttribute('dir', 'rtl');
              h4.textContent = displayAr;
              row.appendChild(h4);
            } else if (arType === 'quran') {
              const qEl = document.createElement('div');
              qEl.className = 'almasar-ar-quran-box';
              qEl.setAttribute('dir', 'rtl');
              qEl.textContent = displayAr;
              row.appendChild(qEl);
            } else if (arType === 'poetry') {
              const poEl = document.createElement('div');
              poEl.className = 'almasar-ar-poetry-box';
              poEl.setAttribute('dir', 'rtl');
              poEl.innerHTML = displayAr
                .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
                .replace(/\n/g, '<br>');
              row.appendChild(poEl);
            } else if (arType === 'quote') {
              const bqEl = document.createElement('blockquote');
              bqEl.className = 'almasar-ar-quote-box';
              bqEl.setAttribute('dir', 'rtl');
              bqEl.innerHTML = displayAr
                .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
                .replace(/\n/g, '<br>');
              row.appendChild(bqEl);
            } else {
              const pEl = document.createElement('p');
              pEl.className = 'almasar-ar-para';
              pEl.setAttribute('dir', 'rtl');
              pEl.textContent = displayAr;
              row.appendChild(pEl);
            }

            arCol.appendChild(row);
          });

          if (Array.isArray(sub.arabic_footnotes) && sub.arabic_footnotes.length > 0) {
            const arFnWrap = document.createElement('div');
            arFnWrap.className = 'almasar-ar-footnotes';
            arFnWrap.setAttribute('dir', 'rtl');
            arFnWrap.innerHTML = `
              <div class="almasar-ar-fn-title">${fmtAlmasarAr('الْهَوَامِشُ وَالْمَصَادِرُ')}</div>
              <ol class="almasar-ar-fn-list">
                ${sub.arabic_footnotes.map(afn => `<li>${fmtAlmasarAr(afn.text || '')}</li>`).join('')}
              </ol>
            `;
            arCol.appendChild(arFnWrap);
          }
          if (sub.arabic_missing_note) {
            const pNote = document.createElement('div');
            pNote.className = 'bi-ar-missing-note bi-ar-partial-note';
            pNote.setAttribute('dir', 'ltr');
            pNote.innerHTML = sub.arabic_missing_note;
            arCol.appendChild(pNote);
          }
        } else {
          const noteText = sub.arabic_missing_note
            || 'Teks Arab selari bagi bab ini dijadualkan dalam Fasa Transkripsi Teks Asal Arab (Fasa C). Pilih mod <strong>Selari M/A</strong> atau <strong>BM</strong> untuk membaca terjemahan penuh Bahasa Melayu.';
          arCol.innerHTML = `<div class="bi-ar-missing-note" dir="ltr">${noteText}</div>`;
        }
        biGrid.appendChild(arCol);
      }

      contentBody.appendChild(biGrid);

      if (showArCol && hasArabic) {
        const rateSel = contentBody.querySelector('#selReaderArRate');
        if (rateSel) {
          rateSel.addEventListener('change', (e) => {
            state.ttsRate = Number(e.target.value) || 0.95;
            localStorage.setItem('almasar_tts_rate', String(state.ttsRate));
            if (ttsAudio && !ttsAudio.paused) ttsAudio.playbackRate = state.ttsRate;
          });
        }
        const playAllArBtn = contentBody.querySelector('#btnPlayAllArSubtopic');
        if (playAllArBtn) {
          playAllArBtn.addEventListener('click', () => {
            if (arSubtopicPlaylist.active || (state.speakingScope && state.speakingScope.type === 'para')) {
              stopArabicSpeech();
              return;
            }
            const list = getPlayableArParas();
            if (!list.length) {
              showToast('Tiada teks Arab untuk dibacakan.');
              return;
            }
            arSubtopicPlaylist.list = list;
            arSubtopicPlaylist.active = true;
            playArSubtopicPlaylistAt(0);
          });
        }
        contentBody.querySelectorAll('.btn-listen-ar-para').forEach(btn => {
          btn.addEventListener('click', () => {
            const idxStr = btn.getAttribute('data-ar-idx');
            const row = btn.closest('.almasar-ar-para-row');
            const rawAr = row ? row.getAttribute('data-ar-tts') : '';
            if (!rawAr) return;
            if (state.speakingScope && state.speakingScope.type === 'para' && String(state.speakingScope.id) === String(idxStr) && !arSubtopicPlaylist.active) {
              stopArabicSpeech();
              return;
            }
            hikmahPlaylist.active = false;
            arSubtopicPlaylist.active = false;
            speakArabicText(rawAr, { type: 'para', id: String(idxStr) });
          });
        });
      }

      if (hasArabic || (sub.paragraphs && sub.paragraphs.length > 0)) {

        // ==================== SUBTOPIC FOOTNOTES SECTION (AL-MUNTALAQ DESIGN) ====================
        if (state.langMode !== 'arab' && sub.footnotes && sub.footnotes.length > 0) {
          const fnSection = document.createElement('div');
          fnSection.className = 'chapter-footnotes-section';
          fnSection.id = 'chapterFootnotes';

          fnSection.innerHTML = `
            <div class="footnotes-title-bar">
              <div class="fn-title-group">
                <div class="fn-title-icon-wrap" aria-hidden="true">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/>
                    <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>
                  </svg>
                </div>
                <div class="fn-title-text">
                  <h4>Nota Kaki & Rujukan Ilmiah</h4>
                  <span class="fn-arabic-subtitle">المراجع والهوامش</span>
                </div>
              </div>
              <span class="fn-total-pill">${sub.footnotes.length} Rujukan</span>
            </div>
            <div class="footnotes-list-box">
              ${sub.footnotes.map(fn => {
                const fId = (typeof fn === 'object' && fn !== null) ? fn.id : fn;
                let fText = (typeof fn === 'object' && fn !== null) ? (fn.text || '') : '';
                if (!fText && ch.footnotes) {
                  const found = ch.footnotes.find(f => (typeof f === 'object' ? f.id : f) == fId);
                  if (found) fText = (typeof found === 'object') ? found.text : found;
                }
                const bolded = fText.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
                const formattedBody = formatSmartItalicHtml(bolded);
                return `
                <div id="fn-item-${fId}" class="footnote-card">
                  <div class="fn-card-topbar">
                    <button type="button" class="fn-card-badge-btn" data-fn-id="${fId}" aria-label="Kembali ke perenggan [${fId}] untuk sambung bacaan" title="Kembali ke perenggan [${fId}] (Klik untuk sambung bacaan)">
                      <span class="fn-islamic-star" aria-hidden="true">❖</span>
                      <svg class="fn-badge-arrow" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                        <path d="M7.5 5L2.5 10L7.5 15" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                        <path d="M2.5 10H13.5C15.7091 10 17.5 11.7909 17.5 14V15" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                      </svg>
                      <span class="fn-card-badge-num">[${fId}]</span>
                    </button>
                  </div>
                  <div class="fn-card-body">${formattedBody}</div>
                </div>
              `;
              }).join('')}
            </div>
          `;

          contentBody.appendChild(fnSection);

          // 1. Attach interactive Click Handlers on in-text Footnote Citations (.fn-ref) (Atas-Bawah)
          contentBody.querySelectorAll('.fn-ref').forEach(el => {
            const fnId = el.getAttribute('data-fn-id');
            if (!el.id) {
              el.id = `fnref-${fnId}`;
            }
            el.setAttribute('role', 'button');
            el.setAttribute('tabindex', '0');
            el.title = el.getAttribute('title') || `Lihat Nota Kaki [${fnId}]`;

            el.addEventListener('keydown', (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                el.click();
              }
            });
            el.addEventListener('click', (e) => {
              e.preventDefault();
              const targetFn = document.getElementById(`fn-item-${fnId}`);
              if (targetFn) {
                targetFn.scrollIntoView({ behavior: 'smooth', block: 'center' });
                targetFn.classList.remove('fn-highlight');
                void targetFn.offsetWidth; // trigger reflow for animation
                targetFn.classList.add('fn-highlight');
                setTimeout(() => targetFn.classList.remove('fn-highlight'), 3000);
              }
              const fnData = sub.footnotes ? sub.footnotes.find(f => (typeof f === 'object' ? f.id : f) == fnId) : null;
              let toastText = (fnData && typeof fnData === 'object') ? fnData.text : '';
              if (!toastText && ch.footnotes) {
                const foundCh = ch.footnotes.find(f => (typeof f === 'object' ? f.id : f) == fnId);
                if (foundCh) toastText = (typeof foundCh === 'object') ? foundCh.text : foundCh;
              }
              if (toastText) {
                showToast(`[${fnId}] ${toastText.replace(/\*/g, '')}`);
              }
            });
          });

          // 2. Attach Click Handlers to the Left Badge Button (.fn-card-badge-btn) to jump back to text (Bawah-Atas)
          contentBody.querySelectorAll('.fn-card-badge-btn, .fn-back-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
              e.preventDefault();
              const fnId = btn.getAttribute('data-fn-id');
              const targetRef = document.getElementById(`fnref-${fnId}`) || contentBody.querySelector(`.fn-ref[data-fn-id="${fnId}"]`);
              if (targetRef) {
                targetRef.scrollIntoView({ behavior: 'smooth', block: 'center' });

                // Denyutan warna emas/hijau pada nombor rujukan dalam perenggan
                targetRef.classList.remove('fn-ref-return-highlight');
                void targetRef.offsetWidth; // trigger reflow
                targetRef.classList.add('fn-ref-return-highlight');
                setTimeout(() => targetRef.classList.remove('fn-ref-return-highlight'), 3200);

                // Kilauan lembut pada perenggan agar mudah menyambung bacaan
                const parentBlock = targetRef.closest('.reader-paragraph, .reader-quran-box, .quote-highlight-box, .arabic-text, p');
                if (parentBlock) {
                  parentBlock.classList.remove('para-return-glow');
                  void parentBlock.offsetWidth;
                  parentBlock.classList.add('para-return-glow');
                  setTimeout(() => parentBlock.classList.remove('para-return-glow'), 2500);
                }

                showToast(`Kembali ke perenggan [${fnId}] • Sila sambung bacaan 📖`);
              } else {
                showToast(`Perenggan rujukan [${fnId}] tidak ditemui pada paparan ini.`);
              }
            });
          });
        }
      } else {
        contentBody.innerHTML = '<p class="text-muted">Tiada teks lanjutan bagi bahagian ini.</p>';
      }
    } else {
      // LAYER 2: Structured Exclusive Summary (Enjin Matang & Terpelihara)
      const summaryBox = document.createElement('div');
      summaryBox.className = 'summary-container';

      if (sub.summary && sub.summary.trim() !== '') {
        const subDisplayNumber = state.currentSubtopic + 1;
        let displaySubTitle = sub.title;
        const cleanChName = ch.title.replace(/^BAB\s+\d+:\s*/i, '').replace(/^MUKADIMAH:\s*/i, '').trim();

        const renderedContent = renderStructuredSummaryHtml(sub.summary);

        const subArMatch = displaySubTitle.match(/^(.*?)\s*(\([\u0600-\u06FF\s\.\,\?\:\!ـ]+\))\s*$/);
        let formattedSummaryHeaderTitle;
        if (subArMatch) {
          const latinPart = subArMatch[1].toUpperCase();
          const arPart = subArMatch[2];
          const arStyled = arPart.replace(/\(([\u0600-\u06FF\s\.\,\?\:\!ـ]+)\)/, '(<span class="arabic-inline-almarai" dir="rtl">$1</span>)');
          formattedSummaryHeaderTitle = `INTISARI &amp; FIQH HARAKI: SUBTOPIK ${subDisplayNumber} — ${latinPart} ${arStyled}`;
        } else {
          formattedSummaryHeaderTitle = `INTISARI &amp; FIQH HARAKI: SUBTOPIK ${subDisplayNumber} — ${displaySubTitle.toUpperCase()}`;
        }

        summaryBox.innerHTML = `
          <div class="summary-header-card">
            <div class="summary-header-top">
              <span class="summary-header-badge">${ch.number ? ch.number.toUpperCase() : 'BAB'} • SUBTOPIK ${subDisplayNumber}</span>
              <span class="summary-layer-badge">⚡ Layer 2: Ringkasan Eksklusif</span>
            </div>
            <h3 class="summary-header-title">
              ${formattedSummaryHeaderTitle}
            </h3>
            <div class="summary-header-meta">
              ${ch.number}: ${cleanChName} — Fiqh Perancangan &amp; Polisi Harakah
            </div>
          </div>
          <div class="summary-body">
            ${renderedContent}
          </div>
        `;
      } else {
        summaryBox.innerHTML = `
          <div style="text-align: center; padding: 2.5rem; background: rgba(15, 23, 42, 0.4); border-radius: 12px; border: 1px dashed rgba(56, 189, 248, 0.3);">
            <div style="font-size: 2.2rem; margin-bottom: 0.75rem;">📖</div>
            <p style="color: var(--gold-light); font-weight: 700; font-size: 1.15rem; margin-bottom: 0.5rem;">Ringkasan Eksklusif Sedang Dimurnikan</p>
            <p style="color: var(--text-muted); font-size: 0.95rem; line-height: 1.6;">Sahabat boleh meneliti versi lengkap terjemahan penuh (Layer 1) sementara intisari ilmiah bahagian ini diselaraskan sepenuhnya.</p>
          </div>
        `;
      }
      contentBody.appendChild(summaryBox);
    }

    // Paparan Jalur Mutiara Hikmah Bab / Bahagian Ini (jika ada mutiara hikmah berkaitan)
    const currentSubQuotes = allHikmahQuotes.filter(q => 
      (q.subtopicId && q.subtopicId === sub.id) ||
      (q.chapterIndex === state.currentChapter && q.subtopicIndex === state.currentSubtopic)
    );
    if (currentSubQuotes.length > 0 && (state.layer === 'layer1' || state.layer === 'layer2')) {
      const chHikmahWrap = document.createElement('div');
      chHikmahWrap.className = 'chapter-hikmah-box';
      chHikmahWrap.innerHTML = `
        <div class="chapter-hikmah-title">
          <span>💎</span>
          <span>Mutiara Hikmah Topik Ini (${currentSubQuotes.length} Mutiara Emas)</span>
          <div style="margin-left:auto;display:flex;gap:6px;flex-wrap:wrap;">
            ${(currentSubQuotes[0].arabic || currentSubQuotes[0].quote_ar) ? '<button type="button" class="hikmah-card-btn" id="btnSpeakSubHikmah" title="Dengar bacaan teks Arab mutiara topik ini">🔊 Dengar Arab</button>' : ''}
            <button type="button" class="hikmah-card-btn" id="btnViewChapterHikmah" style="color: var(--gold-light); border-color: rgba(212, 175, 55, 0.4);">
              Buka Semua Mutiara →
            </button>
          </div>
        </div>
        <div style="font-size: 0.95rem; line-height: 1.7; color: var(--text-main);">
          <span class="hikmah-speaker-pill" style="font-size: 0.78rem; margin-bottom: 6px;">👤 ${currentSubQuotes[0].speaker}</span>
          <div style="margin-top: 6px;">${formatHikmahQuote(currentSubQuotes[0].quote)}</div>
        </div>
      `;
      contentBody.appendChild(chHikmahWrap);

      const btnSpeakSub = chHikmahWrap.querySelector('#btnSpeakSubHikmah');
      const subAr = (currentSubQuotes[0].arabic || currentSubQuotes[0].quote_ar || '').trim();
      if (btnSpeakSub && subAr) {
        btnSpeakSub.addEventListener('click', () => {
          const sid = String(currentSubQuotes[0].id || 'sub0');
          if (state.speakingScope && state.speakingScope.type === 'subtopic' && state.speakingScope.id === sid) {
            stopArabicSpeech();
            return;
          }
          hikmahPlaylist.active = false;
          speakArabicText(subAr, { type: 'subtopic', id: sid });
        });
      }
      const btnViewAll = chHikmahWrap.querySelector('#btnViewChapterHikmah');
      if (btnViewAll) {
        btnViewAll.addEventListener('click', () => {
          setLayer('layer3');
        });
      }
    }

    // Render chapter/group interactive quiz at bottom of reader
    renderChapterEndQuiz(ch);

    // Update Bottom Navigation buttons
    updateBottomNav();

    // Sorotan Carian Dalam Laman & Navigasi Baris (In-Page Search Highlight)
    if (state.activeSearchQuery && (state.layer === 'layer1' || state.layer === 'layer2')) {
      let matchCount = highlightTextInElement(contentBody, state.activeSearchQuery);

      // Jika tiada padanan dalam mod semasa, semak mod satu lagi secara automatik
      if (matchCount === 0) {
        const otherLayer = (state.layer === 'layer1') ? 'layer2' : 'layer1';
        const ch = data.chapters[state.currentChapter];
        const sub = ch ? ch.subtopics[state.currentSubtopic] : null;
        let foundInOther = false;

        if (sub) {
          if (otherLayer === 'layer2') {
            if ((sub.summary || '').toLowerCase().includes(state.activeSearchQuery.toLowerCase())) {
              foundInOther = true;
            }
          } else {
            if (sub.paragraphs && sub.paragraphs.some(p => p.toLowerCase().includes(state.activeSearchQuery.toLowerCase()))) {
              foundInOther = true;
            }
          }
        }

        if (foundInOther) {
          setLayer(otherLayer);
          showToast(`Kata kunci ditemui dalam ${otherLayer === 'layer2' ? 'Ringkasan Eksklusif' : 'Versi Lengkap'}`);
          return;
        }
      }

      if (matchCount > 0) {
        showFloatingSearchToolbar(state.activeSearchQuery, matchCount);
        setTimeout(() => {
          focusSearchMatch(0);
        }, 180);
      } else if (state.searchResults && state.searchResults.length > 0) {
        // Kekalkan bar navigasi carian topik berbaki walaupun tiada padanan langsung dalam subtopik ini
        showFloatingSearchToolbar(state.activeSearchQuery, 0);
      } else {
        removeFloatingSearchToolbar();
      }
    } else {
      removeFloatingSearchToolbar();
    }
  }

  // ================= IN-PAGE SEARCH HIGHLIGHTING (Penyelidikan Lapangan) =================
  function highlightTextInElement(element, query) {
    if (!query || !element) return 0;
    removeHighlightsInElement(element);

    const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const flexible = escaped.replace(/['\u2018\u2019\u02bb\u02bc`]/g, "['\\u2018\\u2019\\u02bb\\u02bc`]");
    const regex = new RegExp(`(${flexible})`, 'gi');
    const textNodes = [];
    const walk = document.createTreeWalker(
      element,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode: function(node) {
          if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
          const parent = node.parentElement;
          if (parent && (
            parent.tagName === 'SCRIPT' ||
            parent.tagName === 'STYLE' ||
            parent.classList.contains('content-search-match') ||
            parent.classList.contains('chapter-hikmah-box') ||
            parent.closest('.chapter-hikmah-box')
          )) {
            return NodeFilter.FILTER_REJECT;
          }
          return NodeFilter.FILTER_ACCEPT;
        }
      }
    );

    let node;
    while ((node = walk.nextNode())) {
      if (regex.test(node.nodeValue)) {
        textNodes.push(node);
      }
      regex.lastIndex = 0;
    }

    let matchCount = 0;
    textNodes.forEach(tNode => {
      const parent = tNode.parentNode;
      if (!parent) return;
      const text = tNode.nodeValue;
      const parts = text.split(regex);

      const fragment = document.createDocumentFragment();
      for (let i = 0; i < parts.length; i++) {
        if (regex.test(parts[i])) {
          const mark = document.createElement('mark');
          mark.className = 'content-search-match';
          mark.setAttribute('data-match-idx', matchCount);
          mark.textContent = parts[i];
          fragment.appendChild(mark);
          matchCount++;
        } else if (parts[i]) {
          fragment.appendChild(document.createTextNode(parts[i]));
        }
        regex.lastIndex = 0;
      }
      parent.replaceChild(fragment, tNode);
    });

    return matchCount;
  }

  function removeHighlightsInElement(element) {
    if (!element) return;
    const marks = element.querySelectorAll('mark.content-search-match');
    marks.forEach(mark => {
      const parent = mark.parentNode;
      if (parent) {
        parent.replaceChild(document.createTextNode(mark.textContent), mark);
        parent.normalize();
      }
    });
  }

  function focusSearchMatch(idx) {
    const marks = contentBody.querySelectorAll('mark.content-search-match');
    if (!marks || marks.length === 0) return;

    marks.forEach(m => m.classList.remove('active-match'));

    const safeIdx = (idx + marks.length) % marks.length;
    state.activeMatchIndex = safeIdx;

    const targetMark = marks[safeIdx];
    if (targetMark) {
      targetMark.classList.add('active-match');

      // Auto-buka details / accordion jika match berada di dalamnya
      const parentDetails = targetMark.closest('details');
      if (parentDetails) {
        parentDetails.open = true;
      }

      targetMark.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    const countEl = document.getElementById('sfbCount');
    if (countEl) {
      countEl.textContent = `${safeIdx + 1}/${marks.length}`;
    }
  }

  function showFloatingSearchToolbar(query, totalMatches) {
    removeFloatingSearchToolbar();

    // Pastikan senarai hasil sentiasa diisi jika ada activeSearchQuery
    if ((!state.searchResults || state.searchResults.length === 0) && query) {
      performSearch(query);
    }
    const totalTopics = state.searchResults ? state.searchResults.length : 0;
    let curTopicIdx = state.currentSearchResultIndex;
    if (curTopicIdx < 0 && state.searchResults && state.searchResults.length > 0) {
      curTopicIdx = state.searchResults.findIndex(r => r.chIdx === state.currentChapter && r.sIdx === state.currentSubtopic);
      if (curTopicIdx >= 0) state.currentSearchResultIndex = curTopicIdx;
    }

    const hasMultiTopics = totalTopics > 0;
    const topicLabel = hasMultiTopics ? `📋 Hasil (${Math.max(1, curTopicIdx + 1)}/${totalTopics})` : `📋 Hasil Carian`;

    const bar = document.createElement('div');
    bar.className = 'search-floating-bar';
    bar.id = 'searchFloatingBar';
    bar.innerHTML = `
      <div class="sfb-badge">
        <span class="sfb-icon">🔍</span>
        <span class="sfb-text">"<span class="sfb-query" title="${query}">${query}</span>"</span>
        <span class="sfb-count" id="sfbCount" title="Kedudukan baris dalam subtopik ini">${totalMatches > 0 ? `1/${totalMatches}` : `0/0`}</span>
      </div>
      <div class="sfb-actions">
        <button class="sfb-btn" id="sfbPrevBtn" title="Baris Sebelumnya Dalam Subtopik Ini" aria-label="Baris Sebelumnya" ${totalMatches <= 1 ? 'disabled' : ''}>▲</button>
        <button class="sfb-btn" id="sfbNextBtn" title="Baris Seterusnya Dalam Subtopik Ini" aria-label="Baris Seterusnya" ${totalMatches <= 1 ? 'disabled' : ''}>▼</button>
        
        ${hasMultiTopics ? `
          <div class="sfb-divider"></div>
          <button class="sfb-topic-btn" id="sfbTopicListBtn" title="Buka Semula Senarai Semua ${totalTopics} Hasil Carian">${topicLabel}</button>
          <button class="sfb-btn" id="sfbPrevTopicBtn" title="Subtopik Hasil Carian Sebelumnya" aria-label="Subtopik Sebelumnya" ${curTopicIdx <= 0 ? 'disabled' : ''}>⏮</button>
          <button class="sfb-btn" id="sfbNextTopicBtn" title="Subtopik Hasil Carian Seterusnya" aria-label="Subtopik Seterusnya" ${curTopicIdx >= totalTopics - 1 ? 'disabled' : ''}>⏭</button>
        ` : ''}

        <div class="sfb-divider"></div>
        <button class="sfb-btn sfb-close-btn" id="sfbCloseBtn" title="Padam Sorotan & Tutup" aria-label="Padam Sorotan">✕</button>
      </div>
    `;

    document.body.appendChild(bar);

    const prevBtn = bar.querySelector('#sfbPrevBtn');
    const nextBtn = bar.querySelector('#sfbNextBtn');
    const topicListBtn = bar.querySelector('#sfbTopicListBtn');
    const prevTopicBtn = bar.querySelector('#sfbPrevTopicBtn');
    const nextTopicBtn = bar.querySelector('#sfbNextTopicBtn');
    const closeBtn = bar.querySelector('#sfbCloseBtn');

    if (prevBtn) {
      prevBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        focusSearchMatch(state.activeMatchIndex - 1);
      });
    }

    if (nextBtn) {
      nextBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        focusSearchMatch(state.activeMatchIndex + 1);
      });
    }

    if (topicListBtn) {
      topicListBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (state.searchResults && state.searchResults.length > 0) {
          renderSearchResults(state.searchResults, state.activeSearchQuery);
        } else if (state.activeSearchQuery) {
          performSearch(state.activeSearchQuery);
        }
        searchOverlay.classList.add('open');
      });
    }

    if (prevTopicBtn) {
      prevTopicBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (state.searchResults && curTopicIdx > 0) {
          const prevRes = state.searchResults[curTopicIdx - 1];
          state.currentSearchResultIndex = curTopicIdx - 1;
          navigateTo(prevRes.chIdx, prevRes.sIdx, prevRes.targetLayer || 'layer1');
        }
      });
    }

    if (nextTopicBtn) {
      nextTopicBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (state.searchResults && curTopicIdx < totalTopics - 1) {
          const nextRes = state.searchResults[curTopicIdx + 1];
          state.currentSearchResultIndex = curTopicIdx + 1;
          navigateTo(nextRes.chIdx, nextRes.sIdx, nextRes.targetLayer || 'layer1');
        }
      });
    }

    if (closeBtn) {
      closeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        state.activeSearchQuery = null;
        state.searchResults = [];
        state.currentSearchResultIndex = -1;
        searchInput.value = '';
        removeFloatingSearchToolbar();
        removeHighlightsInElement(contentBody);
      });
    }
  }

  function removeFloatingSearchToolbar() {
    const existing = document.getElementById('searchFloatingBar');
    if (existing) {
      existing.remove();
    }
  }

  // Format Arabic poetry couplet (Sadr & 'Ajuz) or single Arabic line
  function formatArabicPoetryOrLine(rawLine) {
    if (!rawLine) return '';
    const clean = rawLine.replace(/^[>\s]+/, '').trim();
    const cleanNoMd = clean.replace(/\*\*(.*?)\*\*/g, '$1');

    // Check if it is a classical poetry couplet with separator (..., …, .. ..)
    const sepMatch = cleanNoMd.match(/^(.*?)\s*(\.{2,4}|…|\.\.\s+\.\.)\s*(.*?)$/);
    if (sepMatch) {
      const sadr = sepMatch[1].trim();
      const dots = sepMatch[2].trim();
      const ajuz = sepMatch[3].trim();
      const sadrAr = (sadr.match(/[\u0600-\u06FF]/g) || []).length;
      const ajuzAr = (ajuz.match(/[\u0600-\u06FF]/g) || []).length;
      if (sadrAr >= 3 && ajuzAr >= 3 && sadr.length <= 85 && ajuz.length <= 85) {
        return `
          <div class="ar-verse-couplet" dir="rtl">
            <span class="ar-sadr" dir="rtl">${sadr}</span>
            <span class="ar-verse-dots" aria-hidden="true">...</span>
            <span class="ar-ajuz" dir="rtl">${ajuz}</span>
          </div>
        `;
      }
    }
    return `<div class="ar-single-line" dir="rtl">${cleanNoMd}</div>`;
  }

  function formatQuoteText(text) {
    if (!text) return '';
    // Protect HTML tags (especially <span class="fn-ref"...> so attributes like title are untouched)
    const tokens = [];
    let formatted = text.replace(/<[^>]+>/g, (match) => {
      tokens.push(match);
      return `___HTML_TOKEN_${tokens.length - 1}___`;
    });

    // Highlight potential names (dengan ejaan standard kemas kini)
    const names = [
      'Imam Hasan al-Banna', 'Hasan al-Banna', 'Sayid Qutb', 
      'Umar bin al-Khattab', 'Abu al-Dardak', 'Abu ad-Darda\'', 
      'Ibn al-Qayyim', 'Ibnu Taimiyah', 'Imam Ahmad', 
      'Yahya bin Mu\'az', 'Abdullah bin Wahab', 'al-Ma’mun', 
      'Rasulullah SAW', 'Rasulullah SAW', 'Nabi SAW', 
      'Iqbal', 'Muhammad Iqbal', 'Hasan al-Hudhaibi'
    ];
    names.forEach(name => {
      const regex = new RegExp(`(${name})`, 'gi');
      formatted = formatted.replace(regex, '<span class="tokoh-name">$1</span>');
    });

    // Format Arabic quote brackets « ... » without italics (hanya RTL jika dominan Arab)
    formatted = formatted.replace(/«\s*(.*?)\s*»/g, (match, p1) => {
      const arCount = (p1.match(/[\u0600-\u06FF]/g) || []).length;
      const latCount = (p1.match(/[a-zA-Z]/g) || []).length;
      if (arCount > 0 && arCount >= latCount) {
        return `<span class="ar-quote" dir="rtl" style="font-style: normal !important; transform: none !important; font-family: 'Amiri', serif;">« ${p1} »</span>`;
      }
      return `« ${p1} »`;
    });

    // Restore protected HTML tags
    return formatted.replace(/___HTML_TOKEN_(\d+)___/g, (_, i) => tokens[parseInt(i, 10)]);
  }

  // 7. Bottom Navigation (Prev / Next)
  function updateBottomNav() {
    if (state.layer === 'layer3' || state.layer === 'layer4') {
      prevSubBtn.disabled = false;
      nextSubBtn.disabled = false;
      prevSubBtn.innerHTML = '← Baca Versi Lengkap';
      prevSubBtn.title = 'Buka Versi Lengkap Topik Semasa';
      nextSubBtn.innerHTML = 'Baca Ringkasan Topik →';
      nextSubBtn.title = 'Buka Ringkasan Topik Semasa';
      return;
    }

    const ch = data.chapters[state.currentChapter];
    
    // Check Previous
    if (state.currentSubtopic > 0) {
      prevSubBtn.disabled = false;
      prevSubBtn.innerHTML = `← ${ch.subtopics[state.currentSubtopic - 1].title}`;
    } else if (state.currentChapter > 0) {
      const prevCh = data.chapters[state.currentChapter - 1];
      prevSubBtn.disabled = false;
      prevSubBtn.innerHTML = `← ${prevCh.title}`;
    } else {
      prevSubBtn.disabled = true;
      prevSubBtn.innerHTML = `← Permulaan Kitab`;
    }

    // Check Next
    if (state.currentSubtopic < ch.subtopics.length - 1) {
      nextSubBtn.disabled = false;
      nextSubBtn.innerHTML = `${ch.subtopics[state.currentSubtopic + 1].title} →`;
    } else if (state.currentChapter < data.chapters.length - 1) {
      const nextCh = data.chapters[state.currentChapter + 1];
      nextSubBtn.disabled = false;
      nextSubBtn.innerHTML = `${nextCh.title} →`;
    } else {
      nextSubBtn.disabled = true;
      nextSubBtn.innerHTML = `Tamat Kitab →`;
    }
  }

  prevSubBtn.addEventListener('click', () => {
    if (state.layer === 'layer3' || state.layer === 'layer4') {
      setLayer('layer1');
      return;
    }
    if (state.currentSubtopic > 0) {
      navigateTo(state.currentChapter, state.currentSubtopic - 1);
    } else if (state.currentChapter > 0) {
      const prevChIdx = state.currentChapter - 1;
      const lastSubIdx = data.chapters[prevChIdx].subtopics.length - 1;
      navigateTo(prevChIdx, lastSubIdx);
    }
  });

  nextSubBtn.addEventListener('click', () => {
    if (state.layer === 'layer3' || state.layer === 'layer4') {
      setLayer('layer2');
      return;
    }
    const ch = data.chapters[state.currentChapter];
    if (state.currentSubtopic < ch.subtopics.length - 1) {
      navigateTo(state.currentChapter, state.currentSubtopic + 1);
    } else if (state.currentChapter < data.chapters.length - 1) {
      navigateTo(state.currentChapter + 1, 0);
    }
  });

  // 8. Layer Switching (Lengkap vs Ringkasan vs Modul & Peta vs Hikmah vs Glosari vs Kuiz vs Arkib)
  function setLayer(layerName) {
    if (layerName !== state.layer) stopArabicSpeech();
    state.layer = layerName;
    localStorage.setItem('almasar_layer', layerName);

    layerBtnLengkap.classList.toggle('active', layerName === 'layer1');
    layerBtnRingkasan.classList.toggle('active', layerName === 'layer2');
    if (layerBtnModul) {
      layerBtnModul.classList.toggle('active', layerName === 'layer5');
      layerBtnModul.setAttribute('aria-selected', layerName === 'layer5');
    }
    if (layerBtnHikmah) {
      layerBtnHikmah.classList.toggle('active', layerName === 'layer3');
      layerBtnHikmah.setAttribute('aria-selected', layerName === 'layer3');
    }
    if (layerBtnGlosari) {
      layerBtnGlosari.classList.toggle('active', layerName === 'layer6');
      layerBtnGlosari.setAttribute('aria-selected', layerName === 'layer6');
    }
    if (layerBtnKuiz) {
      layerBtnKuiz.classList.toggle('active', layerName === 'layer4');
      layerBtnKuiz.setAttribute('aria-selected', layerName === 'layer4');
    }
    if (layerBtnArkib) {
      layerBtnArkib.classList.toggle('active', layerName === 'layer7');
      layerBtnArkib.setAttribute('aria-selected', layerName === 'layer7');
    }
    layerBtnLengkap.setAttribute('aria-selected', layerName === 'layer1');
    layerBtnRingkasan.setAttribute('aria-selected', layerName === 'layer2');

    applyAlmasarLangUi();
    renderContent();
    let toastText = 'Mod Paparan: Versi Penuh';
    if (layerName === 'layer2') toastText = 'Mod Paparan: Ringkasan Eksklusif';
    if (layerName === 'layer3') toastText = 'Mod Mutiara Hikmah Dakwah dibuka 💎';
    if (layerName === 'layer4') toastText = 'Mod Kuiz Interaktif 5 Jenis dibuka 📝';
    if (layerName === 'layer5') toastText = 'Mod Modul & Peta Konsep dibuka 🗺️';
    if (layerName === 'layer6') toastText = 'Mod Glosari Istilah dibuka 📚';
    if (layerName === 'layer7') toastText = 'Mod Nota Kaki, Tokoh & Arkib dibuka 🗂️';
    showToast(toastText);
  }

  layerBtnLengkap.addEventListener('click', () => setLayer('layer1'));
  layerBtnRingkasan.addEventListener('click', () => setLayer('layer2'));
  if (layerBtnModul) layerBtnModul.addEventListener('click', () => setLayer('layer5'));
  if (layerBtnHikmah) layerBtnHikmah.addEventListener('click', () => setLayer('layer3'));
  if (layerBtnGlosari) layerBtnGlosari.addEventListener('click', () => setLayer('layer6'));
  if (layerBtnKuiz) layerBtnKuiz.addEventListener('click', () => setLayer('layer4'));
  if (layerBtnArkib) layerBtnArkib.addEventListener('click', () => setLayer('layer7'));

  // Keyboard accessibility (ArrowLeft / ArrowRight / Home / End) for tablist
  const tabButtonsList = Array.from(document.querySelectorAll('.layer-switcher [role="tab"]'));
  tabButtonsList.forEach((tab, idx) => {
    tab.addEventListener('keydown', (e) => {
      let nxtIdx = null;
      if (e.key === 'ArrowRight') nxtIdx = (idx + 1) % tabButtonsList.length;
      else if (e.key === 'ArrowLeft') nxtIdx = (idx - 1 + tabButtonsList.length) % tabButtonsList.length;
      else if (e.key === 'Home') nxtIdx = 0;
      else if (e.key === 'End') nxtIdx = tabButtonsList.length - 1;
      if (nxtIdx !== null) {
        e.preventDefault();
        tabButtonsList[nxtIdx].focus();
        tabButtonsList[nxtIdx].click();
      }
    });
  });
  if (sidebarHikmahBtn) {
    sidebarHikmahBtn.addEventListener('click', () => {
      setLayer('layer3');
      if (state.mobileNavOpen) {
        toggleMobileNav(false);
      }
    });
  }

  // 9. Theme Switching (Dark -> Cerah Kertas -> Sepia Malam)
  const THEME_CYCLE = ['dark', 'light', 'sepia'];
  const THEME_LABELS = { dark: 'Gelap Obsidian', light: 'Cerah Kertas', sepia: 'Sepia Malam' };
  function updateThemeIcon() {
    if (state.theme === 'dark') themeToggleBtn.innerHTML = '☀️';
    else if (state.theme === 'light') themeToggleBtn.innerHTML = '📜';
    else themeToggleBtn.innerHTML = '🌙';
  }

  themeToggleBtn.addEventListener('click', () => {
    const idx = THEME_CYCLE.indexOf(state.theme);
    state.theme = THEME_CYCLE[(idx + 1) % THEME_CYCLE.length];
    applyThemeAttrs(state.theme);
    localStorage.setItem('almasar_theme', state.theme);
    updateThemeIcon();
    showToast(`Tema ${THEME_LABELS[state.theme]} Diaktifkan`);
  });

  // 10. Font Size Adjustments
  function applyFontSize() {
    document.documentElement.style.setProperty('--font-base', `${state.fontSize}rem`);
    localStorage.setItem('almasar_fontsize', state.fontSize.toString());
  }

  fontIncBtn.addEventListener('click', () => {
    if (state.fontSize < 1.4) {
      state.fontSize += 0.08;
      applyFontSize();
    }
  });

  fontDecBtn.addEventListener('click', () => {
    if (state.fontSize > 0.85) {
      state.fontSize -= 0.08;
      applyFontSize();
    }
  });

  fontResetBtn.addEventListener('click', () => {
    state.fontSize = 1.05;
    applyFontSize();
    showToast('Saiz Fon Ditetapkan Semula');
  });

  // 11. Bookmarks Management
  function getBookmarkKey() {
    return `${state.currentChapter}_${state.currentSubtopic}`;
  }

  function updateBookmarkBtnStatus() {
    const key = getBookmarkKey();
    const isBookmarked = state.bookmarks.includes(key);
    bookmarkBtn.innerHTML = isBookmarked ? '★ Disimpan' : '☆ Tanda Buku';
    bookmarkBtn.style.color = isBookmarked ? 'var(--gold-light)' : 'var(--text-muted)';
  }

  bookmarkBtn.addEventListener('click', () => {
    const key = getBookmarkKey();
    const idx = state.bookmarks.indexOf(key);
    if (idx > -1) {
      state.bookmarks.splice(idx, 1);
      showToast('Tanda buku dipadam');
    } else {
      state.bookmarks.push(key);
      showToast('Bahagian berjaya ditanda!');
    }
    localStorage.setItem('almasar_bookmarks', JSON.stringify(state.bookmarks));
    updateBookmarkBtnStatus();
  });

  // 12. Copy Link / Content (Dimatikan untuk teks bacaan bagi melindungi hak karya)
  if (copyBtn) {
    copyBtn.addEventListener('click', () => {
      if (state.layer === 'layer3') {
        const item = allHikmahQuotes[currentFeaturedHikmahIndex] || allHikmahQuotes[0];
        if (item) copyHikmahToClipboard(item);
      }
    });
  }

  // =========================================================================
  // KESELAMATAN KANDUNGAN: SEKAT KLIK-KANAN, SALIN & PINTASAN KEYBOARD
  // =========================================================================
  document.addEventListener('contextmenu', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) return;
    e.preventDefault();
    showToast('Kandungan dilindungi. Sila baca secara terus dalam aplikasi 📖');
  });

  document.addEventListener('copy', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) return;
    e.preventDefault();
    showToast('Fungsi salin dimatikan bagi memelihara integriti naskhah ilmiah 🛡️');
  });

  document.addEventListener('cut', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) return;
    e.preventDefault();
  });

  document.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) return;
    // Sekat Ctrl+C, Ctrl+A, Ctrl+U, Ctrl+S, dsb. (dan Meta/Cmd pada Mac)
    if ((e.ctrlKey || e.metaKey) && ['c', 'C', 'a', 'A', 'u', 'U', 's', 'S'].includes(e.key)) {
      e.preventDefault();
      if (['c', 'C', 'a', 'A'].includes(e.key)) {
        showToast('Fungsi salin dimatikan bagi memelihara integriti naskhah ilmiah 🛡️');
      }
    }
  });

  // 13. Search Engine
  searchInput.addEventListener('input', (e) => {
    const query = e.target.value.trim().toLowerCase();
    if (query.length < 2) {
      searchOverlay.classList.remove('open');
      return;
    }
    performSearch(query);
  });

  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const query = e.target.value.trim().toLowerCase();
      if (query.length >= 2) {
        performSearch(query);
        const firstItem = searchResultsList.querySelector('.search-result-item');
        if (firstItem) {
          firstItem.click();
        }
      }
    }
  });

  function normalizeSearchText(str) {
    return (str || '')
      .toLowerCase()
      .replace(ALMASAR_TASHKIL_RE, '')
      .replace(/\u0640/g, '')
      .replace(/[\u0622\u0623\u0625\u0671]/g, '\u0627')
      .replace(/\u0649/g, '\u064A')
      .replace(/\u0629/g, '\u0647')
      .replace(/[\u2018\u2019\u02bb\u02bc`]/g, "'");
  }

  function getApostropheRegex(query) {
    const cleanQ = String(query || '').replace(ALMASAR_TASHKIL_RE, '').replace(/\u0640/g, '');
    if (/[\u0621-\u064A]/.test(cleanQ)) {
      const arTash = '[\\u0610-\\u061A\\u064B-\\u065F\\u0670\\u06D6-\\u06ED\\u0640]*';
      const pattern = Array.from(cleanQ).map(ch => {
        if ('اأإآٱ'.includes(ch)) return `[اأإآٱ]${arTash}`;
        if ('يى'.includes(ch)) return `[يى]${arTash}`;
        if ('ةه'.includes(ch)) return `[ةه]${arTash}`;
        if (/[\u0621-\u064A]/.test(ch)) return `${ch}${arTash}`;
        if (/\s/.test(ch)) return '\\s+';
        return ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      }).join('');
      return new RegExp(`(${pattern})`, 'gi');
    }
    const escaped = (query || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const flexible = escaped.replace(/['\u2018\u2019\u02bb\u02bc`]/g, "['\\u2018\\u2019\\u02bb\\u02bc`]");
    return new RegExp(`(${flexible})`, 'gi');
  }

  function performSearch(query) {
    const results = [];
    const normQuery = normalizeSearchText(query);
    if (!normQuery) return;

    data.chapters.forEach((ch, chIdx) => {
      ch.subtopics.forEach((sub, sIdx) => {
        let foundInParas = false;

        // 1. KEUTAMAAN UTAMA (DEFAULT): Versi Penuh (Layer 1)
        if (sub.paragraphs) {
          for (let p of sub.paragraphs) {
            const normP = normalizeSearchText(p);
            if (normP.includes(normQuery)) {
              const startIdx = Math.max(0, normP.indexOf(normQuery) - 40);
              const snippet = p.substring(startIdx, startIdx + 140);
              results.push({
                chIdx,
                sIdx,
                targetLayer: 'layer1',
                layerLabel: 'Versi Penuh',
                title: `${ch.number}: ${sub.title}`,
                snippet: highlightText(snippet, query),
                chTitle: ch.title
              });
              foundInParas = true;
              break;
            }
          }
        }

        // 1b. Padanan teks Arab (peka-tidak-tasykil)
        if (!foundInParas && Array.isArray(sub.arabic_paragraphs)) {
          for (let ap of sub.arabic_paragraphs) {
            const apRaw = (typeof ap === 'object' && ap !== null) ? (ap.text || '') : String(ap || '');
            const normAp = normalizeSearchText(apRaw);
            if (normAp.includes(normQuery)) {
              const arVis = fmtAlmasarAr(apRaw);
              const normVis = normalizeSearchText(arVis);
              const startIdx = Math.max(0, normVis.indexOf(normQuery) - 25);
              const snippet = arVis.substring(startIdx, startIdx + 120);
              results.push({
                chIdx,
                sIdx,
                targetLayer: 'layer1',
                layerLabel: 'Teks Arab',
                title: `${ch.number}: ${sub.title}`,
                snippet: `<span dir="rtl">${highlightText(snippet, query)}</span>`,
                chTitle: ch.title
              });
              foundInParas = true;
              break;
            }
          }
        }

        // Semak tajuk subtopik (BM & Arab) jika belum jumpa dalam perenggan
        if (!foundInParas && (
          normalizeSearchText(sub.title).includes(normQuery) ||
          (sub.title_ar && normalizeSearchText(sub.title_ar).includes(normQuery)) ||
          (sIdx === 0 && ch.title_ar && normalizeSearchText(ch.title_ar).includes(normQuery))
        )) {
          const matchedAr = (sub.title_ar && normalizeSearchText(sub.title_ar).includes(normQuery))
            || (sIdx === 0 && ch.title_ar && normalizeSearchText(ch.title_ar).includes(normQuery));
          const arTitleDisp = (sub.title_ar && normalizeSearchText(sub.title_ar).includes(normQuery)) ? sub.title_ar : ch.title_ar;
          results.push({
            chIdx,
            sIdx,
            targetLayer: 'layer1',
            layerLabel: matchedAr ? 'Teks Arab' : 'Versi Penuh',
            title: `${ch.number}: ${sub.title}`,
            snippet: matchedAr
              ? `<span dir="rtl">${highlightText(fmtAlmasarAr(arTitleDisp), query)}</span>`
              : `Tajuk sepadan: ${sub.title}`,
            chTitle: ch.title
          });
          foundInParas = true;
        }

        // 2. KEUTAMAAN KEDUA: Ringkasan Eksklusif (Layer 2)
        if (!foundInParas && sub.summary && normalizeSearchText(sub.summary).includes(normQuery)) {
          const normSum = normalizeSearchText(sub.summary);
          const startIdx = Math.max(0, normSum.indexOf(normQuery) - 40);
          const snippet = sub.summary.substring(startIdx, startIdx + 140);
          results.push({
            chIdx,
            sIdx,
            targetLayer: 'layer2',
            layerLabel: 'Ringkasan',
            title: `${ch.number}: ${sub.title}`,
            snippet: highlightText(snippet, query),
            chTitle: ch.title
          });
        }
      });
    });

    // 3. Padanan Glosari Istilah (Layer 6)
    (EXTRAS.glossary || []).forEach(g => {
      if (
        normalizeSearchText(g.term).includes(normQuery) ||
        normalizeSearchText(g.ar).includes(normQuery) ||
        normalizeSearchText(g.def).includes(normQuery)
      ) {
        results.push({
          jumpLayer: 'layer6',
          targetLayer: 'layer6',
          layerLabel: 'Glosari',
          title: `Glosari: ${g.term} (${fmtAlmasarAr(g.ar)})`,
          snippet: highlightText(g.def.substring(0, 140), query),
          extraQuery: query
        });
      }
    });

    // 4. Padanan Tokoh Ulama (Layer 7)
    (EXTRAS.scholars || []).forEach(sc => {
      if (
        normalizeSearchText(sc.name).includes(normQuery) ||
        normalizeSearchText(sc.nameAr).includes(normQuery) ||
        normalizeSearchText(sc.bio).includes(normQuery) ||
        normalizeSearchText(sc.mainWorks).includes(normQuery)
      ) {
        results.push({
          jumpLayer: 'layer7',
          targetLayer: 'layer7',
          layerLabel: 'Tokoh',
          title: `Tokoh: ${sc.name}`,
          snippet: highlightText(sc.bio.substring(0, 140), query),
          extraQuery: query
        });
      }
    });

    state.searchResults = results;
    state.activeSearchQuery = query;
    renderSearchResults(results, query);
  }

  function highlightText(text, query) {
    if (!text || !query) return text || '';
    const regex = getApostropheRegex(query);
    return text.replace(regex, '<mark>$1</mark>');
  }

  function renderSearchResults(results, query) {
    searchResultsList.innerHTML = '';
    searchCountBadge.textContent = `${results.length} padanan untuk "${query}"`;

    if (results.length === 0) {
      searchResultsList.innerHTML = `
        <div style="text-align: center; padding: 2rem; color: var(--text-muted);">
          Tiada hasil dijumpai untuk carian ini.
        </div>
      `;
    } else {
      results.forEach((res, rIdx) => {
        const isJumpExtra = Boolean(res.jumpLayer);
        const isCurrentReading = !isJumpExtra && (res.chIdx === state.currentChapter && res.sIdx === state.currentSubtopic);
        let badgeClass = 'badge-layer1';
        let badgeText = '📖 Versi Penuh';
        if (res.layerLabel === 'Ringkasan') {
          badgeClass = 'badge-layer2';
          badgeText = '📑 Ringkasan';
        } else if (res.layerLabel === 'Teks Arab') {
          badgeClass = 'badge-arabic';
          badgeText = '🕌 Teks Arab';
        } else if (res.layerLabel === 'Glosari') {
          badgeClass = 'badge-arabic';
          badgeText = '📚 Glosari';
        } else if (res.layerLabel === 'Tokoh') {
          badgeClass = 'badge-layer2';
          badgeText = '👤 Tokoh Ulama';
        }

        const item = document.createElement('div');
        item.className = 'search-result-item' + (isCurrentReading ? ' active-reading' : '');
        item.style.padding = '12px';
        item.style.borderBottom = '1px solid var(--border-card)';
        item.style.cursor = 'pointer';
        item.innerHTML = `
          <div class="search-result-title" style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px;">
            <span>${res.title}</span>
            <div style="display: flex; align-items: center; gap: 6px;">
              <span class="search-layer-badge ${badgeClass}">${badgeText}</span>
              ${isCurrentReading ? '<span class="search-result-current-badge">Sedang Dibaca 📖</span>' : ''}
            </div>
          </div>
          <div class="search-result-snippet" style="margin-top: 6px;">...${res.snippet}...</div>
        `;
        item.addEventListener('click', () => {
          searchOverlay.classList.remove('open');
          state.activeSearchQuery = query;
          state.activeMatchIndex = 0;
          state.searchResults = results;
          state.currentSearchResultIndex = rIdx;
          searchInput.value = query;

          if (res.jumpLayer === 'layer6') {
            extrasState.glossaryQuery = res.extraQuery || '';
            setLayer('layer6');
            return;
          }
          if (res.jumpLayer === 'layer7') {
            extrasState.arkibView = 'scholars';
            extrasState.arkibQuery = res.extraQuery || '';
            setLayer('layer7');
            return;
          }

          // Default ke targetLayer (Versi Penuh didahulukan)
          const chosenLayer = res.targetLayer || 'layer1';
          navigateTo(res.chIdx, res.sIdx, chosenLayer);
        });
        searchResultsList.appendChild(item);
      });
    }

    searchOverlay.classList.add('open');
  }

  closeSearchBtn.addEventListener('click', () => {
    searchOverlay.classList.remove('open');
  });

  // 14. Mobile Drawer Toggle
  function toggleMobileNav(force) {
    state.mobileNavOpen = typeof force === 'boolean' ? force : !state.mobileNavOpen;
    appSidebar.classList.toggle('open-mobile', state.mobileNavOpen);
  }

  mobileMenuBtn.addEventListener('click', () => toggleMobileNav());

  // 15. Toast Utility
  let toastTimer = null;
  function showToast(msg) {
    toastMsg.textContent = msg;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.remove('show');
    }, 2800);
  }

  // ==========================================================================
  // ENJIN BACAAN ARAB FUSHA + MUTIARA HIKMAH DAKWAH (LAYER 3 LOGIC)
  // ==========================================================================
  function getVoiceScore(v) {
    const name = (v.name || '').toLowerCase();
    const lang = (v.lang || '').toLowerCase().replace('_', '-');
    const isOnline = /online|natural/.test(name);
    if (/hamed/.test(name) && isOnline) return 1;
    if (/zariyah|salma|shakir|bassel|hamdan|omar|layla/.test(name) && isOnline) return 2;
    if (isOnline) return 3;
    if (/maged|tarik|laila/.test(name)) return 4;
    if (/google/.test(name)) return 5;
    if (/hamed/.test(name)) return 6;
    if (/naayf|zariyah|salma|shakir/.test(name)) return 7;
    if (lang === 'ar-sa') return 8;
    return 9;
  }

  function getArabicVoices() {
    if (!('speechSynthesis' in window)) return [];
    return (window.speechSynthesis.getVoices() || [])
      .filter(v => {
        const lang = (v.lang || '').toLowerCase().replace('_', '-');
        const name = (v.name || '').toLowerCase();
        return lang.startsWith('ar') || /arabic|hamed|zariyah|shakir|naayf|tariq|salma/.test(name);
      })
      .sort((a, b) => getVoiceScore(a) - getVoiceScore(b));
  }

  function pickArabicVoice() {
    const list = getArabicVoices();
    if (!list.length) return null;
    if (state.arVoice) {
      const match = list.find(v => v.name === state.arVoice);
      if (match) return match;
    }
    return list[0];
  }

  function stripTtsHarakat(text) {
    return String(text || '').replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '');
  }

  function isBasmalahText(text) {
    const plain = stripTtsHarakat(text).replace(/[^\u0621-\u064A\s]/g, '').trim();
    return plain === 'بسم الله الرحمن الرحيم' || plain === 'بسم الله الرحمان الرحيم';
  }

  function cleanTtsArabic(raw, isOnlineNeural = false) {
    let s = String(raw || '')
      .replace(/\u0640\u0670/g, 'ا')
      .replace(/\u0640\u0654/g, 'ئ')
      .replace(/\u0640\u0655/g, 'إ')
      .replace(/[\u0640\u0653\u06D6-\u06ED\u06DD﴿﴾۝«»*•\[\]()]/g, ' ')
      .replace(/\u0671/g, '\u0627')
      .replace(/إِلَ?\u0670ه/g, 'إِلَاه')
      .replace(/\u0649\u0670/g, '\u0649')
      .replace(/([\u064B-\u0650])\u0651/g, '\u0651$1')
      .replace(/\u0627\u0644\u0631\u0651\u064E\u062D\u0652\u0645\u064E?\u0670\u0646([\u064E\u064F\u0650]?)/g, isOnlineNeural ? 'الرَّحْمَن$1' : 'الرَّحْمَان$1')
      .replace(/\u064E?\u0670/g, '\u064E')
      .replace(/\u0627\u064B/g, '\u064B\u0627')
      .replace(/\.{2,}|…|—|–/g, '، ')
      .replace(/([،؛:؟!.])([^\s])/g, '$1 $2')
      .replace(/\s+/g, ' ')
      .trim();

    if (isBasmalahText(s)) {
      s = isOnlineNeural
        ? 'بِسْمِ اللَّهِ الرَّحْمَنِ الرَّحِيمْ.'
        : 'بِسْمِ اللَّهِ الرَّحْمَانِ الرَّحِيمْ.';
    }

    if (!isOnlineNeural) {
      s = s
        .replace(/\u0629\u064B(?=\s+[\u0621-\u064A])/g, '\u062A\u064B\u0627')
        .replace(/\u0629([\u064E\u064F\u0650\u064C\u064D])(?=\s+[\u0621-\u064A])/g, '\u062A$1');
    }
    return s;
  }

  function splitSpeechChunks(text, isOnlineNeural = false) {
    const cleaned = cleanTtsArabic(text, isOnlineNeural);
    if (!cleaned) return [];
    const parts = cleaned.split(/(?<=[.!?؟،؛:])\s+/);
    const out = [];
    for (const p of parts) {
      if (p.length <= 155) {
        out.push(p);
      } else {
        let buf = '';
        for (const w of p.split(' ')) {
          if ((buf + ' ' + w).length > 150) {
            if (buf) out.push(buf.trim());
            buf = w;
          } else {
            buf = buf ? `${buf} ${w}` : w;
          }
        }
        if (buf) out.push(buf.trim());
      }
    }
    return out;
  }

  function clearHikmahPlaylistTimer() {
    if (hikmahPlaylist.timer) {
      clearTimeout(hikmahPlaylist.timer);
      hikmahPlaylist.timer = null;
    }
    if (arSubtopicPlaylist.timer) {
      clearTimeout(arSubtopicPlaylist.timer);
      arSubtopicPlaylist.timer = null;
    }
  }

  function getPlayableArParas() {
    const out = [];
    document.querySelectorAll('.almasar-ar-para-row[data-ar-idx]').forEach(row => {
      const idx = row.getAttribute('data-ar-idx');
      const text = row.getAttribute('data-ar-tts') || '';
      if (text.trim()) out.push({ id: idx, text });
    });
    return out;
  }

  function playArSubtopicPlaylistAt(pos) {
    if (!arSubtopicPlaylist.list.length) return;
    const bounded = Math.max(0, Math.min(pos, arSubtopicPlaylist.list.length - 1));
    arSubtopicPlaylist.index = bounded;
    const item = arSubtopicPlaylist.list[bounded];
    const row = document.querySelector(`.almasar-ar-para-row[data-ar-idx="${CSS.escape(String(item.id))}"]`);
    if (row) {
      try { row.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (_) {}
    }
    speakArabicText(item.text, { type: 'para', id: String(item.id) }, () => {
      if (!arSubtopicPlaylist.active) return;
      const nxt = arSubtopicPlaylist.index + 1;
      if (nxt >= arSubtopicPlaylist.list.length) {
        arSubtopicPlaylist.active = false;
        syncHikmahAudioUI();
        showToast('Selesai membacakan semua perenggan Arab bahagian ini.');
        return;
      }
      clearHikmahPlaylistTimer();
      arSubtopicPlaylist.timer = setTimeout(() => {
        if (arSubtopicPlaylist.active) playArSubtopicPlaylistAt(nxt);
      }, 450);
    });
  }

  function syncHikmahAudioUI() {
    const sc = state.speakingScope;
    const featBtn = document.getElementById('btnSpeakFeaturedHikmah');
    if (featBtn) {
      const on = Boolean(sc && sc.type === 'featured');
      featBtn.classList.toggle('speaking', on);
      featBtn.innerHTML = on ? '<span>⏹</span><span>Henti Arab</span>' : '<span>🔊</span><span>Dengar Arab</span>';
    }
    const subBtn = document.getElementById('btnSpeakSubHikmah');
    if (subBtn) {
      const on = Boolean(sc && sc.type === 'subtopic');
      subBtn.classList.toggle('speaking', on);
      subBtn.textContent = on ? '⏹ Henti' : '🔊 Dengar Arab';
    }
    document.querySelectorAll('.almasar-ar-para-row[data-ar-idx]').forEach(row => {
      const aid = row.getAttribute('data-ar-idx');
      const on = Boolean(sc && sc.type === 'para' && String(sc.id) === String(aid));
      row.classList.toggle('is-speaking', on);
      const btn = row.querySelector('.btn-listen-ar-para');
      if (btn) {
        btn.classList.toggle('speaking', on);
        btn.innerHTML = on ? '<span>⏹</span><span>Henti</span>' : '<span>🔊</span><span>Dengar</span>';
      }
    });
    const playAllArBtn = document.getElementById('btnPlayAllArSubtopic');
    if (playAllArBtn) {
      const activeAr = arSubtopicPlaylist.active || Boolean(sc && sc.type === 'para');
      playAllArBtn.classList.toggle('speaking', activeAr);
      playAllArBtn.textContent = activeAr ? '⏹ Henti Bacaan' : '▶ Dengar Semua';
    }
    document.querySelectorAll('.hikmah-card[data-quote-id]').forEach(card => {
      const qid = card.getAttribute('data-quote-id');
      const on = Boolean(sc && sc.type === 'card' && String(sc.id) === String(qid));
      card.classList.toggle('is-speaking', on);
      const btn = card.querySelector('.btn-listen-card');
      if (btn) {
        btn.classList.toggle('speaking', on);
        btn.innerHTML = on ? '<span>⏹</span><span>Henti</span>' : '<span>🔊</span><span>Dengar</span>';
      }
    });

    const total = document.querySelectorAll('.hikmah-card[data-quote-id][data-has-ar="1"]').length;
    const playAllBtn = document.getElementById('btnPlayAllHikmah');
    const prevBtn = document.getElementById('btnPrevHikmahAudio');
    const nextBtn = document.getElementById('btnNextHikmahAudio');
    const statusEl = document.getElementById('hikmahAudioStatus');
    if (playAllBtn) {
      const active = hikmahPlaylist.active || Boolean(sc && sc.type === 'card');
      playAllBtn.classList.toggle('speaking', active);
      playAllBtn.textContent = active ? '⏹ Henti Bacaan' : `▶ Dengar Semua (${total})`;
    }
    if (prevBtn) prevBtn.disabled = !total;
    if (nextBtn) nextBtn.disabled = !total;
    if (statusEl) {
      if (hikmahPlaylist.active && hikmahPlaylist.list.length) {
        const cur = hikmahPlaylist.list[hikmahPlaylist.index];
        statusEl.textContent = `Sedang membaca #${hikmahPlaylist.index + 1}/${hikmahPlaylist.list.length} (Mutiara #${cur.id})`;
      } else if (sc && sc.type === 'card') {
        statusEl.textContent = `Sedang membaca Mutiara #${sc.id}`;
      } else {
        statusEl.textContent = `${total} mutiara Arab bertasykil sedia didengar`;
      }
    }
  }

  var R2_AUDIO_BASE = 'https://pub-b787df2470f24616a37ee7897414a45b.r2.dev/01-al-masar';
  var r2AudioKeys = new Set();
  var ttsAudio = null;

  function getTtsAudio() {
    if (!ttsAudio) {
      ttsAudio = new Audio();
      ttsAudio.preload = 'auto';
    }
    return ttsAudio;
  }

  function audioHashKey(raw) {
    const s = String(raw || '').replace(/\s+/g, ' ').trim();
    let h1 = 0x811c9dc5;
    let h2 = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
      h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
    }
    return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
  }

  async function loadR2AudioManifest() {
    try {
      const resp = await fetch(`${R2_AUDIO_BASE}/manifest.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!resp.ok) return;
      const payload = await resp.json();
      if (payload && Array.isArray(payload.keys)) {
        r2AudioKeys = new Set(payload.keys);
        renderHikmahVoiceBar();
      }
    } catch (_) {}
  }

  function stopR2Audio() {
    if (!ttsAudio) return;
    ttsAudio.onended = null;
    ttsAudio.onerror = null;
    try {
      ttsAudio.pause();
      if (ttsAudio.getAttribute('src')) {
        ttsAudio.removeAttribute('src');
        ttsAudio.load();
      }
    } catch (_) {}
  }

  function stopArabicSpeech() {
    clearHikmahPlaylistTimer();
    hikmahPlaylist.active = false;
    arSubtopicPlaylist.active = false;
    state.ttsSessionId++;
    state.speakingScope = null;
    currentArabicUtterance = null;
    stopR2Audio();
    if ('speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch (_) {}
    }
    syncHikmahAudioUI();
  }

  function speakArabicText(arText, scope, onDone = null) {
    const key = audioHashKey(arText);
    const hasR2 = Boolean(key && r2AudioKeys.has(key));
    if (!hasR2 && !('speechSynthesis' in window)) {
      showToast('Pelayar ini tidak menyokong bacaan suara Arab.');
      return;
    }
    const voice = pickArabicVoice();
    const synth = ('speechSynthesis' in window) ? window.speechSynthesis : null;
    const wasBusy = synth ? (synth.speaking || synth.pending) : false;
    clearHikmahPlaylistTimer();
    state.ttsSessionId++;
    stopR2Audio();
    if (synth) {
      try { synth.cancel(); } catch (_) {}
      try { if (synth.paused) synth.resume(); } catch (_) {}
    }

    const myId = state.ttsSessionId;
    if (hasR2) {
      state.speakingScope = scope;
      syncHikmahAudioUI();
      const audio = getTtsAudio();
      audio.src = `${R2_AUDIO_BASE}/${key}.mp3`;
      audio.playbackRate = state.ttsRate || 0.95;
      audio.onended = () => {
        if (myId === state.ttsSessionId) {
          state.speakingScope = null;
          syncHikmahAudioUI();
          if (typeof onDone === 'function') onDone();
        }
      };
      audio.onerror = () => {
        if (myId !== state.ttsSessionId) return;
        if (synth && getArabicVoices().length) {
          startSynth();
          return;
        }
        stopArabicSpeech();
        showToast('Gagal memuat audio Arab dari R2 — semak sambungan internet.');
      };
      const p = audio.play();
      if (p && typeof p.catch === 'function') p.catch(() => { if (audio.onerror) audio.onerror(); });
      return;
    }

    const startSynth = () => {
      if (!synth) { stopArabicSpeech(); return; }
      const isOnlineNeural = !!(voice && /online|natural/i.test(voice.name || ''));
      const chunks = splitSpeechChunks(arText, isOnlineNeural);
      if (!chunks.length) {
        state.speakingScope = null;
        syncHikmahAudioUI();
        return;
      }
      state.speakingScope = scope;
      syncHikmahAudioUI();

      let ci = 0;
      const next = () => {
        if (myId !== state.ttsSessionId || ci >= chunks.length) {
          currentArabicUtterance = null;
          if (myId === state.ttsSessionId) {
            state.speakingScope = null;
            syncHikmahAudioUI();
            if (typeof onDone === 'function') onDone();
          }
          return;
        }
        const chunkText = chunks[ci++];
        const u = new SpeechSynthesisUtterance(chunkText);
        currentArabicUtterance = u;
        if (voice) u.voice = voice;
        u.lang = (voice && voice.lang) ? voice.lang : 'ar-SA';
        u.rate = isBasmalahText(chunkText) ? Math.min(state.ttsRate, 0.88) : state.ttsRate;
        u.onend = next;
        u.onerror = e => {
          if (currentArabicUtterance === u) currentArabicUtterance = null;
          if (myId !== state.ttsSessionId) return;
          if (e && (e.error === 'canceled' || e.error === 'interrupted')) return;
          stopArabicSpeech();
          showToast('Suara Arab gagal dimainkan. Guna Chrome, Firefox atau Edge (elak Samsung/Mi Browser) & aktifkan pek Arabic di Tetapan TTS telefon.');
        };
        try { if (synth.paused) synth.resume(); } catch (_) {}
        synth.speak(u);
      };
      if (wasBusy) { setTimeout(next, 60); } else { next(); }
    };
    startSynth();
  }

  function getPlayableHikmahItems() {
    const out = [];
    document.querySelectorAll('.hikmah-card[data-quote-id][data-has-ar="1"]').forEach(card => {
      out.push({
        id: card.getAttribute('data-quote-id'),
        text: card.getAttribute('data-ar-text') || ''
      });
    });
    return out;
  }

  function playHikmahPlaylistAt(pos) {
    if (!hikmahPlaylist.list.length) return;
    const bounded = Math.max(0, Math.min(pos, hikmahPlaylist.list.length - 1));
    hikmahPlaylist.index = bounded;
    const item = hikmahPlaylist.list[bounded];
    const card = document.querySelector(`.hikmah-card[data-quote-id="${CSS.escape(String(item.id))}"]`);
    if (card) {
      try { card.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (_) {}
    }
    speakArabicText(item.text, { type: 'card', id: String(item.id) }, () => {
      if (!hikmahPlaylist.active) return;
      const nxt = hikmahPlaylist.index + 1;
      if (nxt >= hikmahPlaylist.list.length) {
        hikmahPlaylist.active = false;
        syncHikmahAudioUI();
        showToast('Selesai membacakan semua mutiara hikmah pilihan.');
        return;
      }
      clearHikmahPlaylistTimer();
      hikmahPlaylist.timer = setTimeout(() => {
        if (hikmahPlaylist.active) playHikmahPlaylistAt(nxt);
      }, 650);
    });
  }

  function renderHikmahVoiceBar(barEl) {
    const bar = barEl || document.getElementById('hikmahVoiceBar');
    if (!bar) return;
    const hasR2 = r2AudioKeys.size > 0;
    if (!('speechSynthesis' in window) && !hasR2) {
      bar.style.display = 'none';
      return;
    }
    bar.style.display = 'flex';
    const voices = getArabicVoices();
    const chosen = pickArabicVoice();
    const total = getPlayableHikmahItems().length;
    const rateOpts = [0.85, 0.95, 1.1].map(r =>
      `<option value="${r}" ${state.ttsRate === r ? 'selected' : ''}>${r === 0.85 ? 'Perlahan' : r === 0.95 ? 'Biasa' : 'Pantas'} (${r}x)</option>`
    ).join('');
    const voiceHtml = (voices.length || hasR2)
      ? `<span>🎙️ <strong>Suara Arab:</strong></span>
         <select id="selMasarArVoice" aria-label="Pilih suara Arab">${voices.length
           ? voices.map(v => {
               const lbl = v.name.replace(/Microsoft |Online \(Natural\) - /g, '');
               const sel = chosen && v.name === chosen.name ? 'selected' : '';
               return `<option value="${v.name.replace(/"/g, '&quot;')}" ${sel}>${lbl} (${v.lang})</option>`;
             }).join('')
           : `<option value="">Audio Awan R2 (Hamed ar-SA · ${r2AudioKeys.size} segmen)</option>`}</select>
         <select id="selMasarArRate" aria-label="Kelajuan bacaan">${rateOpts}</select>`
      : '<span>ℹ️ Tip: Guna pelayar Chrome, Firefox atau Edge (elak Samsung/Mi Browser) &amp; aktifkan pek Arab di Tetapan TTS telefon.</span>';

    bar.innerHTML = `
      <div class="hikmah-voice-controls">
        <button type="button" class="hikmah-card-btn" id="btnPrevHikmahAudio" title="Mutiara sebelumnya">⏮</button>
        <button type="button" class="hikmah-card-btn" id="btnPlayAllHikmah" style="color:var(--gold-light);border-color:rgba(212,175,55,0.45);">▶ Dengar Semua (${total})</button>
        <button type="button" class="hikmah-card-btn" id="btnNextHikmahAudio" title="Mutiara seterusnya">⏭</button>
      </div>
      <span class="hikmah-audio-status" id="hikmahAudioStatus"></span>
      ${voiceHtml}
    `;

    document.getElementById('selMasarArVoice')?.addEventListener('change', e => {
      state.arVoice = e.target.value;
      localStorage.setItem('almasar_ar_voice', state.arVoice);
    });
    document.getElementById('selMasarArRate')?.addEventListener('change', e => {
      state.ttsRate = Number(e.target.value) || 0.95;
      localStorage.setItem('almasar_tts_rate', String(state.ttsRate));
      if (ttsAudio && !ttsAudio.paused) ttsAudio.playbackRate = state.ttsRate;
    });
    document.getElementById('btnPlayAllHikmah')?.addEventListener('click', () => {
      if (hikmahPlaylist.active || (state.speakingScope && state.speakingScope.type === 'card')) {
        stopArabicSpeech();
        return;
      }
      const list = getPlayableHikmahItems();
      if (!list.length) {
        showToast('Tiada teks Arab untuk dibacakan.');
        return;
      }
      hikmahPlaylist.list = list;
      hikmahPlaylist.active = true;
      playHikmahPlaylistAt(0);
    });
    document.getElementById('btnPrevHikmahAudio')?.addEventListener('click', () => {
      const list = getPlayableHikmahItems();
      if (!list.length) return;
      hikmahPlaylist.list = list;
      const pos = hikmahPlaylist.active ? Math.max(0, hikmahPlaylist.index - 1) : 0;
      hikmahPlaylist.active = true;
      playHikmahPlaylistAt(pos);
    });
    document.getElementById('btnNextHikmahAudio')?.addEventListener('click', () => {
      const list = getPlayableHikmahItems();
      if (!list.length) return;
      hikmahPlaylist.list = list;
      const pos = hikmahPlaylist.active ? Math.min(list.length - 1, hikmahPlaylist.index + 1) : 0;
      hikmahPlaylist.active = true;
      playHikmahPlaylistAt(pos);
    });
    syncHikmahAudioUI();
  }

  let currentFeaturedHikmahIndex = Math.floor(Math.random() * (allHikmahQuotes.length || 1));
  let activeHikmahCategory = 'all';
  let hikmahSearchQuery = '';

  function renderHikmahView(container) {
    if (!allHikmahQuotes || allHikmahQuotes.length === 0) {
      container.innerHTML = '<p class="text-muted" style="text-align:center; padding: 2rem;">Koleksi mutiara hikmah sedang dikemas kini.</p>';
      return;
    }

    const wrap = document.createElement('div');
    wrap.className = 'hikmah-container';

    // 1. Featured Hero Random Quote Card
    const heroCardEl = document.createElement('div');
    heroCardEl.className = 'hikmah-hero-card';
    heroCardEl.id = 'hikmahFeaturedCard';
    wrap.appendChild(heroCardEl);

    // 2. Toolbar (Search & Filter Chips)
    const toolbarEl = document.createElement('div');
    toolbarEl.className = 'hikmah-toolbar';
    toolbarEl.innerHTML = `
      <div class="hikmah-search-wrap">
        <span class="hikmah-search-icon">🔍</span>
        <input type="text" class="hikmah-search-input" id="hikmahSearchInput" placeholder="Cari kata hikmah, nama tokoh, dalil, atau topik..." value="${hikmahSearchQuery}">
      </div>
      <div class="hikmah-filter-chips" id="hikmahFilterChips">
        <button class="hikmah-chip-btn ${activeHikmahCategory === 'all' ? 'active' : ''}" data-cat="all">Semua (${allHikmahQuotes.length})</button>
        <button class="hikmah-chip-btn ${activeHikmahCategory === 'salaf' ? 'active' : ''}" data-cat="salaf">Ulama & Salaf</button>
        <button class="hikmah-chip-btn ${activeHikmahCategory === 'sahabat' ? 'active' : ''}" data-cat="sahabat">Sahabat & Khulafa' RA</button>
        <button class="hikmah-chip-btn ${activeHikmahCategory === 'rasyid' ? 'active' : ''}" data-cat="rasyid">Syeikh Ar-Rasyid</button>
        <button class="hikmah-chip-btn ${activeHikmahCategory === 'banna' ? 'active' : ''}" data-cat="banna">Imam Hasan Al-Banna</button>
        <button class="hikmah-chip-btn ${activeHikmahCategory === 'iqbal' ? 'active' : ''}" data-cat="iqbal">Pujangga Iqbal</button>
      </div>
    `;
    wrap.appendChild(toolbarEl);

    // 2b. Arabic TTS Voice & Playlist Bar
    const voiceBarEl = document.createElement('div');
    voiceBarEl.className = 'hikmah-voice-bar';
    voiceBarEl.id = 'hikmahVoiceBar';
    wrap.appendChild(voiceBarEl);

    // 3. Grid List of Quotes
    const gridEl = document.createElement('div');
    gridEl.className = 'hikmah-grid';
    gridEl.id = 'hikmahGrid';
    wrap.appendChild(gridEl);

    container.appendChild(wrap);

    // Render Featured Quote, Grid, and Voice Bar
    updateFeaturedCard(heroCardEl);
    updateHikmahGrid(gridEl);
    renderHikmahVoiceBar(voiceBarEl);

    // Attach Search listener
    const searchInputEl = toolbarEl.querySelector('#hikmahSearchInput');
    searchInputEl.addEventListener('input', (e) => {
      hikmahSearchQuery = e.target.value.toLowerCase().trim();
      updateHikmahGrid(gridEl);
      renderHikmahVoiceBar(voiceBarEl);
    });

    // Attach Filter Chips listeners
    toolbarEl.querySelectorAll('.hikmah-chip-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        toolbarEl.querySelectorAll('.hikmah-chip-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        activeHikmahCategory = btn.getAttribute('data-cat');
        updateHikmahGrid(gridEl);
        renderHikmahVoiceBar(voiceBarEl);
      });
    });
  }

  function updateFeaturedCard(cardEl) {
    if (!cardEl) cardEl = document.getElementById('hikmahFeaturedCard');
    if (!cardEl) return;

    const item = allHikmahQuotes[currentFeaturedHikmahIndex] || allHikmahQuotes[0];

    cardEl.innerHTML = `
      <div class="hikmah-hero-header">
        <div class="hikmah-tag-group">
          <span class="hikmah-hero-badge">💎 MUTIARA HIKMAH PILIHAN</span>
          <span class="hikmah-speaker-pill">👤 ${item.speaker}</span>
        </div>
        <span style="font-size: 0.8rem; color: var(--gold-light); font-weight: 600;">#${currentFeaturedHikmahIndex + 1} daripada ${allHikmahQuotes.length}</span>
      </div>

      <div class="hikmah-hero-quote">
        ${formatHikmahQuote(item.quote)}
      </div>

      <div class="hikmah-hero-source">
        <span>📚 Sumber:</span>
        <strong>${item.chapterNumber} — ${item.chapterTitle} (${item.subtopicTitle})</strong>
      </div>

      <div class="hikmah-actions-row">
        ${(item.arabic || item.quote_ar) ? '<button type="button" class="hikmah-action-btn hikmah-btn-secondary" id="btnSpeakFeaturedHikmah"><span>🔊</span><span>Dengar Arab</span></button>' : ''}
        <button class="hikmah-action-btn hikmah-btn-primary" id="btnNextRandomHikmah">
          <span>🔄</span>
          <span>Jana Hikmah Lain (Rawak)</span>
        </button>
        <button class="hikmah-action-btn hikmah-btn-secondary" id="btnCopyFeaturedHikmah">
          <span>📋</span>
          <span>Salin Hikmah</span>
        </button>
        <button class="hikmah-action-btn hikmah-btn-emerald" id="btnReadChapterFeatured">
          <span>📖</span>
          <span>Buka Bahagian Lengkap</span>
        </button>
      </div>
    `;

    // Action button listeners
    const btnSpeakFeat = cardEl.querySelector('#btnSpeakFeaturedHikmah');
    const featAr = (item.arabic || item.quote_ar || '').trim();
    if (btnSpeakFeat && featAr) {
      btnSpeakFeat.addEventListener('click', () => {
        if (state.speakingScope && state.speakingScope.type === 'featured') {
          stopArabicSpeech();
          return;
        }
        hikmahPlaylist.active = false;
        speakArabicText(featAr, { type: 'featured', id: String(item.id || currentFeaturedHikmahIndex) });
      });
    }

    const btnNext = cardEl.querySelector('#btnNextRandomHikmah');
    if (btnNext) {
      btnNext.addEventListener('click', () => {
        let nextIdx = Math.floor(Math.random() * allHikmahQuotes.length);
        if (nextIdx === currentFeaturedHikmahIndex && allHikmahQuotes.length > 1) {
          nextIdx = (nextIdx + 1) % allHikmahQuotes.length;
        }
        currentFeaturedHikmahIndex = nextIdx;
        updateFeaturedCard(cardEl);
      });
    }

    const btnCopy = cardEl.querySelector('#btnCopyFeaturedHikmah');
    if (btnCopy) {
      btnCopy.addEventListener('click', () => {
        copyHikmahToClipboard(item);
      });
    }

    const btnRead = cardEl.querySelector('#btnReadChapterFeatured');
    if (btnRead) {
      btnRead.addEventListener('click', () => {
        navigateTo(item.chapterIndex, item.subtopicIndex);
        setLayer('layer1');
      });
    }
  }

  function filterHikmahQuotes() {
    return allHikmahQuotes.filter(item => {
      // 1. Search query match
      if (hikmahSearchQuery) {
        const textToSearch = `${item.speaker} ${item.quote} ${item.chapterNumber} ${item.chapterTitle} ${item.subtopicTitle}`.toLowerCase();
        if (!textToSearch.includes(hikmahSearchQuery)) {
          return false;
        }
      }

      // 2. Category match
      if (activeHikmahCategory === 'sahabat') {
        return item.category === 'sahabat';
      } else if (activeHikmahCategory === 'banna') {
        return item.category === 'banna';
      } else if (activeHikmahCategory === 'iqbal') {
        return item.category === 'iqbal';
      } else if (activeHikmahCategory === 'salaf') {
        return item.category === 'salaf';
      } else if (activeHikmahCategory === 'rasyid') {
        return item.category === 'rasyid';
      }

      return true; // 'all'
    });
  }

  function updateHikmahGrid(gridEl) {
    if (!gridEl) gridEl = document.getElementById('hikmahGrid');
    if (!gridEl) return;

    const filtered = filterHikmahQuotes();
    gridEl.innerHTML = '';

    if (filtered.length === 0) {
      gridEl.innerHTML = `
        <div style="grid-column: 1 / -1; text-align: center; padding: 3rem 1rem; color: var(--text-muted);">
          <div style="font-size: 2.2rem; margin-bottom: 0.5rem;">🔍</div>
          <p style="font-weight: 600; color: var(--gold-light);">Tiada kata hikmah ditemui bagi carian ini</p>
          <small>Sila cuba kata kunci lain atau pilih tab 'Semua'.</small>
        </div>
      `;
      syncHikmahAudioUI();
      return;
    }

    filtered.forEach(item => {
      const card = document.createElement('div');
      card.className = 'hikmah-card';
      const quoteId = String(item.id || '');
      const arRaw = (item.arabic || item.quote_ar || '').trim();
      card.setAttribute('data-quote-id', quoteId);
      card.setAttribute('data-has-ar', arRaw ? '1' : '0');
      if (arRaw) card.setAttribute('data-ar-text', arRaw);

      card.innerHTML = `
        <div>
          <div class="hikmah-card-top">
            <span class="hikmah-card-speaker">👤 ${item.speaker}</span>
            <span class="hikmah-card-index">#${item.id}</span>
          </div>
          <div class="hikmah-card-body">
            ${formatHikmahQuote(item.quote)}
          </div>
        </div>
        <div class="hikmah-card-footer">
          <span class="hikmah-card-chapter" title="Buka bahagian ini">${item.chapterNumber}: ${item.subtopicTitle.length > 20 ? item.subtopicTitle.substring(0, 18) + '..' : item.subtopicTitle}</span>
          <div class="hikmah-card-actions">
            ${arRaw ? '<button type="button" class="hikmah-card-btn btn-listen-card" title="Dengar bacaan teks Arab Fusha"><span>🔊</span><span>Dengar</span></button>' : ''}
            <button type="button" class="hikmah-card-btn btn-copy-card" title="Salin kata hikmah ini">
              <span>📋</span>
              <span>Salin</span>
            </button>
            <button type="button" class="hikmah-card-btn btn-read-card" title="Buka bahagian lengkap">
              <span>📖</span>
              <span>Topik</span>
            </button>
          </div>
        </div>
      `;

      // Listen listener (Arabic TTS)
      const listenBtn = card.querySelector('.btn-listen-card');
      if (listenBtn && arRaw) {
        listenBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (state.speakingScope && state.speakingScope.type === 'card' && String(state.speakingScope.id) === quoteId) {
            stopArabicSpeech();
            return;
          }
          hikmahPlaylist.active = false;
          speakArabicText(arRaw, { type: 'card', id: quoteId });
        });
      }

      // Copy listener
      card.querySelector('.btn-copy-card').addEventListener('click', () => {
        copyHikmahToClipboard(item);
      });

      // Read Chapter listener
      card.querySelector('.btn-read-card').addEventListener('click', () => {
        navigateTo(item.chapterIndex, item.subtopicIndex);
        setLayer('layer1');
      });

      card.querySelector('.hikmah-card-chapter').addEventListener('click', () => {
        navigateTo(item.chapterIndex, item.subtopicIndex);
        setLayer('layer1');
      });

      gridEl.appendChild(card);
    });
    syncHikmahAudioUI();
  }

  function formatHikmahQuote(text) {
    if (!text) return '';
    let formatted = text;

    // Bersihkan sebarang aksara sesat '>' atau '&gt;' di permulaan baris
    formatted = formatted.replace(/^[ \t]*(?:>|&gt;)[ \t]*/gm, '');

    // 1. Sorot teks Arab « ... » dengan jajaran RTL & Amiri Gold sempurna
    // Gunakan [\s\S]*? agar dapat memadankan bait syair berbilang baris
    formatted = formatted.replace(/«\s*([\s\S]*?)\s*»/g, (match, p1) => {
      const rawLines = p1.split('\n')
        .map(l => l.replace(/^[ \t]*(?:>|&gt;)[ \t]*/, '').trim())
        .filter(Boolean);

      const arCount = (p1.match(/[\u0600-\u06FF]/g) || []).length;
      const latCount = (p1.match(/[a-zA-Z]/g) || []).length;

      if (arCount > 0 && arCount >= latCount) {
        if (rawLines.length > 1) {
          const linesHtml = rawLines
            .map(line => `<div class="ar-verse-line" dir="rtl" style="direction: rtl !important; text-align: right !important;">${line}</div>`)
            .join('');
          return `<div class="ar-quote ar-poem-quote" dir="rtl" style="direction: rtl !important; text-align: right !important;">${linesHtml}</div>`;
        } else {
          return `<div class="ar-quote" dir="rtl" style="direction: rtl !important; text-align: right !important;">${rawLines[0] || p1}</div>`;
        }
      }
      return `« ${p1} »`;
    });

    // 2. Terjemahan petikan Melayu: “...” atau "“...”"
    formatted = formatted.replace(/(?:^|\n)\s*["“]\s*“?([\s\S]*?)”\s*["”]?\s*(?=\n|$)/g, (m, p1) => {
      return `<div class="hikmah-trans-text">“${p1.trim()}”</div>`;
    });
    // Fallback untuk sebarang baki “...”
    formatted = formatted.replace(/“\s*([\s\S]*?)\s*”/g, '<div class="hikmah-trans-text">“$1”</div>');

    // 3. Panggilan Fiqh Tarbawi Haraki / Fiqh Haraki
    formatted = formatted.replace(/⚔️\s*(?:<em>)?\s*(?:Fiqh Tarbawi Haraki|Fiqh Haraki):\s*(?:<\/em>)?\s*([\s\S]*)$/i, (m, p1) => {
      return `<div class="hikmah-fiqh-box"><span class="hikmah-fiqh-badge">⚔️ Fiqh Haraki</span><div class="hikmah-fiqh-text">${p1.trim()}</div></div>`;
    });

    // 4. Penyelarasan baris baharu
    formatted = formatted.replace(/\n\n/g, '<div style="margin-top: 0.65rem;"></div>');
    return formatted;
  }

  function copyHikmahToClipboard(item) {
    const textToCopy = `💎 ${allHikmahQuotes.length} MUTIARA KATA\n(Hadis Nabi SAW + Tokoh & Pejuang)\n` +
      `👤 ${item.speaker}\n` +
      `━━━━━━━━━━━━━━━━━━━\n\n` +
      `"${item.quote}"\n\n` +
      `📚 Sumber: ${item.chapterNumber} — ${item.chapterTitle}\n` +
      `📑 Topik: ${item.subtopicTitle}\n` +
      `🌟 Kitab Al-Masar — Syeikh Muhammad Ahmad Ar-Rasyid\n` +
      `🌐 https://najsha97-rgb.github.io/al-masar-pwa/`;

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(textToCopy).then(() => {
        showToast('Kata hikmah berjaya disalin! Sedia untuk dikongsi 💎');
      }).catch(() => {
        fallbackCopyText(textToCopy);
      });
    } else {
      fallbackCopyText(textToCopy);
    }
  }

  function fallbackCopyText(text) {
    const textArea = document.createElement('textarea');
    textArea.value = text;
    textArea.style.position = 'fixed';
    textArea.style.left = '-9999px';
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    try {
      document.execCommand('copy');
      showToast('Kata hikmah berjaya disalin! Sedia untuk dikongsi 💎');
    } catch (err) {
      showToast('Gagal menyalin teks');
    }
    document.body.removeChild(textArea);
  }

  // Helper to format text with proper Italic for Latin book titles vs translations, keeping Arabic upright and preventing flipped punctuation
  function formatSmartItalicHtml(str) {
    if (!str) return '';
    let out = str.replace(/\*(.*?)\*/g, (match, p1) => {
      const arCount = (p1.match(/[\u0600-\u06FF]/g) || []).length;
      const latinCount = (p1.match(/[a-zA-Z]/g) || []).length;
      if (arCount > 0 && arCount >= latinCount) {
        return `<span class="arabic-ref-title" dir="rtl" style="font-style: normal !important; transform: none !important; font-family: 'Amiri', serif;">${p1}</span>`;
      }

      // Check if this is a translation or long quote passage rather than a book title
      const isTranslationOrLongQuote = p1.length > 55 || p1.trim().startsWith('(') || /[\.\!\?]{2,}/.test(p1);

      if (/[\u0600-\u06FF]/.test(p1)) {
        const arWordRegex = /([\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF\u064B-\u0652]+(?:\s+[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF\u064B-\u0652]+)*)/g;
        const safeP1 = p1.replace(arWordRegex, function(ar) {
          if (!/[\u0600-\u06FF]/.test(ar)) return ar;
          return `<span class="arabic-text-amiri-gold" dir="rtl" style="font-family: 'Amiri', serif !important; color: var(--gold-light, #fde047) !important; font-style: normal !important; font-weight: 700 !important; font-size: 1.15em !important; display: inline-block;">${ar.trim()}</span>`;
        });
        if (isTranslationOrLongQuote) {
          return `<em class="quote-trans-text">${safeP1}</em>`;
        }
        return `<em class="book-ref-title">${safeP1}</em>`;
      }

      if (isTranslationOrLongQuote) {
        return `<em class="quote-trans-text">${p1}</em>`;
      }
      return `<em class="book-ref-title">${p1}</em>`;
    });

    // Protect Arabic inside parentheses from flipping
    out = out.replace(/\(([\u0600-\u06FF\s\.\,\?\:\!]{2,})\)/g, '(<span class="arabic-inline arabic-text-amiri-gold" dir="rtl" style="font-family: \'Amiri\', serif !important; color: var(--gold-light, #fde047) !important; font-style: normal !important;">$1</span>)');
    
    // Format any Arabic segment within mixed parentheses (e.g. "Titik Tolak / المنطلق") using Almarai
    out = out.replace(/\(([^)]*?)([\u0600-\u06FF][\u0600-\u06FF\s\.\,\?\:\!\-\d]*)([^)]*?)\)/g, function(match, before, ar, after) {
      if (!ar.trim()) return match;
      if (before.includes('<span') || after.includes('</span>')) return match;
      return `(${before}<span class="arabic-inline-almarai" dir="rtl">${ar.trim()}</span>${after})`;
    });
    out = out.replace(/﴿([\u0600-\u06FF\s\.\,\?\:\!﴾﴿\(\)\[\]\-\d]+)﴾/g, '<span class="arabic-inline quran-verse arabic-text-amiri-gold" dir="rtl" style="font-family: \'Amiri\', serif !important; color: var(--gold-light, #fde047) !important; font-style: normal !important;">﴿$1﴾</span>');
    out = out.replace(/«([\u0600-\u06FF\s\.\,\?\:\!\(\)\[\]\-\d]+)»/g, '<span class="arabic-inline hadith-text arabic-text-amiri-gold" dir="rtl" style="font-family: \'Amiri\', serif !important; color: var(--gold-light, #fde047) !important; font-style: normal !important;">«$1»</span>');

    return out;
  }

  // ==========================================================================
  // Layer 2 Markdown Summary Parser (Enjin Berstruktur Al-Masar)
  // ==========================================================================
  function formatArabicAmiriGold(text) {
    if (!text) return '';
    const arRegex = /([\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF\u064B-\u0652]+(?:\s+[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF\u064B-\u0652]+)*)/g;
    return text.replace(arRegex, (match, ar) => {
      return `<span class="arabic-text-amiri-gold" dir="rtl">${ar}</span>`;
    });
  }

  function renderStructuredSummaryHtml(summaryText) {
    if (!summaryText || !summaryText.trim()) return '';

    const cleaned = summaryText.replace(/^[ \t]*\|[ \t]*Halaman\s+Asal.*$/gm, '');
    const rawLines = cleaned.split('\n');
    const output = [];

    let inBulletList = false;
    let inNumList = false;

    const sectionIcons = {
      'I': '🎯',
      'II': '📐',
      'III': '📜',
      'IV': '⚡',
      'V': '💎',
      'VI': '🧭'
    };

    function closeLists() {
      const res = [];
      if (inBulletList) {
        res.push('</ul>');
        inBulletList = false;
      }
      if (inNumList) {
        res.push('</ol>');
        inNumList = false;
      }
      return res;
    }

    function formatInlineSummary(lineStr) {
      // 1. Format bold **text**
      let s = lineStr.replace(/\*\*(.*?)\*\*/g, '<strong class="summary-bold">$1</strong>');
      // 2. Format inline italic *text* (clean standard italic, avoids collision)
      s = s.replace(/(?<!\*)\*(?!\s)([^\*\r\n]+?)(?<!\s)\*(?!\*)/g, (match, inner) => {
        const arChars = (inner.match(/[\u0600-\u06FF]/g) || []).length;
        const latinChars = (inner.match(/[a-zA-Z]/g) || []).length;
        if (arChars > 0 && arChars >= latinChars) {
          return `<span class="arabic-text-amiri-gold" dir="rtl">${inner}</span>`;
        }
        return `<em>${inner}</em>`;
      });
      // 3. Highlight Arabic terms with Amiri Gold
      s = formatArabicAmiriGold(s);
      // 4. Protect Arabic inside parentheses so parentheses never flip
      s = s.replace(/\(([\u0600-\u06FF\s\.\,\?\:\!]{2,})\)/g, '(<span class="arabic-inline arabic-text-amiri-gold" dir="rtl">$1</span>)');
      // 5. Protect Arabic inside square brackets so citation brackets never flip
      s = s.replace(/\[([\u0600-\u06FF\s\.\,\?\:\!\/\-\d]+)\]/g, '[<span class="arabic-inline arabic-text-amiri-gold" dir="rtl">$1</span>]');
      return s;
    }

    const lines = cleaned.split('\n').map(l => l.trim()).filter(l => l && l !== '---' && l !== '–' && l !== '—' && !l.startsWith('---'));

    let i = 0;
    while (i < lines.length) {
      const l = lines[i];

      // Major Section Header (* **I. Intipati...**)
      const secMatch = l.match(/^\*?\s*\*\*(I|II|III|IV|V|VI)\.\s*(.*?)\*\*:?$/);
      if (secMatch) {
        output.push(...closeLists());
        const secNum = secMatch[1];
        const secTitle = secMatch[2].trim();
        const icon = sectionIcons[secNum] || '📌';
        output.push(`
          <div class="summary-section-banner">
            <span class="summary-section-badge">${secNum}</span>
            <span class="summary-section-icon">${icon}</span>
            <h4 class="summary-section-title">${secTitle}</h4>
          </div>
        `);
        i++;
        continue;
      }

      // Sub-heading with bold (* **Trilogi Polisi...**)
      const subHeadingMatch = l.match(/^\*?\s*\*\*([^*]+?)\*\*:?$/);
      if (subHeadingMatch && !l.match(/^\d+\./)) {
        output.push(...closeLists());
        const subTitle = subHeadingMatch[1].trim();
        output.push(`<h5 class="summary-subhead">${formatInlineSummary(subTitle)}</h5>`);
        i++;
        continue;
      }

      // Check if line is predominantly Arabic (Quotes, Verses, Couplets)
      const arC = (l.match(/[\u0600-\u06FF]/g) || []).length;
      const latC = (l.match(/[a-zA-Z]/g) || []).length;
      const isArabicDominant = arC >= 5 && arC > latC;

      if (isArabicDominant) {
        output.push(...closeLists());

        // Himpun semua baris Arab berturutan ke dalam SATU kad diraja tunggal (seperti Mutiara Hikmah)
        const arLinesGroup = [];
        while (i < lines.length) {
          const currL = lines[i];
          const cAr = (currL.match(/[\u0600-\u06FF]/g) || []).length;
          const cLat = (currL.match(/[a-zA-Z]/g) || []).length;
          if (cAr >= 5 && cAr > cLat) {
            arLinesGroup.push(currL);
            i++;
          } else {
            break;
          }
        }

        let isPoemGroup = false;
        const parsedVerseLines = [];

        arLinesGroup.forEach(rawAr => {
          let cleanAr = rawAr.replace(/^[>&gt;*•\-\s]+/, '').trim();
          if (cleanAr.startsWith('«') && cleanAr.endsWith('»')) {
            cleanAr = cleanAr.slice(1, -1).trim();
          } else if (cleanAr.startsWith('(') && cleanAr.endsWith(')')) {
            cleanAr = cleanAr.slice(1, -1).trim();
          }

          // Sekiranya bait syair mengandungi pembahagi rangkap '/'
          const subCouplets = cleanAr.includes('/') ? cleanAr.split(/\s*\/\s*/) : [cleanAr];
          subCouplets.forEach(cStr => {
            const cTrim = cStr.trim();
            if (!cTrim) return;
            const sepMatch = cTrim.match(/^(.*?)\s*(\.{2,4}|…|\.\.\s+\.\.)\s*(.*?)$/);
            if (sepMatch) {
              isPoemGroup = true;
              const sadr = formatInlineSummary(sepMatch[1].trim());
              const ajuz = formatInlineSummary(sepMatch[3].trim());
              parsedVerseLines.push(`
                <div class="ar-verse-line" dir="rtl">
                  <span class="ar-sadr-inline">${sadr}</span>
                  <span class="ar-verse-dots" aria-hidden="true">...</span>
                  <span class="ar-ajuz-inline">${ajuz}</span>
                </div>
              `);
            } else {
              parsedVerseLines.push(`
                <div class="ar-verse-line" dir="rtl">${formatInlineSummary(cTrim)}</div>
              `);
            }
          });
        });

        const cardClass = isPoemGroup ? 'summary-ar-quote-card summary-ar-poem-card' : 'summary-ar-quote-card';
        output.push(`
          <div class="${cardClass}" dir="rtl">
            ${parsedVerseLines.join('\n')}
          </div>
        `);
        continue;
      }

      // Blockquote / Quote (> *"..."* or * "..."*)
      const quoteMatch = l.match(/^(?:>&gt;|&gt;|>|\*)\s*["“\'](.*)["”\']\*?$/);
      if (quoteMatch || l.startsWith('>') || l.startsWith('&gt;')) {
        output.push(...closeLists());
        const qText = l.replace(/^[>&gt;* ]+/, '').replace(/^["“']|["”'*]+$/g, '').trim();
        output.push(`
          <blockquote class="summary-quote-box">
            <span class="summary-quote-mark">“</span>
            <div class="summary-quote-content">${formatInlineSummary(qText)}</div>
          </blockquote>
        `);
        i++;
        continue;
      }

      // Numbered List (1. *as-Siyasah...*)
      const numMatch = l.match(/^(\d+)\.\s+(.*)$/);
      if (numMatch) {
        if (inBulletList) {
          output.push('</ul>');
          inBulletList = false;
        }
        if (!inNumList) {
          output.push('<ol class="summary-ordered-list">');
          inNumList = true;
        }
        output.push(`<li>${formatInlineSummary(numMatch[2])}</li>`);
        i++;
        continue;
      }

      // Bullet List (* text or - text or • text)
      const bulletMatch = l.match(/^[\*\-•]\s+(.*)$/);
      if (bulletMatch) {
        if (inNumList) {
          output.push('</ol>');
          inNumList = false;
        }
        if (!inBulletList) {
          output.push('<ul class="summary-bullet-list">');
          inBulletList = true;
        }
        output.push(`<li>${formatInlineSummary(bulletMatch[1])}</li>`);
        i++;
        continue;
      }

      // Normal paragraph
      output.push(...closeLists());
      output.push(`<p class="summary-para">${formatInlineSummary(l)}</p>`);
      i++;
    }

    output.push(...closeLists());
    return output.join('\n');
  }

  if ('speechSynthesis' in window) {
    window.speechSynthesis.addEventListener('voiceschanged', () => {
      if (state.layer === 'layer3') renderHikmahVoiceBar();
    });
  }

  const footerHomeBtn = document.getElementById('footerHomeBtn');
  if (footerHomeBtn) {
    footerHomeBtn.addEventListener('click', (e) => {
      e.preventDefault();
      goHomeToFrontpage();
    });
  }
  const brandHomeBtn = document.getElementById('brandHomeBtn');
  if (brandHomeBtn) {
    brandHomeBtn.style.cursor = 'pointer';
    brandHomeBtn.addEventListener('click', (e) => {
      if (mobileMenuBtn && (e.target === mobileMenuBtn || mobileMenuBtn.contains(e.target))) return;
      goHomeToFrontpage();
    });
  }

  // =========================================================================
  // ENJIN KUIZ INTERAKTIF 5 JENIS (SEIMBANG + SKEMA JAWAPAN TERKUNCI)
  // =========================================================================
  function saveQuizState() {
    try { localStorage.setItem(QUIZ_STORAGE_KEY, JSON.stringify(quizState)); } catch (e) {}
  }

  function escapeQuizHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getQuizGroups() { return Array.isArray(window.ALMASAR_QUIZ_GROUPS) ? window.ALMASAR_QUIZ_GROUPS : []; }
  function getAllQuizItems() { return Array.isArray(window.ALMASAR_QUIZ) ? window.ALMASAR_QUIZ : []; }

  function getGroupItemsWithIndex(groupId) {
    const all = getAllQuizItems();
    const out = [];
    for (let i = 0; i < all.length; i++) {
      if (all[i].groupId === groupId) out.push({ item: all[i], idx: i });
    }
    return out;
  }

  function getGroupStats(groupId) {
    const list = getGroupItemsWithIndex(groupId);
    let answered = 0, correct = 0;
    list.forEach(({ idx }) => {
      if (Object.prototype.hasOwnProperty.call(quizState.answers, idx)) {
        answered++;
        if (quizState.answers[idx]) correct++;
      }
    });
    return { total: list.length, answered, correct };
  }

  function getOverallStats() {
    const all = getAllQuizItems();
    let answered = 0, correct = 0;
    for (let i = 0; i < all.length; i++) {
      if (Object.prototype.hasOwnProperty.call(quizState.answers, i)) {
        answered++;
        if (quizState.answers[i]) correct++;
      }
    }
    const pct = all.length ? Math.round((correct / all.length) * 100) : 0;
    return { total: all.length, answered, correct, pct };
  }

  function openQuizLockModal(answered, total) {
    const modal = document.getElementById('quizLockModal');
    const prog = document.getElementById('quizLockProgress');
    if (prog) prog.textContent = `${answered} / ${total} soalan dijawab`;
    if (modal) {
      modal.style.display = 'flex';
      modal.classList.add('show');
    }
  }

  function closeQuizLockModal() {
    const modal = document.getElementById('quizLockModal');
    if (modal) {
      modal.classList.remove('show');
      modal.style.display = 'none';
    }
  }

  const quizLockCloseBtn = document.getElementById('quizLockCloseBtn');
  const quizLockModalEl = document.getElementById('quizLockModal');
  if (quizLockCloseBtn) quizLockCloseBtn.addEventListener('click', closeQuizLockModal);
  if (quizLockModalEl) quizLockModalEl.addEventListener('click', (e) => {
    if (e.target === quizLockModalEl) closeQuizLockModal();
  });

  const TRANSLIT_CONSONANTS = [
    ['ا / أ / إ', '— (awal) / ’', 'Aḥmad, Islām, al-Qur’ān, al-imtā‘'],
    ['ب', 'b', 'bāb, bay‘ah, al-Bukhārī'],
    ['ت', 't', 'ta’sīs, tarbiyah, tajmī‘'],
    ['ث', 'th', 'thawābit, al-tatsbīt, ḥadīth'],
    ['ج', 'j', 'jamā‘ī, jihād, Ja‘far'],
    ['ح', 'ḥ', 'ḥisbah, ḥarakī, Muḥammad'],
    ['خ', 'kh', 'khātimah, akhlāq, al-Khaṭṭāb'],
    ['د', 'd', 'da‘wah, mad‘ū, al-Dīnawarī'],
    ['ذ', 'dh', 'al-dhikr, dhimmah, al-nadhīr'],
    ['ر', 'r', 'al-Rāsyid, al-Rāfi‘ī, al-Riqāq'],
    ['ز', 'z', 'al-zuhd, zamān, zakāh'],
    ['س', 's', 'al-masār, sakīnah, al-Suyūṭī'],
    ['ش', 'sy', 'syūrā, syar‘ī, mubasysyirāt'],
    ['ص', 'ṣ', 'iṣṭifā’, ṣamt, maṣlaḥah'],
    ['ض', 'ḍ', 'farḍ, ḍarūrah, ḥaḍārah'],
    ['ط', 'ṭ', 'al-Ṭabarī, al-Suyūṭī, istithrāq'],
    ['ظ', 'ẓ', 'al-A‘ẓamī, niẓām, ẓāhir'],
    ['ع', '‘', 'du‘āt, bid‘ah, Mu‘ānasah'],
    ['غ', 'gh', 'murāghamah, al-Ghazālī, ghāyah'],
    ['ف', 'f', 'infitāḥ, fiqh, faḍīlah'],
    ['ق', 'q', 'al-Qayyim, al-qalam, al-Riqāq'],
    ['ك', 'k', 'kitāb, al-Kailānī, ḥikmah'],
    ['ل', 'l', 'li-llāh, al-‘adl, al-lughah'],
    ['م', 'm', 'al-masār, murāghamah, al-Ma’mūn'],
    ['ن', 'n', 'infitāḥ, al-nūr, nafs'],
    ['هـ', 'h', 'himmah, hidāyah, hijrah'],
    ['و', 'w', 'al-Tawḥīdī, waḥy, watan'],
    ['ي', 'y', 'marḥaliyyah, jamā‘iy, yaqīn'],
    ['ة', 'h / t', 'marḥaliyyah (waqaf) · murāghamat al-bāṭil (iḍāfah)'],
    ['ء', '’', 'al-A‘ẓamī, ta’sīs, iṣṭifā’'],
  ];

  function renderTranslitModal() {
    const body = document.getElementById('translitModalBody');
    if (!body) return;
    const half = Math.ceil(TRANSLIT_CONSONANTS.length / 2);
    const renderRows = (rows) => rows.map(([ar, rumi, ex]) => `
      <tr>
        <td class="translit-ar-glyph" dir="rtl" lang="ar">${escapeQuizHtml(ar)}</td>
        <td><span class="translit-rumi-code">${escapeQuizHtml(rumi)}</span></td>
        <td><em>${escapeQuizHtml(ex)}</em></td>
      </tr>
    `).join('');
    body.innerHTML = `
      <div class="translit-intro">
        <h2>Piawaian Transliterasi Arab–Rumi <em>Al-Masār</em></h2>
        <div class="translit-intro-p">Aplikasi ini menggunakan sistem transliterasi ilmiah <strong>Akademik Nusantara / JAKIM–DBP</strong> (berasaskan jadual Library of Congress dengan penyesuaian konsonan Melayu seperti <strong>sy</strong> bagi <em>ش</em>), agar bacaan istilah perancangan haraki, kaedah tajmi‘ dan tokoh ulama kekal tepat serta seragam.</div>
      </div>
      <div>
        <h3 class="translit-section-title">1. Jadual Padanan Konsonan Arab – Rumi (30 Huruf &amp; Tanda)</h3>
        <div class="translit-two-col">
          <div class="translit-table-wrap"><table class="translit-table"><thead><tr><th>Huruf</th><th>Rumi</th><th>Contoh dalam Aplikasi</th></tr></thead><tbody>${renderRows(TRANSLIT_CONSONANTS.slice(0, half))}</tbody></table></div>
          <div class="translit-table-wrap"><table class="translit-table"><thead><tr><th>Huruf</th><th>Rumi</th><th>Contoh dalam Aplikasi</th></tr></thead><tbody>${renderRows(TRANSLIT_CONSONANTS.slice(half))}</tbody></table></div>
        </div>
      </div>
      <div>
        <h3 class="translit-section-title">2. Vokal Pendek, Vokal Panjang (Mad), Diftong &amp; Syaddah</h3>
        <div class="translit-table-wrap">
          <table class="translit-table">
            <thead><tr><th>Kategori</th><th>Tanda / Gabungan</th><th>Padanan Rumi</th><th>Contoh Penggunaan</th></tr></thead>
            <tbody>
              <tr><td>Vokal Pendek</td><td><span class="translit-ar-glyph" dir="rtl" lang="ar">فَتْحَة · كَسْرَة · ضَمَّة</span></td><td><span class="translit-rumi-code">a · i · u</span></td><td><em>fiqh, ‘ilm, al-zuhd</em></td></tr>
              <tr><td>Vokal Panjang (Mad)</td><td><span class="translit-ar-glyph" dir="rtl" lang="ar">ا / ى · ي · و</span></td><td><span class="translit-rumi-code">ā · ī · ū</span></td><td><em>al-Masār, du‘āt, mad‘ū</em></td></tr>
              <tr><td>Diftong</td><td><span class="translit-ar-glyph" dir="rtl" lang="ar">ـَوْ · ـَيْ</span></td><td><span class="translit-rumi-code">aw · ay</span></td><td><em>al-Tawḥīdī, bay‘ah, al-Qayyim</em></td></tr>
              <tr><td>Syaddah / Tasydīd</td><td>Huruf berganda</td><td><span class="translit-rumi-code">ṭṭ, sy, -iyy / -iyyah</span></td><td><em>al-Khaṭṭāb, mubasysyirāt, marḥaliyyah</em></td></tr>
            </tbody>
          </table>
        </div>
      </div>
      <div>
        <h3 class="translit-section-title">3. Kaedah Penulisan &amp; Penyelarasan Bahasa Melayu</h3>
        <ul class="translit-rules-list">
          <li><strong>Kata Sandang (<em>Alif-Lām</em> / الـ):</strong> Ditulis secara seragam dengan <strong>al-</strong> tanpa asimilasi syamsiah demi menjaga akar kata Arab (cth: <em>al-Rāsyid</em>, <em>al-Ṭabarī</em>, <em>al-Tawḥīdī</em>, <em>al-Suyūṭī</em>).</li>
          <li><strong>Pembezaan <em>‘Ayn</em> (‘) dan <em>Hamzah</em> (’):</strong> Konsonan <strong>ع</strong> diwakili koma terbalik membuka (<strong>‘</strong>, cth: <em>da‘wah</em>, <em>du‘āt</em>, <em>mad‘ū</em>), manakala hamzah tengah/akhir <strong>ء</strong> diwakili apostrof menutup (<strong>’</strong>, cth: <em>al-Ma’mūn</em>, <em>ta’sīs</em>).</li>
          <li><strong>Kata Pinjaman DBP vs Istilah Teknikal:</strong> Kata serapan baku DBP dikekalkan selesa dibaca dalam prosa Melayu (<em>al-Quran, hadis, solat, jihad, dakwah, tarbiah</em>), manakala judul, nama tokoh dan istilah khusus Arab menggunakan transliterasi penuh.</li>
        </ul>
      </div>
    `;
  }

  window.openTranslitModal = function () {
    renderTranslitModal();
    const modal = document.getElementById('translitModal');
    if (modal) {
      modal.style.display = 'flex';
      modal.classList.add('show');
      document.body.style.overflow = 'hidden';
    }
  };

  window.closeTranslitModal = function () {
    const modal = document.getElementById('translitModal');
    if (modal) {
      modal.classList.remove('show');
      modal.style.display = 'none';
      document.body.style.overflow = '';
    }
  };

  const translitModalEl = document.getElementById('translitModal');
  if (translitModalEl) {
    translitModalEl.addEventListener('click', (e) => {
      if (e.target === translitModalEl) window.closeTranslitModal();
    });
  }

  function typeLabel(t) {
    if (t === 'single') return '1. MCQ Jawapan Tunggal';
    if (t === 'multi') return '2. MCQ Multi Jawapan';
    if (t === 'match') return '3. Padanan A - B';
    if (t === 'tf') return '4. Betul / Salah';
    if (t === 'fill') return '5. Isi Tempat Kosong';
    return 'Soalan';
  }

  function formatOfficialAnswer(q) {
    if (q.type === 'single') return q.opts[q.ans] || '';
    if (q.type === 'multi') return (q.ans || []).map(i => q.opts[i]).filter(Boolean).join('; ');
    if (q.type === 'tf') return q.ans ? 'BETUL' : 'SALAH';
    if (q.type === 'match') return (q.pairs || []).map(p => `${p.a} -> ${p.b}`).join(' | ');
    if (q.type === 'fill') return (q.blanks || []).map((b, i) => `[${i + 1}] ${b.opts[b.ans]}`).join('; ');
    return '';
  }

  function buildSchemaBoxHtml(groupId) {
    const list = getGroupItemsWithIndex(groupId);
    let rows = '';
    list.forEach(({ item }, n) => {
      rows += `<div class="quiz-schema-row"><strong>S${n + 1} (${escapeQuizHtml(item.topic || typeLabel(item.type))}):</strong> ${escapeQuizHtml(formatOfficialAnswer(item))}<div style="opacity:0.88;margin-top:2px;">Huraian: ${escapeQuizHtml(item.exp || '')}</div></div>`;
    });
    return `<div class="quiz-schema-box" id="quizSchemaBox"><div class="quiz-schema-title">🔓 Skema Jawapan Rasmi Bahagian Ini (${list.length} Soalan)</div>${rows}</div>`;
  }

  function renderQuizCardsInto(containerEl, groupId, rerenderFn) {
    const list = getGroupItemsWithIndex(groupId);
    const matchTemp = {};

    list.forEach(({ item: q, idx }, n) => {
      const card = document.createElement('div');
      card.className = 'quiz-card';
      card.setAttribute('data-qidx', String(idx));

      const isDone = Object.prototype.hasOwnProperty.call(quizState.answers, idx);
      const isOk = !!quizState.answers[idx];
      const userResp = quizState.responses[idx];

      let bodyHtml = `<div class="quiz-card-head"><span class="quiz-num-badge">Soalan ${n + 1}</span><span class="quiz-type-badge">${typeLabel(q.type)}</span></div>`;
      if (q.topic) bodyHtml += `<div class="quiz-topic-label">${escapeQuizHtml(q.topic)}</div>`;
      if (q.type !== 'fill') bodyHtml += `<div class="quiz-q-text">${escapeQuizHtml(q.q)}</div>`;

      if (q.type === 'single') {
        bodyHtml += '<div class="quiz-opts">';
        q.opts.forEach((opt, oi) => {
          let cls = 'quiz-opt-btn';
          if (isDone) {
            if (oi === q.ans) cls += ' correct';
            else if (userResp === oi) cls += ' wrong';
          }
          bodyHtml += `<button type="button" class="${cls}" data-action="single" data-opt="${oi}" ${isDone ? 'disabled' : ''}>${String.fromCharCode(65 + oi)}. ${escapeQuizHtml(opt)}</button>`;
        });
        bodyHtml += '</div>';
      } else if (q.type === 'tf') {
        bodyHtml += `<div class="quiz-tf-row">`;
        [{ val: true, label: 'BETUL' }, { val: false, label: 'SALAH' }].forEach(opt => {
          let cls = 'quiz-tf-btn';
          if (isDone) {
            if (opt.val === q.ans) cls += ' correct';
            else if (userResp === opt.val) cls += ' wrong';
          }
          bodyHtml += `<button type="button" class="${cls}" data-action="tf" data-val="${opt.val}" ${isDone ? 'disabled' : ''}>${opt.label}</button>`;
        });
        bodyHtml += `</div>`;
      } else if (q.type === 'multi') {
        const picked = Array.isArray(userResp) ? userResp : [];
        bodyHtml += '<div class="quiz-opts">';
        q.opts.forEach((opt, oi) => {
          let cls = 'quiz-multi-item';
          const chk = picked.includes(oi) ? 'checked' : '';
          if (isDone) {
            if (q.ans.includes(oi)) cls += ' correct';
            else if (picked.includes(oi)) cls += ' wrong';
          }
          bodyHtml += `<label class="${cls}"><input type="checkbox" value="${oi}" ${chk} ${isDone ? 'disabled' : ''}> <span>${escapeQuizHtml(opt)}</span></label>`;
        });
        bodyHtml += '</div>';
        if (!isDone) {
          bodyHtml += `<div style="margin-top:0.65rem;"><button type="button" class="fq-btn primary" data-action="check-multi">✓ Semak Pilihan</button></div>`;
        }
      } else if (q.type === 'fill') {
        const savedVals = Array.isArray(userResp) ? userResp : [];
        const rawTpl = Array.isArray(q.parts) ? q.parts.join(' ') : String(q.template || q.q || '');
        const parts = rawTpl.split(/(\[\d+\]|\{\d+\})/);
        let fillHtml = '';
        if (q.q && Array.isArray(q.parts)) {
          fillHtml += `<div class="quiz-q-text" style="margin-bottom:0.45rem;">${escapeQuizHtml(q.q)}</div>`;
        }
        parts.forEach(part => {
          const m = /^[\[{](\d+)[\]}]$/.exec(part);
          if (m) {
            const bi = parseInt(m[1], 10);
            const blank = (q.blanks || [])[bi];
            if (blank) {
              let selCls = 'quiz-fill-select';
              if (isDone) {
                selCls += (savedVals[bi] === blank.ans) ? ' correct' : ' wrong';
              }
              fillHtml += `<select class="${selCls}" data-blank="${bi}" ${isDone ? 'disabled' : ''}><option value="">-- pilih --</option>`;
              blank.opts.forEach((o, oi) => {
                const selectedAttr = (isDone && savedVals[bi] === oi) ? 'selected' : '';
                fillHtml += `<option value="${oi}" ${selectedAttr}>${escapeQuizHtml(o)}</option>`;
              });
              fillHtml += `</select>`;
            }
          } else {
            fillHtml += escapeQuizHtml(part);
          }
        });
        bodyHtml += `<div class="quiz-fill-wrap">${fillHtml}</div>`;
        if (!isDone) {
          bodyHtml += `<button type="button" class="fq-btn primary" data-action="check-fill">✓ Semak Isian</button>`;
        }
      } else if (q.type === 'match') {
        const pairs = q.pairs || [];
        const bIndices = pairs.map((_, bi) => bi);
        const rotatedB = bIndices.map((_, k) => (k + 1) % bIndices.length);
        const solvedMap = (userResp && typeof userResp === 'object') ? userResp : {};
        matchTemp[idx] = { selA: null, pairsMap: Object.assign({}, solvedMap) };

        let colA = `<div class="quiz-match-col-title">Kotak A (Konsep / Istilah)</div>`;
        pairs.forEach((p, ai) => {
          const paired = Object.prototype.hasOwnProperty.call(solvedMap, ai);
          colA += `<button type="button" class="quiz-match-chip ${isDone || paired ? 'matched' : ''}" data-match-side="A" data-ai="${ai}" ${isDone || paired ? 'disabled' : ''}>${ai + 1}. ${escapeQuizHtml(p.a)}</button>`;
        });

        let colB = `<div class="quiz-match-col-title">Kotak B (Padanan Tepat)</div>`;
        const usedBs = new Set(Object.values(solvedMap));
        rotatedB.forEach((bi) => {
          const pairedB = isDone || usedBs.has(bi);
          colB += `<button type="button" class="quiz-match-chip ${pairedB ? 'matched' : ''}" draggable="${!pairedB}" data-match-side="B" data-bi="${bi}" ${pairedB ? 'disabled' : ''}>${escapeQuizHtml(pairs[bi].b)}</button>`;
        });
        bodyHtml += `<div class="quiz-match-grid"><div>${colA}</div><div>${colB}</div></div>`;
      }

      const expCls = isDone ? (isOk ? 'quiz-exp show ok' : 'quiz-exp show err') : 'quiz-exp';
      const expPrefix = isDone ? (isOk ? '✅ Tepat! ' : '❌ Kurang tepat. ') : '';
      bodyHtml += `<div class="${expCls}">${isDone ? expPrefix + escapeQuizHtml(q.exp || '') : ''}</div>`;

      card.innerHTML = bodyHtml;

      if (!isDone) {
        if (q.type === 'single') {
          card.querySelectorAll('[data-action="single"]').forEach(btn => {
            btn.addEventListener('click', () => {
              const keepY = window.scrollY;
              const oi = parseInt(btn.getAttribute('data-opt'), 10);
              quizState.responses[idx] = oi;
              quizState.answers[idx] = (oi === q.ans);
              saveQuizState();
              rerenderFn();
              requestAnimationFrame(() => window.scrollTo(0, keepY));
            });
          });
        } else if (q.type === 'tf') {
          card.querySelectorAll('[data-action="tf"]').forEach(btn => {
            btn.addEventListener('click', () => {
              const keepY = window.scrollY;
              const val = (btn.getAttribute('data-val') === 'true');
              quizState.responses[idx] = val;
              quizState.answers[idx] = (val === q.ans);
              saveQuizState();
              rerenderFn();
              requestAnimationFrame(() => window.scrollTo(0, keepY));
            });
          });
        } else if (q.type === 'multi') {
          const checkBtn = card.querySelector('[data-action="check-multi"]');
          if (checkBtn) {
            checkBtn.addEventListener('click', () => {
              const checked = Array.from(card.querySelectorAll('input[type="checkbox"]:checked')).map(i => parseInt(i.value, 10)).sort((a, b) => a - b);
              if (checked.length === 0) {
                showToast('Sila tandakan sekurang-kurangnya satu jawapan sebelum menyemak.');
                return;
              }
              const keepY = window.scrollY;
              const ansSorted = (q.ans || []).slice().sort((a, b) => a - b);
              const ok = checked.length === ansSorted.length && checked.every((v, k) => v === ansSorted[k]);
              quizState.responses[idx] = checked;
              quizState.answers[idx] = ok;
              saveQuizState();
              rerenderFn();
              requestAnimationFrame(() => window.scrollTo(0, keepY));
            });
          }
        } else if (q.type === 'fill') {
          const checkFillBtn = card.querySelector('[data-action="check-fill"]');
          if (checkFillBtn) {
            checkFillBtn.addEventListener('click', () => {
              const selects = Array.from(card.querySelectorAll('select.quiz-fill-select'));
              const chosen = selects.map(s => s.value === '' ? -1 : parseInt(s.value, 10));
              if (chosen.some(v => v < 0)) {
                showToast('Sila lengkapkan semua tempat kosong sebelum menyemak.');
                return;
              }
              const keepY = window.scrollY;
              const ok = (q.blanks || []).every((b, bi) => chosen[bi] === b.ans);
              quizState.responses[idx] = chosen;
              quizState.answers[idx] = ok;
              saveQuizState();
              rerenderFn();
              requestAnimationFrame(() => window.scrollTo(0, keepY));
            });
          }
        } else if (q.type === 'match') {
          const pairs = q.pairs || [];
          const handlePairAttempt = (ai, bi, btnA, btnB) => {
            if (ai === bi) {
              matchTemp[idx].pairsMap[ai] = bi;
              matchTemp[idx].selA = null;
              if (btnA) { btnA.classList.remove('selected'); btnA.classList.add('matched'); btnA.disabled = true; }
              if (btnB) { btnB.classList.add('matched'); btnB.disabled = true; btnB.setAttribute('draggable', 'false'); }
              if (Object.keys(matchTemp[idx].pairsMap).length === pairs.length) {
                const keepY = window.scrollY;
                quizState.responses[idx] = Object.assign({}, matchTemp[idx].pairsMap);
                quizState.answers[idx] = true;
                saveQuizState();
                rerenderFn();
                requestAnimationFrame(() => window.scrollTo(0, keepY));
              }
            } else {
              if (btnB) {
                btnB.classList.add('wrong-flash');
                setTimeout(() => btnB.classList.remove('wrong-flash'), 450);
              }
              showToast('Padanan belum tepat — cuba padankan dengan konsep yang sepadan.');
            }
          };

          card.querySelectorAll('[data-match-side="A"]').forEach(btnA => {
            const ai = parseInt(btnA.getAttribute('data-ai'), 10);
            btnA.addEventListener('click', () => {
              card.querySelectorAll('[data-match-side="A"]').forEach(el => el.classList.remove('selected'));
              matchTemp[idx].selA = ai;
              btnA.classList.add('selected');
            });
            btnA.addEventListener('dragover', (e) => { e.preventDefault(); });
            btnA.addEventListener('drop', (e) => {
              e.preventDefault();
              const biStr = e.dataTransfer ? e.dataTransfer.getData('text/plain') : '';
              const bi = parseInt(biStr, 10);
              if (!isNaN(bi)) {
                const btnB = card.querySelector(`[data-match-side="B"][data-bi="${bi}"]`);
                handlePairAttempt(ai, bi, btnA, btnB);
              }
            });
          });

          card.querySelectorAll('[data-match-side="B"]').forEach(btnB => {
            const bi = parseInt(btnB.getAttribute('data-bi'), 10);
            btnB.addEventListener('dragstart', (e) => {
              if (e.dataTransfer) e.dataTransfer.setData('text/plain', String(bi));
            });
            btnB.addEventListener('click', () => {
              const selA = matchTemp[idx].selA;
              if (selA === null || selA === undefined) {
                showToast('Pilih satu item daripada Kotak A dahulu.');
                return;
              }
              const btnA = card.querySelector(`[data-match-side="A"][data-ai="${selA}"]`);
              handlePairAttempt(selA, bi, btnA, btnB);
            });
          });
        }
      }

      containerEl.appendChild(card);
    });
  }

  function renderQuizDashboard(contentBodyEl) {
    const groups = getQuizGroups();
    if (!groups.length) {
      contentBodyEl.innerHTML = '<div class="quiz-dash-card">Data kuiz belum dimuatkan.</div>';
      return;
    }
    if (!groups.some(g => g.id === quizState.activeGroupId)) {
      quizState.activeGroupId = groups[0].id;
    }

    const overall = getOverallStats();
    const activeGroup = groups.find(g => g.id === quizState.activeGroupId) || groups[0];
    const gStat = getGroupStats(activeGroup.id);
    const unlocked = gStat.total > 0 && gStat.answered >= gStat.total;
    const isSchemaOpen = unlocked && !!quizState.schemaOpen[activeGroup.id];

    const dash = document.createElement('div');
    dash.id = 'quizDashboard';
    dash.className = 'quiz-dash-card';

    let chipsHtml = '';
    groups.forEach(g => {
      const st = getGroupStats(g.id);
      const activeCls = g.id === activeGroup.id ? 'active' : '';
      chipsHtml += `<button type="button" class="quiz-group-chip ${activeCls}" data-group-id="${g.id}"><div class="quiz-group-chip-top"><span>${escapeQuizHtml(g.short)}</span><span>${st.correct}/${st.total}</span></div><div class="quiz-group-chip-title">${escapeQuizHtml(g.title)}</div></button>`;
    });

    dash.innerHTML = `
      <div class="quiz-dash-top">
        <div>
          <div class="quiz-dash-title">📊 Kemajuan Keseluruhan Kuiz Al-Masār</div>
          <div class="quiz-dash-sub">5 Jenis Soalan Seimbang • Dijawab: ${overall.answered} / ${overall.total} soalan</div>
        </div>
        <div class="quiz-dash-score-pill" id="quizOverallScore">${overall.correct} / ${overall.total} (${overall.pct}%)</div>
      </div>
      <div class="quiz-dash-bar-wrap"><div class="quiz-dash-bar-fill" style="width:${overall.pct}%"></div></div>
      <div class="quiz-group-grid">${chipsHtml}</div>
    `;
    contentBodyEl.appendChild(dash);

    const gPct = gStat.total ? Math.round((gStat.correct / gStat.total) * 100) : 0;
    const metaBox = document.createElement('div');
    metaBox.id = 'quizActiveMeta';
    metaBox.className = 'quiz-active-meta';
    metaBox.innerHTML = `
      <div>
        <div class="quiz-active-title">${escapeQuizHtml(activeGroup.title)}</div>
        <div class="quiz-active-stat">Skor Bahagian: <strong>${gStat.correct} / ${gStat.total} (${gPct}%)</strong> • Dijawab: ${gStat.answered} / ${gStat.total}</div>
      </div>
      <div class="quiz-actions-row">
        <button type="button" class="fq-btn ${unlocked ? 'schema-open' : 'schema-locked'}" id="btnToggleQuizSchema" aria-disabled="${!unlocked}">
          ${unlocked ? (isSchemaOpen ? '🔓 Tutup Skema Jawapan' : '🔓 Buka Skema Jawapan') : '🔒 Buka Skema Jawapan'}
        </button>
        <button type="button" class="fq-btn" id="btnResetActiveQuizGroup">↺ Set Semula Bahagian</button>
      </div>
    `;
    contentBodyEl.appendChild(metaBox);

    if (isSchemaOpen) {
      const schemaWrap = document.createElement('div');
      schemaWrap.innerHTML = buildSchemaBoxHtml(activeGroup.id);
      contentBodyEl.appendChild(schemaWrap.firstChild);
    }

    const qContainer = document.createElement('div');
    qContainer.id = 'quizContainer';
    contentBodyEl.appendChild(qContainer);
    renderQuizCardsInto(qContainer, activeGroup.id, () => {
      contentBodyEl.innerHTML = '';
      renderQuizDashboard(contentBodyEl);
    });

    dash.querySelectorAll('.quiz-group-chip').forEach(btn => {
      btn.addEventListener('click', () => {
        const keepY = window.scrollY;
        quizState.activeGroupId = btn.getAttribute('data-group-id');
        saveQuizState();
        contentBodyEl.innerHTML = '';
        renderQuizDashboard(contentBodyEl);
        requestAnimationFrame(() => window.scrollTo(0, keepY));
      });
    });

    const schemaBtn = metaBox.querySelector('#btnToggleQuizSchema');
    if (schemaBtn) {
      schemaBtn.addEventListener('click', () => {
        if (!unlocked) {
          openQuizLockModal(gStat.answered, gStat.total);
          return;
        }
        const keepY = window.scrollY;
        quizState.schemaOpen[activeGroup.id] = !quizState.schemaOpen[activeGroup.id];
        saveQuizState();
        contentBodyEl.innerHTML = '';
        renderQuizDashboard(contentBodyEl);
        requestAnimationFrame(() => window.scrollTo(0, keepY));
      });
    }

    const resetBtn = metaBox.querySelector('#btnResetActiveQuizGroup');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        const keepY = window.scrollY;
        getGroupItemsWithIndex(activeGroup.id).forEach(({ idx }) => {
          delete quizState.answers[idx];
          delete quizState.responses[idx];
        });
        quizState.schemaOpen[activeGroup.id] = false;
        saveQuizState();
        contentBodyEl.innerHTML = '';
        renderQuizDashboard(contentBodyEl);
        showToast('Bahagian kuiz berjaya ditetapkan semula.');
        requestAnimationFrame(() => window.scrollTo(0, keepY));
      });
    }
  }

  function renderChapterEndQuiz(ch) {
    const mount = document.getElementById('readerEndQuiz');
    if (!mount) return;
    if (!ch || (state.layer !== 'layer1' && state.layer !== 'layer2')) {
      mount.innerHTML = '';
      return;
    }
    const groups = getQuizGroups();
    const grp = groups.find(g => Array.isArray(g.chIds) && g.chIds.includes(ch.id));
    if (!grp) {
      mount.innerHTML = '';
      return;
    }

    const gStat = getGroupStats(grp.id);
    const gPct = gStat.total ? Math.round((gStat.correct / gStat.total) * 100) : 0;
    const isLastSub = ch.subtopics && state.currentSubtopic >= ch.subtopics.length - 1;
    const isOpen = Object.prototype.hasOwnProperty.call(quizState.endBoxOpen, grp.id) ? !!quizState.endBoxOpen[grp.id] : isLastSub;
    const unlocked = gStat.total > 0 && gStat.answered >= gStat.total;
    const isSchemaOpen = unlocked && !!quizState.schemaOpen[grp.id];

    mount.innerHTML = '';
    const box = document.createElement('section');
    box.className = 'chapter-end-quiz-box';
    box.innerHTML = `
      <div class="chapter-end-quiz-head">
        <div>
          <div class="chapter-end-quiz-title">📝 Kuiz Pengukuhan Bahagian: ${escapeQuizHtml(grp.title)}</div>
          <div class="chapter-end-quiz-sub">Skor: <strong>${gStat.correct} / ${gStat.total} (${gPct}%)</strong> • Dijawab: ${gStat.answered} / ${gStat.total} • 5 Jenis Soalan</div>
        </div>
        <div class="quiz-actions-row">
          <button type="button" class="fq-btn ${unlocked ? 'schema-open' : 'schema-locked'}" id="btnReaderEndSchema" aria-disabled="${!unlocked}">
            ${unlocked ? (isSchemaOpen ? '🔓 Tutup Skema' : '🔓 Buka Skema Jawapan') : '🔒 Skema Jawapan'}
          </button>
          <button type="button" class="fq-btn primary" id="btnToggleReaderEndQuiz">${isOpen ? '▲ Sembunyikan Kuiz' : `▼ Buka Kuiz (${gStat.total} Soalan)`}</button>
        </div>
      </div>
    `;
    mount.appendChild(box);

    if (isOpen) {
      if (isSchemaOpen) {
        const scWrap = document.createElement('div');
        scWrap.style.marginTop = '0.9rem';
        scWrap.innerHTML = buildSchemaBoxHtml(grp.id);
        box.appendChild(scWrap);
      }
      const listEl = document.createElement('div');
      listEl.style.marginTop = '0.95rem';
      box.appendChild(listEl);
      renderQuizCardsInto(listEl, grp.id, () => renderChapterEndQuiz(ch));
    }

    const schemaBtn = box.querySelector('#btnReaderEndSchema');
    if (schemaBtn) {
      schemaBtn.addEventListener('click', () => {
        if (!unlocked) {
          openQuizLockModal(gStat.answered, gStat.total);
          return;
        }
        const keepY = window.scrollY;
        quizState.schemaOpen[grp.id] = !quizState.schemaOpen[grp.id];
        saveQuizState();
        renderChapterEndQuiz(ch);
        requestAnimationFrame(() => window.scrollTo(0, keepY));
      });
    }

    const toggleBtn = box.querySelector('#btnToggleReaderEndQuiz');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', () => {
        const keepY = window.scrollY;
        quizState.endBoxOpen[grp.id] = !isOpen;
        saveQuizState();
        renderChapterEndQuiz(ch);
        requestAnimationFrame(() => window.scrollTo(0, keepY));
      });
    }
  }

  // ==========================================================================
  // PAPARAN TAMBAHAN: MODUL & PETA, GLOSARI ISTILAH, NOTA & ARKIB (FASA D)
  // ==========================================================================
  function escExtrasHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function fmtExtrasRich(str) {
    let html = escExtrasHtml(str)
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>');
    if (typeof formatSmartItalicHtml === 'function') {
      html = formatSmartItalicHtml(html);
    }
    return html;
  }

  function openPosterLightbox(inf) {
    const dlg = document.getElementById('posterLightbox');
    if (!dlg || !inf) return;
    const img = document.getElementById('posterLightboxImg');
    const title = document.getElementById('posterLightboxTitle');
    const cap = document.getElementById('posterLightboxCaption');
    if (img) {
      img.src = inf.src;
      img.alt = inf.title.replace(/<[^>]+>/g, '');
    }
    if (title) title.innerHTML = inf.title;
    if (cap) cap.innerHTML = inf.caption;
    if (typeof dlg.showModal === 'function') {
      if (!dlg.open) dlg.showModal();
    } else {
      dlg.setAttribute('open', '');
    }
  }

  const posterDlgEl = document.getElementById('posterLightbox');
  const closePosterBtn = document.getElementById('closePosterLightbox');
  if (closePosterBtn && posterDlgEl) {
    closePosterBtn.addEventListener('click', () => {
      if (typeof posterDlgEl.close === 'function') posterDlgEl.close();
      else posterDlgEl.removeAttribute('open');
    });
  }
  if (posterDlgEl) {
    posterDlgEl.addEventListener('click', (e) => {
      if (e.target === posterDlgEl) {
        if (typeof posterDlgEl.close === 'function') posterDlgEl.close();
        else posterDlgEl.removeAttribute('open');
      }
    });
  }

  // ---------- LAYER 5: MODUL & PETA ----------
  function renderModulPetaView(container) {
    const phases = [
      'all',
      ...Array.from(new Set((EXTRAS.modules || []).map(m => m.phase).filter(Boolean)))
    ];
    const hero = document.createElement('div');
    hero.className = 'extras-hero-card';
    hero.innerHTML = `
      <h3>🗺️ Peta Konsep, ${(EXTRAS.infographics || []).length} Poster Infografik &amp; ${(EXTRAS.modules || []).length || 22} Modul Bahagian</h3>
      <p>Gambaran besar struktur kitab <em>Al-Masār</em> daripada Prakata / Mukadimah hingga Bab 20 dan Khatimah merentasi fasa dasar perancangan, pengasasan, keterbukaan, pengumpulan kader, dan strategi peradaban.</p>
    `;
    container.appendChild(hero);

    const posterHeading = document.createElement('div');
    posterHeading.className = 'extras-section-title';
    posterHeading.innerHTML = `<span>🖼️ Galeri Poster Peta Konsep (${(EXTRAS.infographics || []).length} Infografik SVG)</span>`;
    container.appendChild(posterHeading);

    const postersGrid = document.createElement('div');
    postersGrid.className = 'posters-grid';
    const posters = EXTRAS.infographics || [];
    postersGrid.innerHTML = posters.length
      ? posters.map((inf, idx) => `
          <article class="extras-card poster-card">
            <img src="${escExtrasHtml(inf.src)}" alt="${escExtrasHtml(inf.title.replace(/&amp;/g, '&'))}" loading="lazy" data-poster-idx="${idx}" />
            <h4>${inf.title}</h4>
            <p>${inf.caption}</p>
            <div class="extras-card-actions">
              <button type="button" class="hikmah-card-btn" data-zoom-poster="${idx}">🔍 Zum Penuh</button>
              <button type="button" class="hikmah-card-btn" data-jump-ch="${inf.targetCh}" data-jump-st="${inf.targetSt}">📖 Buka Bab</button>
            </div>
          </article>
        `).join('')
      : '<div style="grid-column:1/-1;color:var(--text-muted);padding:1rem;">Infografik peta konsep sedang disediakan dalam Fasa D.</div>';
    container.appendChild(postersGrid);

    postersGrid.querySelectorAll('[data-zoom-poster], img[data-poster-idx]').forEach(el => {
      el.addEventListener('click', () => {
        const idx = parseInt(el.dataset.zoomPoster ?? el.dataset.posterIdx, 10);
        if (posters[idx]) openPosterLightbox(posters[idx]);
      });
    });
    postersGrid.querySelectorAll('[data-jump-ch]').forEach(btn => {
      btn.addEventListener('click', () => {
        navigateTo(parseInt(btn.dataset.jumpCh, 10), parseInt(btn.dataset.jumpSt || '0', 10), 'layer1');
      });
    });

    const modHeading = document.createElement('div');
    modHeading.className = 'extras-section-title';
    modHeading.innerHTML = `<span>📚 ${(EXTRAS.modules || []).length || 22} Modul Bahagian Kitab (Mukadimah, Bab 1–20 &amp; Khatimah)</span>`;
    container.appendChild(modHeading);

    const filterBar = document.createElement('div');
    filterBar.className = 'hikmah-filter-chips';
    filterBar.style.marginBottom = '1rem';
    filterBar.innerHTML = phases.map(ph => `
      <button type="button" class="hikmah-chip-btn ${extrasState.phase === ph ? 'active' : ''}" data-phase="${escExtrasHtml(ph)}">
        ${ph === 'all' ? `Semua (${(EXTRAS.modules || []).length})` : escExtrasHtml(ph)}
      </button>
    `).join('');
    container.appendChild(filterBar);

    const modsGrid = document.createElement('div');
    modsGrid.className = 'extras-grid-2';
    container.appendChild(modsGrid);

    function paintModules() {
      const list = (EXTRAS.modules || []).filter(m => extrasState.phase === 'all' || m.phase === extrasState.phase);
      modsGrid.innerHTML = list.map(m => `
        <article class="extras-card">
          <div class="extras-card-meta">
            <span class="extras-badge">MODUL ${escExtrasHtml(m.num)} · ${escExtrasHtml(m.pages)}</span>
            <span class="extras-badge extras-badge-emerald">${escExtrasHtml(m.phase)}</span>
          </div>
          <p class="extras-card-ar" dir="rtl" lang="ar">${escExtrasHtml(fmtAlmasarAr(m.titleAr))}</p>
          <h4>${escExtrasHtml(m.title)}</h4>
          <p>${fmtExtrasRich(m.desc)}</p>
          <div class="extras-card-actions">
            <button type="button" class="hikmah-card-btn" data-jump-ch="${m.targetCh}" data-jump-st="${m.targetSt}">Terokai Bahagian →</button>
          </div>
        </article>
      `).join('');

      modsGrid.querySelectorAll('[data-jump-ch]').forEach(btn => {
        btn.addEventListener('click', () => {
          navigateTo(parseInt(btn.dataset.jumpCh, 10), parseInt(btn.dataset.jumpSt || '0', 10), 'layer1');
        });
      });
    }

    filterBar.querySelectorAll('[data-phase]').forEach(btn => {
      btn.addEventListener('click', () => {
        extrasState.phase = btn.dataset.phase;
        filterBar.querySelectorAll('[data-phase]').forEach(b => b.classList.toggle('active', b === btn));
        paintModules();
      });
    });

    paintModules();
  }

  // ---------- LAYER 6: GLOSARI ISTILAH ----------
  function renderGlosariView(container) {
    const allTerms = EXTRAS.glossary || [];
    const cats = ['all', ...Array.from(new Set(allTerms.map(t => t.cat)))];

    const hero = document.createElement('div');
    hero.className = 'extras-hero-card';
    hero.innerHTML = `
      <h3>📚 Glosari Istilah Perancangan, Tanzim &amp; Siasah Dakwah — Al-Masār</h3>
      <p>Himpunan ${allTerms.length} istilah kunci merangkumi falsafah *takhtīṭ*, *marḥaliyyah*, *tajmī‘*, *iṣṭifā’*, keanjalan tanzim, dan kepimpinan generasi lengkap dengan teks Arab bertasykil, bacaan suara, serta rujukan bab.</p>
    `;
    container.appendChild(hero);

    const toolbar = document.createElement('div');
    toolbar.className = 'extras-toolbar';
    toolbar.innerHTML = `
      <search class="extras-search-wrap">
        <label for="glossaryFilterInput" class="sr-only">Cari istilah glosari Arab atau Rumi</label>
        <span class="extras-search-icon" aria-hidden="true">🔍</span>
        <input id="glossaryFilterInput" type="search" class="hikmah-search-input" placeholder="Cari istilah Arab (contoh: التخطيط), Rumi, atau huraian..." value="${escExtrasHtml(extrasState.glossaryQuery)}" autocomplete="off" />
      </search>
      <div class="hikmah-filter-chips" id="glossaryCatChips">
        ${cats.map(c => `<button type="button" class="hikmah-chip-btn ${extrasState.glossaryCat === c ? 'active' : ''}" data-cat="${escExtrasHtml(c)}">${c === 'all' ? `Semua (${allTerms.length})` : escExtrasHtml(c)}</button>`).join('')}
      </div>
    `;
    container.appendChild(toolbar);

    const countEl = document.createElement('div');
    countEl.className = 'extras-count-meta';
    container.appendChild(countEl);

    const grid = document.createElement('div');
    grid.className = 'extras-grid-2';
    container.appendChild(grid);

    function paintGlossary() {
      const q = normalizeSearchText(extrasState.glossaryQuery);
      const filtered = allTerms.filter(item => {
        if (extrasState.glossaryCat !== 'all' && item.cat !== extrasState.glossaryCat) return false;
        if (!q) return true;
        return normalizeSearchText(item.ar).includes(q)
          || normalizeSearchText(item.term).includes(q)
          || normalizeSearchText(item.def).includes(q)
          || normalizeSearchText(item.cat).includes(q);
      });

      countEl.textContent = `Memaparkan ${filtered.length} daripada ${allTerms.length} istilah`;
      if (!filtered.length) {
        grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:2rem;color:var(--text-muted);">Tiada istilah sepadan dengan kata kunci carian anda.</div>';
        return;
      }

      grid.innerHTML = filtered.map((item, idx) => `
        <article class="extras-card">
          <div class="extras-card-meta">
            <span class="extras-badge">${escExtrasHtml(item.cat)}</span>
            <span class="extras-badge extras-badge-emerald">${escExtrasHtml((data.chapters[item.targetCh] || {}).number || 'BAB')}</span>
          </div>
          <div class="extras-card-ar-row">
            <button type="button" class="btn-listen-ar-para" data-speak-glos="${idx}" title="Dengar bacaan Arab istilah ini" aria-label="Dengar bacaan Arab ${escExtrasHtml(item.term)}">🔊</button>
            <p class="extras-card-ar" dir="rtl" lang="ar">${escExtrasHtml(fmtAlmasarAr(item.ar))}</p>
          </div>
          <h4>${escExtrasHtml(item.term)}</h4>
          <p>${fmtExtrasRich(item.def)}</p>
          <div class="extras-card-actions">
            <button type="button" class="hikmah-card-btn" data-jump-ch="${item.targetCh}" data-jump-st="${item.targetSt}">📖 Lihat dalam Bab →</button>
          </div>
        </article>
      `).join('');

      grid.querySelectorAll('[data-speak-glos]').forEach(btn => {
        btn.addEventListener('click', () => {
          const item = filtered[parseInt(btn.dataset.speakGlos, 10)];
          if (item && typeof speakArabicText === 'function') {
            grid.querySelectorAll('.btn-listen-ar-para.speaking').forEach(b => b.classList.remove('speaking'));
            btn.classList.add('speaking');
            speakArabicText(item.ar, { type: 'extra', id: 'glos-' + btn.dataset.speakGlos }, () => {
              btn.classList.remove('speaking');
            });
          }
        });
      });
      grid.querySelectorAll('[data-jump-ch]').forEach(btn => {
        btn.addEventListener('click', () => {
          navigateTo(parseInt(btn.dataset.jumpCh, 10), parseInt(btn.dataset.jumpSt || '0', 10), 'layer1');
        });
      });
    }

    const searchInputEl = toolbar.querySelector('#glossaryFilterInput');
    if (searchInputEl) {
      searchInputEl.addEventListener('input', (e) => {
        extrasState.glossaryQuery = e.target.value;
        paintGlossary();
      });
    }
    toolbar.querySelectorAll('[data-cat]').forEach(btn => {
      btn.addEventListener('click', () => {
        extrasState.glossaryCat = btn.dataset.cat;
        toolbar.querySelectorAll('[data-cat]').forEach(b => b.classList.toggle('active', b === btn));
        paintGlossary();
      });
    });

    paintGlossary();
  }

  // ---------- LAYER 7: NOTA & ARKIB ----------
  function buildAllFootnotesIndex() {
    const out = [];
    (data.chapters || []).forEach((ch, chIdx) => {
      (ch.subtopics || []).forEach((sub, subIdx) => {
        (sub.footnotes || []).forEach((fn) => {
          const fId = (typeof fn === 'object' && fn !== null) ? (fn.id ?? fn.number) : fn;
          let fText = (typeof fn === 'object' && fn !== null) ? (fn.text || '') : '';
          if (!fText && ch.footnotes) {
            const found = ch.footnotes.find(f => (typeof f === 'object' ? f.id : f) == fId);
            if (found) fText = (typeof found === 'object') ? found.text : found;
          }
          out.push({
            id: fId,
            text: fText,
            chIdx,
            subIdx,
            chNum: ch.number,
            subTitle: sub.title
          });
        });
      });
    });
    return out;
  }

  function renderArkibView(container) {
    const allFootnotes = buildAllFootnotesIndex();
    const allScholars = EXTRAS.scholars || [];
    const allBib = EXTRAS.bibliography || [];

    const hero = document.createElement('div');
    hero.className = 'extras-hero-card';
    hero.innerHTML = `
      <h3>🗂️ Nota Kaki Takhrij, Tokoh Ulama &amp; Bibliografi Rujukan</h3>
      <p>Arkib sumber ilmiah lengkap kitab <em>Al-Masār</em>: ${allFootnotes.length} nota kaki rujukan teks, ${allScholars.length} profil tokoh klasik serta pemikir moden, dan ${allBib.length} kategori bibliografi kitab.</p>
    `;
    container.appendChild(hero);

    const toolbar = document.createElement('div');
    toolbar.className = 'extras-toolbar';
    toolbar.innerHTML = `
      <search class="extras-search-wrap">
        <label for="arkibSearchInput" class="sr-only">Cari nota kaki, tokoh ulama, atau kitab rujukan</label>
        <span class="extras-search-icon" aria-hidden="true">🔍</span>
        <input id="arkibSearchInput" type="search" class="hikmah-search-input" placeholder="Cari nombor nota, nama tokoh (cth: al-Bannā), atau kitab..." value="${escExtrasHtml(extrasState.arkibQuery)}" autocomplete="off" />
      </search>
      <div class="extras-filter-row">
        <div class="extras-seg-group" id="arkibViewSeg" role="group" aria-label="Pilih Paparan Arkib">
          <button type="button" class="hikmah-chip-btn ${extrasState.arkibView === 'footnotes' ? 'active' : ''}" data-aview="footnotes">Nota Kaki (${allFootnotes.length})</button>
          <button type="button" class="hikmah-chip-btn ${extrasState.arkibView === 'scholars' ? 'active' : ''}" data-aview="scholars">Tokoh Ulama (${allScholars.length})</button>
          <button type="button" class="hikmah-chip-btn ${extrasState.arkibView === 'bibliography' ? 'active' : ''}" data-aview="bibliography">Bibliografi (${allBib.length})</button>
        </div>
        <div class="extras-seg-group" id="arkibEraSeg" role="group" aria-label="Tapis Era Tokoh" style="${extrasState.arkibView === 'scholars' ? '' : 'display:none;'}">
          <button type="button" class="hikmah-chip-btn ${extrasState.arkibEra === 'all' ? 'active' : ''}" data-era="all">Semua</button>
          <button type="button" class="hikmah-chip-btn ${extrasState.arkibEra === 'klasik' ? 'active' : ''}" data-era="klasik">Klasik</button>
          <button type="button" class="hikmah-chip-btn ${extrasState.arkibEra === 'moden' ? 'active' : ''}" data-era="moden">Moden</button>
        </div>
      </div>
    `;
    container.appendChild(toolbar);

    const countEl = document.createElement('div');
    countEl.className = 'extras-count-meta';
    container.appendChild(countEl);

    const box = document.createElement('div');
    container.appendChild(box);

    function paintArkib() {
      const qRaw = (extrasState.arkibQuery || '').trim();
      const q = normalizeSearchText(qRaw);

      if (extrasState.arkibView === 'footnotes') {
        const filtered = allFootnotes.filter(fn => {
          if (!q) return true;
          return String(fn.id) === qRaw
            || normalizeSearchText(fn.text).includes(q)
            || normalizeSearchText(fn.subTitle).includes(q)
            || normalizeSearchText(fn.chNum).includes(q);
        });
        countEl.textContent = `Memaparkan ${filtered.length} daripada ${allFootnotes.length} nota kaki takhrij`;
        box.className = 'extras-fn-list';
        if (!filtered.length) {
          box.innerHTML = '<div style="text-align:center;padding:2rem;color:var(--text-muted);">Tiada nota kaki sepadan.</div>';
          return;
        }
        box.innerHTML = filtered.map(fn => `
          <article class="extras-fn-card">
            <div class="extras-card-meta">
              <span class="extras-badge">Nota [${fn.id}]</span>
              <span class="extras-badge extras-badge-emerald">${escExtrasHtml(fn.chNum)} · ${escExtrasHtml(fn.subTitle)}</span>
            </div>
            <div class="extras-fn-text">${fmtExtrasRich(fn.text)}</div>
            <div>
              <button type="button" class="hikmah-card-btn" data-jump-ch="${fn.chIdx}" data-jump-st="${fn.subIdx}">📖 Baca Subtopik →</button>
            </div>
          </article>
        `).join('');
        box.querySelectorAll('[data-jump-ch]').forEach(btn => {
          btn.addEventListener('click', () => {
            navigateTo(parseInt(btn.dataset.jumpCh, 10), parseInt(btn.dataset.jumpSt || '0', 10), 'layer1');
          });
        });
        return;
      }

      if (extrasState.arkibView === 'scholars') {
        const filtered = allScholars.filter(s => {
          if (extrasState.arkibEra !== 'all' && s.era !== extrasState.arkibEra) return false;
          if (!q) return true;
          return normalizeSearchText(s.name).includes(q)
            || normalizeSearchText(s.nameAr).includes(q)
            || normalizeSearchText(s.field).includes(q)
            || normalizeSearchText(s.mainWorks).includes(q)
            || normalizeSearchText(s.bio).includes(q)
            || normalizeSearchText(s.contribution).includes(q);
        });
        countEl.textContent = `Memaparkan ${filtered.length} daripada ${allScholars.length} tokoh ulama & pemikir rujukan`;
        box.className = 'extras-grid-2';
        if (!filtered.length) {
          box.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:2rem;color:var(--text-muted);">Tiada tokoh ulama sepadan.</div>';
          return;
        }
        box.innerHTML = filtered.map((s, idx) => `
          <article class="extras-card">
            <div class="extras-card-meta">
              <span class="extras-badge ${s.era === 'klasik' ? '' : 'extras-badge-emerald'}">${s.era === 'klasik' ? 'Ulama Klasik' : 'Tokoh Moden'}</span>
              <span class="extras-badge">${escExtrasHtml(s.dates)}</span>
            </div>
            <div class="extras-card-ar-row">
              <button type="button" class="btn-listen-ar-para" data-speak-sch="${idx}" title="Dengar sebutan nama Arab tokoh" aria-label="Dengar sebutan Arab ${escExtrasHtml(s.name)}">🔊</button>
              <p class="extras-card-ar" dir="rtl" lang="ar">${escExtrasHtml(fmtAlmasarAr(s.nameAr))}</p>
            </div>
            <h4>${escExtrasHtml(s.name)}</h4>
            <p style="font-size:0.82rem;color:var(--gold-light);font-weight:600;">${escExtrasHtml(s.field)} · ${escExtrasHtml(s.citations)}</p>
            <p><strong>Karya Dipetik:</strong> ${fmtExtrasRich(s.mainWorks)}</p>
            <p>${fmtExtrasRich(s.bio)}</p>
            <p><strong>Sumbangan dalam Al-Masār:</strong> ${fmtExtrasRich(s.contribution)}</p>
          </article>
        `).join('');
        box.querySelectorAll('[data-speak-sch]').forEach(btn => {
          btn.addEventListener('click', () => {
            const s = filtered[parseInt(btn.dataset.speakSch, 10)];
            if (s && typeof speakArabicText === 'function') {
              box.querySelectorAll('.btn-listen-ar-para.speaking').forEach(b => b.classList.remove('speaking'));
              btn.classList.add('speaking');
              speakArabicText(s.nameAr, { type: 'extra', id: 'sch-' + btn.dataset.speakSch }, () => {
                btn.classList.remove('speaking');
              });
            }
          });
        });
        return;
      }

      const filteredCats = allBib.map(cat => {
        const books = (cat.books || []).filter(bk => {
          if (!q) return true;
          return normalizeSearchText(bk.title).includes(q)
            || normalizeSearchText(bk.author).includes(q)
            || normalizeSearchText(cat.category).includes(q);
        });
        return { ...cat, books };
      }).filter(cat => cat.books.length > 0);

      const totalBooks = filteredCats.reduce((acc, c) => acc + c.books.length, 0);
      countEl.textContent = `Memaparkan ${totalBooks} karya rujukan merentas ${filteredCats.length} kategori`;
      box.className = 'extras-grid-2';
      if (!filteredCats.length) {
        box.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:2rem;color:var(--text-muted);">Tiada kitab atau karya rujukan sepadan.</div>';
        return;
      }
      box.innerHTML = filteredCats.map(cat => `
        <article class="extras-card">
          <p class="extras-card-ar" dir="rtl" lang="ar">${escExtrasHtml(fmtAlmasarAr(cat.categoryAr))}</p>
          <h4>${escExtrasHtml(cat.category)}</h4>
          <ol class="bib-ordered-list">
            ${cat.books.map(bk => `<li><strong>${escExtrasHtml(bk.title)}</strong> — ${fmtExtrasRich(bk.author)}</li>`).join('')}
          </ol>
        </article>
      `).join('');
    }

    const searchInputEl = toolbar.querySelector('#arkibSearchInput');
    const eraSegEl = toolbar.querySelector('#arkibEraSeg');
    if (searchInputEl) {
      searchInputEl.addEventListener('input', (e) => {
        extrasState.arkibQuery = e.target.value;
        paintArkib();
      });
    }
    toolbar.querySelectorAll('[data-aview]').forEach(btn => {
      btn.addEventListener('click', () => {
        extrasState.arkibView = btn.dataset.aview;
        toolbar.querySelectorAll('[data-aview]').forEach(b => b.classList.toggle('active', b === btn));
        if (eraSegEl) eraSegEl.style.display = extrasState.arkibView === 'scholars' ? '' : 'none';
        paintArkib();
      });
    });
    toolbar.querySelectorAll('[data-era]').forEach(btn => {
      btn.addEventListener('click', () => {
        extrasState.arkibEra = btn.dataset.era;
        toolbar.querySelectorAll('[data-era]').forEach(b => b.classList.toggle('active', b === btn));
        paintArkib();
      });
    });

    paintArkib();
  }

  // Initial Boot
  renderSidebar();
  if (['layer3', 'layer4', 'layer5', 'layer6', 'layer7'].includes(state.layer)) {
    setLayer(state.layer);
  } else {
    setLayer(state.layer);
    navigateTo(0, 0, null, { skipScroll: true });
  }


  

  // === Open / Close Peradaban Spotlight Modal (Ummah Fadhilah & PBI) ===
  function togglePeradabanModal(show) {
    const modal = document.getElementById('modalPeradabanSpotlight');
    if (!modal) return;
    if (show) {
      modal.classList.add('show');
      modal.style.setProperty('display', 'flex', 'important');
      document.body.style.overflow = 'hidden';
      const bodyEl = modal.querySelector('.peradaban-modal-body, .tarbiah-modal-body');
      if (bodyEl) bodyEl.scrollTop = 0;
    } else {
      modal.classList.remove('show');
      modal.style.setProperty('display', 'none', 'important');
      document.body.style.overflow = '';
    }
    if (show && typeof state !== 'undefined' && state.mobileNavOpen) {
      if (typeof toggleMobileNav === 'function') {
        try { toggleMobileNav(false); } catch (e) { toggleMobileNav(); }
      }
    }
  }

  window.openPeradabanModal = () => togglePeradabanModal(true);
  window.closePeradabanModal = () => togglePeradabanModal(false);
  window.togglePeradabanModal = togglePeradabanModal;

  const peradabanSidebarTrigger = document.getElementById('sidebarPeradabanBtn');
  if (peradabanSidebarTrigger) {
    peradabanSidebarTrigger.addEventListener('click', (e) => {
      e.preventDefault();
      togglePeradabanModal(true);
    });
  }
  const peradabanHeaderTrigger = document.getElementById('btnHeaderPeradaban');
  if (peradabanHeaderTrigger) {
    peradabanHeaderTrigger.addEventListener('click', (e) => {
      e.preventDefault();
      togglePeradabanModal(true);
    });
  }
  const peradabanCloseX = document.getElementById('btnClosePeradabanModal');
  if (peradabanCloseX) {
    peradabanCloseX.addEventListener('click', (e) => {
      e.preventDefault();
      togglePeradabanModal(false);
    });
  }
  const peradabanCloseFooter = document.getElementById('btnPeradabanModalCloseFooter');
  if (peradabanCloseFooter) {
    peradabanCloseFooter.addEventListener('click', (e) => {
      e.preventDefault();
      togglePeradabanModal(false);
    });
  }
  const peradabanModalEl = document.getElementById('modalPeradabanSpotlight');
  if (peradabanModalEl) {
    peradabanModalEl.addEventListener('click', (e) => {
      if (e.target === peradabanModalEl) togglePeradabanModal(false);
    });
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeQuizLockModal();
      if (typeof window.closeTranslitModal === 'function') window.closeTranslitModal();
      const modal = document.getElementById('modalPeradabanSpotlight');
      if (modal && (modal.classList.contains('show') || modal.style.display === 'flex')) {
        togglePeradabanModal(false);
      }
    }
  });

  loadR2AudioManifest();
});
