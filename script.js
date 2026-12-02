/* nojoum7 — interactions */
(function () {
  "use strict";

  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));

  /* ---------- لا صور افتراضية أبداً ---------- */
  const BAD_IMG = /(^|\/)assets\/img\//;
  function usableImage(src) {
    return typeof src === "string" && src.trim() !== "" && !BAD_IMG.test(src);
  }
  function checkImage(src) {
    return new Promise(resolve => {
      if (!usableImage(src)) return resolve(false);
      const probe = new Image();
      let done = false;
      const end = ok => { if (!done) { done = true; resolve(ok); } };
      probe.onload = () => end(probe.naturalWidth > 0);
      probe.onerror = () => end(false);
      setTimeout(() => end(false), 6000);
      probe.src = src;
    });
  }
  async function withImages(list) {
    const ok = await Promise.all(list.map(it => checkImage(it.image)));
    return list.filter((_, i) => ok[i]);
  }
  /* إزالة أي عنصر ثابت في الصفحة يعتمد على صورة من assets/img (الشعارات مستثناة) */
  $$('[style*="assets/img/"]').forEach(el => {
    const card = el.closest(".tv-card, .video-card");
    if (card) card.remove();
    else { el.style.removeProperty("--slide-img"); el.style.removeProperty("--thumb"); }
  });
  $$('img[src*="assets/img/"]').forEach(img => {
    if (/logo/i.test(img.getAttribute("src"))) return;
    const card = img.closest(".news-item, .tv-card, .video-card");
    if (card) card.remove(); else img.remove();
  });

  /* ---------- toast ---------- */
  const toastEl = $("#toast");
  let toastTimer;
  function toast(message) {
    toastEl.textContent = message;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2600);
  }

  /* ---------- header shadow on scroll ---------- */
  const header = $("#siteHeader");
  const onScroll = () => header.classList.toggle("scrolled", window.scrollY > 12);
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* ---------- mobile menu ---------- */
  const menuBtn = $("#menuBtn");
  const menu = $("#mobileMenu");
  const overlay = $("#menuOverlay");
  const menuClose = $("#menuClose");

  function setMenu(open) {
    menu.classList.toggle("open", open);
    menu.setAttribute("aria-hidden", String(!open));
    menuBtn.setAttribute("aria-expanded", String(open));
    overlay.hidden = !open;
    document.body.style.overflow = open ? "hidden" : "";
  }
  menuBtn.addEventListener("click", () => setMenu(!menu.classList.contains("open")));
  menuClose.addEventListener("click", () => setMenu(false));
  overlay.addEventListener("click", () => setMenu(false));
  $$("#mobileMenu a").forEach(a => a.addEventListener("click", () => setMenu(false)));
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && menu.classList.contains("open")) setMenu(false);
  });

  /* ---------- hero carousel ---------- */
  const slides = $$(".hero-slide");
  const dotsWrap = $("#heroDots");
  const heroStage = $("#heroStage");
  let current = 0;
  let heroTimer;

  slides.forEach((_, i) => {
    const dot = document.createElement("button");
    dot.type = "button";
    dot.setAttribute("aria-label", `الشريحة ${i + 1}`);
    dot.addEventListener("click", () => { goToSlide(i); restartHero(); });
    dotsWrap.appendChild(dot);
  });
  const dots = $$("button", dotsWrap);

  function goToSlide(index) {
    current = (index + slides.length) % slides.length;
    slides.forEach((s, i) => s.classList.toggle("is-active", i === current));
    dots.forEach((d, i) => d.classList.toggle("is-active", i === current));
  }
  function restartHero() {
    clearInterval(heroTimer);
    heroTimer = setInterval(() => goToSlide(current + 1), 6000);
  }
  $("#heroPrev").addEventListener("click", () => { goToSlide(current - 1); restartHero(); });
  $("#heroNext").addEventListener("click", () => { goToSlide(current + 1); restartHero(); });
  heroStage.addEventListener("mouseenter", () => clearInterval(heroTimer));
  heroStage.addEventListener("mouseleave", restartHero);
  restartHero();

  /* swipe support */
  let touchX = null;
  heroStage.addEventListener("touchstart", e => { touchX = e.touches[0].clientX; }, { passive: true });
  heroStage.addEventListener("touchend", e => {
    if (touchX === null) return;
    const dx = e.changedTouches[0].clientX - touchX;
    if (Math.abs(dx) > 50) { goToSlide(current + (dx < 0 ? 1 : -1)); restartHero(); }
    touchX = null;
  }, { passive: true });

  /* ---------- news carousels ---------- */
  $$(".car-arrow").forEach(btn => {
    btn.addEventListener("click", () => {
      const track = document.getElementById(btn.dataset.carousel);
      if (!track) return;
      const card = track.querySelector("a");
      const step = card ? card.getBoundingClientRect().width + 14 : 280;
      track.scrollBy({ left: btn.classList.contains("car-next") ? step : -step, behavior: "smooth" });
    });
  });

  /* ---------- category filter + search ---------- */
  const chips = $$("#chips .chip");
  const searchInput = $("#searchInput");
  const noResult = $("#noResult");
  let newsItems = [];
  let activeFilter = "all";
  let showAll = false;

  function refreshNewsItems() {
    newsItems = $$("#newsGrid .news-item, #mixGrid .news-item");
    $$("#newsGrid .news-item.extra").forEach(item => {
      item.hidden = !showAll;
      item.classList.remove("is-hidden");
    });
  }
  refreshNewsItems();

  function applyFilters() {
    const term = searchInput.value.trim().toLowerCase();
    let visibleCount = 0;
    newsItems.forEach(item => {
      const categoryOk = activeFilter.startsWith("region:")
        ? item.dataset.region === activeFilter.split(":")[1]
        : (activeFilter === "all" || item.dataset.category === activeFilter);
      const textOk = !term || item.textContent.toLowerCase().includes(term);
      const extraOk = !item.classList.contains("extra") || showAll;
      const visible = categoryOk && textOk && extraOk;
      item.hidden = !visible;
      if (visible) visibleCount++;
    });
    noResult.hidden = visibleCount !== 0;
  }

  chips.forEach(chip => {
    chip.addEventListener("click", () => {
      chips.forEach(c => c.classList.remove("is-active"));
      chip.classList.add("is-active");
      activeFilter = chip.dataset.filter;
      applyFilters();
    });
  });

  searchInput.addEventListener("input", applyFilters);
  $("#searchForm").addEventListener("submit", () => {
    if (searchInput.value.trim()) {
      $("#news").scrollIntoView({ behavior: "smooth" });
      toast(`نتائج البحث عن: ${searchInput.value.trim()}`);
    } else {
      searchInput.focus();
    }
  });

  /* ---------- load more ---------- */
  const moreBtn = $("#moreBtn");
  moreBtn.addEventListener("click", () => {
    showAll = !showAll;
    moreBtn.innerHTML = showAll ? 'عرض أقل <span>↑</span>' : 'المزيد من الأخبار <span>↓</span>';
    applyFilters();
  });

  /* ---------- أخبار يومية من ملف RSS المُحدَّث ---------- */
  const escapeHtml = value => String(value || "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);

  function formatDate(iso) {
    try {
      return new Intl.DateTimeFormat("ar-MA", { day: "numeric", month: "short" }).format(new Date(iso));
    } catch (e) {
      return "";
    }
  }

  function internalLink(item) {
    return `href="article.html?id=${encodeURIComponent(item.id)}"`;
  }

  function newsCard(item, isExtra, index) {
    const cat = ["tv", "film", "theater", "music", "mix"].includes(item.category) ? item.category : "mix";
    return `<article class="news-item${isExtra ? " extra" : ""}" data-category="${cat}" data-region="${escapeHtml(item.region || "morocco")}">
      <div class="news-text">
        <a ${internalLink(item)}><h3>${escapeHtml(item.title)}</h3></a>
        <span class="cat cat-${cat}">${escapeHtml(item.category_label || cat)}</span>
        <span class="news-time">${formatDate(item.published)}</span>
      </div>
      <a class="news-thumb" ${internalLink(item)}><img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.title)}" onerror="this.closest('.news-item').remove()"></a>
    </article>`;
  }

  async function loadDailyNews() {
    try {
      const response = await fetch("assets/data/news.json", { cache: "no-store" });
      if (!response.ok) return;
      const data = await response.json();
      const list = data.items || [];
      /* قسم الفاشن محذوف: أي خبر قديم بهذا التصنيف يُعرض ضمن ميكس */
      list.forEach(it => {
        if (it.category === "fashion") { it.category = "mix"; it.category_label = "ميكس"; }
      });
      if (!list.length) {
        /* لا خبر بصورة حقيقية: نخفي النصوص الجاهزة بدل عرض محتوى وهمي */
        $$(".hero-content, .hero-strip").forEach(el => { el.hidden = true; });
        return;
      }

      /* الشريحة الرئيسية */
      const slides = $$(".hero-slide");
      slides.forEach((slide, i) => {
        const item = list[i % list.length];
        slide.style.setProperty("--slide-img", `url('${item.image}')`);
        const chip = $(".hero-chip", slide);
        const heading = $("h1", slide);
        const cta = $(".hero-cta", slide);
        if (chip) chip.textContent = item.category_label || "ميكس";
        if (heading) heading.textContent = item.title;
        if (cta) cta.setAttribute("href", `article.html?id=${encodeURIComponent(item.id)}`);
      });

      /* شريط الفيديوهات أسفل الشريحة */
      const minis = $$(".mini-video");
      minis.forEach((mini, i) => {
        const item = list[3 + i];
        if (!item) { mini.style.display = "none"; return; }
        const cat = ["tv", "film", "theater", "music", "mix"].includes(item.category) ? item.category : "mix";
        mini.setAttribute("href", `article.html?id=${encodeURIComponent(item.id)}`);
        const thumb = $(".mini-thumb", mini);
        const title = $(".mini-title", mini);
        const catEl = $(".cat", mini);
        if (thumb) thumb.style.setProperty("--thumb", `url('${item.image}')`);
        if (title) title.textContent = item.title;
        if (catEl) { catEl.className = "cat cat-" + cat; catEl.textContent = item.category_label || cat; }
      });

      /* شبكة الأخبار */
      const newsGrid = $("#newsGrid");
      if (newsGrid) newsGrid.innerHTML = list.slice(0, 18).map((item, i) => newsCard(item, i >= 12, i)).join("");

      /* أخبار ميكس */
      const mixGrid = $("#mixGrid");
      if (mixGrid) mixGrid.innerHTML = list.slice(18, 27).map((item, i) => newsCard(item, false, i + 3)).join("");

      /* شريط «اخترنا لكم» */
      const tvTrack = $("#tvCarousel");
      if (tvTrack) {
        const picks = list.filter(item => ["tv", "film", "theater"].includes(item.category)).slice(0, 5);
        const source = picks.length ? picks : list.slice(18, 23);
        tvTrack.innerHTML = source.map(item => {
          const cat = ["tv", "film", "theater"].includes(item.category) ? item.category : "mix";
          return `<a class="tv-card" ${internalLink(item)}>
            <span class="tv-thumb" style="--thumb:url('${escapeHtml(item.image)}')"></span>
            <span class="video-title">${escapeHtml(item.title)}</span>
            <span class="cat cat-${cat}">${escapeHtml(item.category_label || cat)}</span>
          </a>`;
        }).join("");
      }

      /* شريط الفيديوهات */
      const videoTrack = $("#videoCarousel");
      if (videoTrack) {
        videoTrack.innerHTML = list.slice(18, 23).map(item => {
          const cat = ["tv", "film", "theater", "music", "mix"].includes(item.category) ? item.category : "mix";
          return `<a class="video-card" ${internalLink(item)}>
            <span class="video-thumb" style="--thumb:url('${escapeHtml(item.image)}')">
              <span class="play-badge"><svg viewBox="0 0 24 24"><path d="m8 5 12 7-12 7z"/></svg></span>
            </span>
            <span class="video-title">${escapeHtml(item.title)}</span>
            <span class="cat cat-${cat}">${escapeHtml(item.category_label || cat)}</span>
          </a>`;
        }).join("");
      }

      refreshNewsItems();
      applyFilters();

      const stamp = $("#lastUpdate");
      if (stamp) stamp.textContent = "آخر تحديث: " + formatDate(data.updated_at) + " · " + list.length + " خبراً";
    } catch (err) {
      console.warn("تعذّر تحميل الأخبار اليومية، سيتم عرض المحتوى الافتراضي.", err);
    }
  }
  loadDailyNews().then(loadVideos);


  /* ---------- الفيديوهات (assets/data/videos.json) ---------- */
  function parseVideo(item) {
    /* يقبل video_id (يوتيوب) أو video_url (يوتيوب / فيميو / ديلي موشن). يرجع null إذا لم يُعرف الرابط. */
    const raw = String(item.video_url || "").trim();
    let id = String(item.video_id || "").trim();
    let provider = "youtube";
    if (!id && raw) {
      let u;
      try { u = new URL(raw); } catch (e) { return null; }
      const host = u.hostname.replace(/^www\./, "").replace(/^m\./, "");
      if (host === "youtu.be") id = u.pathname.slice(1).split("/")[0];
      else if (host === "youtube.com" || host === "youtube-nocookie.com") {
        id = u.searchParams.get("v") || ((u.pathname.match(/^\/(?:embed|shorts|live)\/([\w-]{11})/) || [])[1] || "");
      } else if (host === "vimeo.com") { provider = "vimeo"; id = (u.pathname.match(/\/(\d+)/) || [])[1] || ""; }
      else if (host === "dailymotion.com" || host === "dai.ly") {
        provider = "dailymotion";
        id = host === "dai.ly" ? u.pathname.slice(1) : ((u.pathname.match(/\/video\/([A-Za-z0-9]+)/) || [])[1] || "");
      } else return null;
    }
    if (provider === "youtube" && /^[\w-]{11}$/.test(id)) {
      return {
        embed: "https://www.youtube-nocookie.com/embed/" + id + "?autoplay=1&rel=0",
        watch: "https://www.youtube.com/watch?v=" + id,
        thumb: item.thumbnail || "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg"
      };
    }
    if (provider === "vimeo" && /^\d+$/.test(id)) {
      return { embed: "https://player.vimeo.com/video/" + id + "?autoplay=1", watch: "https://vimeo.com/" + id, thumb: item.thumbnail || item.image || "" };
    }
    if (provider === "dailymotion" && /^[A-Za-z0-9]+$/.test(id)) {
      return { embed: "https://www.dailymotion.com/embed/video/" + id + "?autoplay=1", watch: "https://www.dailymotion.com/video/" + id, thumb: item.thumbnail || "https://www.dailymotion.com/thumbnail/video/" + id };
    }
    return null;
  }

  const videoModal = $("#videoModal");
  function closeVideo() {
    if (!videoModal) return;
    videoModal.hidden = true;
    $("#videoFrame", videoModal).innerHTML = "";
    document.body.style.overflow = "";
  }
  function openVideo(v, title, text, newsId) {
    if (!videoModal) { window.open(v.watch, "_blank", "noopener"); return; }
    const frame = $("#videoFrame", videoModal);
    frame.innerHTML = '<iframe src="' + escapeHtml(v.embed) + '" title="' + escapeHtml(title) + '" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>';
    $("#videoModalTitle", videoModal).textContent = title;
    $("#videoModalText", videoModal).textContent = text || "";
    const more = $("#videoModalMore", videoModal);
    more.hidden = !newsId;
    if (newsId) more.setAttribute("href", "article.html?id=" + encodeURIComponent(newsId));
    videoModal.hidden = false;
    document.body.style.overflow = "hidden";
  }
  if (videoModal) {
    $("#videoModalClose", videoModal).addEventListener("click", closeVideo);
    videoModal.addEventListener("click", e => { if (e.target === videoModal) closeVideo(); });
    document.addEventListener("keydown", e => { if (e.key === "Escape" && !videoModal.hidden) closeVideo(); });
  }

  async function loadVideos() {
    try {
      const response = await fetch("assets/data/videos.json", { cache: "no-store" });
      if (!response.ok) return;
      const data = await response.json();
      const track = $("#videoCarousel");
      if (!track) return;
      const entries = (Array.isArray(data) ? data : (data.items || [])).map(item => ({ item, v: parseVideo(item) })).filter(x => x.v).slice(0, 12);
      if (!entries.length) return; /* لا فيديوهات: يبقى المحتوى الحالي */
      track.innerHTML = entries.map((x, i) => {
        const cat = ["tv", "film", "theater", "music", "mix"].includes(x.item.category) ? x.item.category : "mix";
        const label = x.item.category_label && x.item.category_label !== "فاشن" ? x.item.category_label : "ميكس";
        return `<a class="video-card" href="${escapeHtml(x.v.watch)}" target="_blank" rel="noopener" data-video="${i}">
          <span class="video-thumb" style="--thumb:url('${escapeHtml(x.v.thumb)}')">
            <span class="play-badge"><svg viewBox="0 0 24 24"><path d="m8 5 12 7-12 7z"/></svg></span>
          </span>
          <span class="video-title">${escapeHtml(x.item.title)}</span>
          ${x.item.excerpt ? `<span class="video-text">${escapeHtml(x.item.excerpt)}</span>` : ""}
          <span class="cat cat-${cat}">${escapeHtml(label)}</span>
        </a>`;
      }).join("");
      $$(".video-card", track).forEach(card => {
        card.addEventListener("click", e => {
          const x = entries[Number(card.dataset.video)];
          if (!x) return;
          e.preventDefault();
          openVideo(x.v, x.item.title, x.item.excerpt || "", x.item.news_id || "");
        });
      });
    } catch (err) {
      console.warn("تعذّر تحميل الفيديوهات.", err);
    }
  }

  /* ---------- منشورات إنستغرام ---------- */
  function igLinkCard(item) {
    const handle = String(item.username || "").replace(/[^\w.]/g, "");
    const url = handle ? "https://www.instagram.com/" + handle + "/" : "https://www.instagram.com/";
    const name = item.artist || handle || "nojoum7";
    return `<a class="ig-card ig-card--link" href="${escapeHtml(url)}" target="_blank" rel="noopener">
          <span class="ig-card__media ig-card__media--tile"><span class="ig-tile-name">${escapeHtml(name)}</span><span class="ig-card__artist">@${escapeHtml(handle)}</span></span>
          <span class="ig-card__body">
            <strong>تابع ${escapeHtml(name)} على إنستغرام</strong>
            <small>@${escapeHtml(handle)}</small>
          </span>
        </a>`;
  }

  async function loadInstagram() {
    try {
      const response = await fetch("assets/data/instagram.json", { cache: "no-store" });
      if (!response.ok) return;
      const data = await response.json();
      const grid = $("#igGrid");
      const all = data.items || [];
      if (!grid || !all.length) return;
      const withPics = all.filter(it => !it.link_only);
      const good = withPics;
      let html;
      if (good.length) {
        /* تنويع: أول منشور لكل فنان ثم البقية */
        const firsts = [], rest = [], seenUser = new Set();
        good.forEach(it => { if (seenUser.has(it.username)) rest.push(it); else { seenUser.add(it.username); firsts.push(it); } });
        /* 8 cases visibles + rotation quotidienne des artistes (jour Unix % nombre d'artistes) */
        const pickedAll = firsts.concat(rest);
        const nAll = pickedAll.length;
        const off = nAll > 8 ? (Math.floor(Date.now() / 86400000) % nAll) : 0;
        const picked = pickedAll.slice(off).concat(pickedAll.slice(0, off)).slice(0, 8);
        html = picked.map(item => `
        <a class="ig-card" href="article.html?id=${encodeURIComponent(item.id)}">
          <span class="ig-card__media"><img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.title)}" onerror="this.closest('.ig-card').remove()"><span class="ig-card__artist">${escapeHtml(item.artist)}</span></span>
          <span class="ig-card__body">
            <strong>${escapeHtml(item.title)}</strong>
            <small>${escapeHtml(item.artist)} · ${formatDate(item.published)}</small>
          </span>
        </a>`).join("");
      } else {
        /* لا صور متوفرة: بطاقات روابط فقط، فلا يبقى القسم فارغاً */
        const seen = new Set();
        const people = all.filter(it => it.username && !seen.has(it.username) && seen.add(it.username));
        html = people.slice(0, 8).map(igLinkCard).join("");
      }
      if (html) grid.innerHTML = html;
    } catch (err) {
      console.warn("تعذّر تحميل منشورات إنستغرام.", err);
    }
  }
  loadInstagram();

  /* ---------- newsletter ---------- */
  $("#newsletterForm").addEventListener("submit", e => {
    e.preventDefault();
    const input = e.currentTarget.querySelector("input");
    if (!input.value.trim()) return;
    toast("تم تسجيل بريدك بنجاح! شكراً لانضمامك إلينا.");
    input.value = "";
  });
})();
