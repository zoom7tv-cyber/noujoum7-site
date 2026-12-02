/* noujoum7 — pages rubriques (navigation multi-pages) */
(function () {
  "use strict";

  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));

  const escapeHtml = value => String(value || "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);

  function formatDate(iso) {
    try {
      return new Intl.DateTimeFormat("ar-MA", { day: "numeric", month: "short" }).format(new Date(iso));
    } catch (e) { return ""; }
  }

  const CATOK = ["tv", "film", "theater", "music", "mix"];

  function newsCard(item) {
    const cat = CATOK.includes(item.category) ? item.category : "mix";
    const link = `article.html?id=${encodeURIComponent(item.id)}`;
    return `<article class="news-item" data-category="${cat}">
      <div class="news-text">
        <a href="${link}"><h3>${escapeHtml(item.title)}</h3></a>
        <span class="cat cat-${cat}">${escapeHtml(item.category_label || cat)}</span>
        <span class="news-time">${formatDate(item.published)}</span>
        <p class="news-excerpt">${escapeHtml(item.excerpt || "")}</p>
      </div>
      <a class="news-thumb" href="${link}"><img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.title)}" onerror="this.closest('.news-item').remove()"></a>
    </article>`;
  }

  const kind = document.body.dataset.kind || "news";
  const rubric = document.body.dataset.rubric || "";
  const grid = $("#rubricGrid");
  const emptyMsg = $("#rubricEmpty");

  /* ---------- القائمة الجانبية ---------- */
  const menu = $("#mobileMenu"), overlay = $("#menuOverlay"), btn = $("#menuBtn");
  if (menu && overlay && btn) {
    const setMenu = x => {
      menu.classList.toggle("open", x);
      overlay.hidden = !x;
      btn.setAttribute("aria-expanded", String(x));
      menu.setAttribute("aria-hidden", String(!x));
    };
    btn.addEventListener("click", () => setMenu(true));
    $("#menuClose").addEventListener("click", () => setMenu(false));
    overlay.addEventListener("click", () => setMenu(false));
    $$("#mobileMenu a").forEach(a => a.addEventListener("click", () => setMenu(false)));
  }

  /* ---------- recherche locale ---------- */
  const searchInput = $("#searchInput");
  if (searchInput && grid) {
    searchInput.addEventListener("input", () => {
      const t = searchInput.value.trim();
      $$("#rubricGrid > *").forEach(el => { el.hidden = !!t && !el.textContent.includes(t); });
    });
  }
  const sf = $("#searchForm");
  if (sf) sf.addEventListener("submit", e => e.preventDefault());

  /* ---------- فيديوهات ---------- */
  function parseVideo(item) {
    const raw = String(item.video_url || "").trim();
    let id = String(item.video_id || "").trim();
    if (!id && raw) {
      let u;
      try { u = new URL(raw); } catch (e) { return null; }
      const host = u.hostname.replace(/^www\./, "").replace(/^m\./, "");
      if (host === "youtu.be") id = u.pathname.slice(1).split("/")[0];
      else if (host === "youtube.com" || host === "youtube-nocookie.com") {
        id = u.searchParams.get("v") || ((u.pathname.match(/^\/(?:embed|shorts|live)\/([\w-]{11})/) || [])[1] || "");
      } else return null;
    }
    if (/^[\w-]{11}$/.test(id)) {
      return {
        embed: "https://www.youtube-nocookie.com/embed/" + id + "?autoplay=1&rel=0",
        watch: "https://www.youtube.com/watch?v=" + id,
        thumb: item.thumbnail || "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg"
      };
    }
    return null;
  }

  async function loadVideosPage() {
    try {
      const r = await fetch("assets/data/videos.json", { cache: "no-store" });
      if (!r.ok) return;
      const data = await r.json();
      const entries = (Array.isArray(data) ? data : (data.items || []))
        .map(item => ({ item, v: parseVideo(item) })).filter(x => x.v);
      if (!entries.length) { if (emptyMsg) emptyMsg.hidden = false; return; }
      grid.innerHTML = entries.map(({ item, v }, i) => `
        <a class="video-card" href="${escapeHtml(v.watch)}" data-video="${i}">
          <span class="video-thumb" style="--thumb:url('${escapeHtml(v.thumb)}')">
            <span class="play-badge"><svg viewBox="0 0 24 24"><path d="m8 5 12 7-12 7z"/></svg></span>
          </span>
          <span class="video-title">${escapeHtml(item.title || "")}</span>
          <span class="cat cat-music">${escapeHtml(item.category_label || "فيديو")}</span>
        </a>`).join("");
      const modal = $("#videoModal"), frame = $("#videoFrame");
      if (modal && frame) {
        const close = () => { frame.innerHTML = ""; modal.hidden = true; };
        $("#videoModalClose").addEventListener("click", close);
        modal.addEventListener("click", e => { if (e.target === modal) close(); });
        $$("#rubricGrid .video-card").forEach(card => {
          card.addEventListener("click", e => {
            e.preventDefault();
            const x = entries[Number(card.dataset.video)];
            if (!x) return;
            $("#videoModalTitle").textContent = x.item.title || "";
            $("#videoModalText").textContent = x.item.excerpt || "";
            const more = $("#videoModalMore");
            if (more) more.hidden = true;
            frame.innerHTML = `<iframe src="${escapeHtml(x.v.embed)}" title="${escapeHtml(x.item.title || "video")}" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>`;
            modal.hidden = false;
          });
        });
      }
    } catch (err) { console.warn("تعذّر تحميل الفيديوهات.", err); }
  }

  /* ---------- rubrique d'articles ---------- */
  async function loadRubric() {
    try {
      const r = await fetch("assets/data/news.json", { cache: "no-store" });
      if (!r.ok) return;
      const data = await r.json();
      const list = (data.items || []).map(it =>
        it.category === "fashion" ? Object.assign({}, it, { category: "mix", category_label: "ميكس" }) : it);
      const items = kind === "region"
        ? list.filter(it => it.region === rubric)
        : list.filter(it => it.category === rubric);
      if (!items.length) { if (emptyMsg) emptyMsg.hidden = false; return; }
      grid.innerHTML = items.map(newsCard).join("");
      const cnt = $("#rubricCount");
      if (cnt) cnt.textContent = items.length + " خبراً";
    } catch (err) { console.warn("تعذّر تحميل الأخبار.", err); }
  }

  if (kind === "videos") loadVideosPage(); else loadRubric();
})();
