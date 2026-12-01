/* nojoum7 — صفحة الخبر الداخلية (بدون مصادر خارجية) */
(function () {
  "use strict";

  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));

  const escapeHtml = value => String(value || "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);

  function formatDate(iso) {
    try {
      return new Intl.DateTimeFormat("ar-MA", {
        day: "numeric", month: "long", year: "numeric"
      }).format(new Date(iso));
    } catch (e) { return ""; }
  }

const RUBRIC_PAGE = { tv: "tv.html", film: "cinema.html", theater: "theatre.html", music: "musique.html", mix: "mix.html" };

  function renderRubricNav(items, current, catPage) {
    const label = current.category_label || "الأخبار";
    const idx = items.findIndex(it => it.id === current.id);
    const prev = idx > 0 ? items[idx - 1] : null;
    const next = idx >= 0 && idx < items.length - 1 ? items[idx + 1] : null;
    const host = document.querySelector(".story-actions");
    if (!host) return;
    let html = '<nav class="pn-nav" aria-label="تنقل بين الأخبار">';
    if (next) html += `<a class="pn-link" href="article.html?id=${encodeURIComponent(next.id)}"><small>‹ الخبر التالي</small><span>${escapeHtml(next.title)}</span></a>`;
    if (prev) html += `<a class="pn-link" href="article.html?id=${encodeURIComponent(prev.id)}"><small>الخبر السابق ›</small><span>${escapeHtml(prev.title)}</span></a>`;
    html += `<a class="pn-all" href="${catPage}">كل أخبار ${escapeHtml(label)} ‹</a></nav>`;
    host.insertAdjacentHTML("afterend", html);
  }

  function internalLink(item) {
    return `href="article.html?id=${encodeURIComponent(item.id)}"`;
  }

  const OPENERS = [
    "وجاءت هذه المستجدات لتضيف حلقة جديدة إلى ما يشهده المشهد الفني {region} من حراك متواصل.",
    "وتتصدر هذه التطورات اهتمام المتابعين للشأن الثقافي {region}، مع تزايد التفاعل مع الأعمال والمبادرات الفنية.",
    "ويُنظر إلى هذا الخبر كجزء من سلسلة الأحداث التي تشهدها الساحة الفنية {region} خلال الآونة الأخيرة.",
    "وبينما يتواصل الزخم حول الفنون والثقافة {region}، يبرز هذا المستجد كواحد من الأحداث اللافتة في هذا السياق.",
    "وحملت التطورات الأخيرة دلالة واضحة على حجم الاهتمام المتزايد بالإبداع والفنون {region}.",
    "وفي ظل هذه الحركة النشطة، تكتسب مثل هذه المستجدات أهمية خاصة لدى المهتمين بالثقافة والفن {region}."
  ];
  const MIDDLES = [
    "وأثار الحدث تفاعلاً ملحوظاً لدى الجمهور، مع توقعات بمزيد من ردود الفعل والأخبار ذات الصلة في الأيام القادمة.",
    "ويأتي ذلك في وقت تشهد فيه الأعمال الفنية إقبالاً واسعاً، سواء على مستوى العروض أو المشاريع الجديدة التي يُعلن عنها تباعاً.",
    "وتزامن ذلك مع حراك مماثل في الأقسام الثقافية، حيث تتعدد الفعاليات والمهرجانات التي تحتفي بالمبدعين والأعمال الجديدة.",
    "ويلفت الانتباه إلى أن هذا النوع من المستجدات يعكس حالة النشاط التي تعرفها الساحة الفنية، مع استمرار النقاشات حول التطورات.",
    "وتشير المعطيات المتاحة إلى أن الاهتمام يتزايد بدور النجوم والأعمال الفنية، في ظل تنافس متواصل على جذب انتباه الجمهور.",
    "وقد رحّب المتابعون بهذه الخطوة، واعتبروها خطوة إضافية في مسار دعم الإبداع والصناعة الفنية."
  ];
  const CLOSERS = [
    "وسيواصل الموقع تغطية المستجدات المرتبطة بهذا الخبر في أقسام الأخبار والفنون.",
    "ويمكن للقارئ متابعة مزيد من التغطيات ذات الصلة عبر صفحات الموقع المخصصة للفن والمشاهير.",
    "وتبقى التطورات القادمة محل متابعة واهتمام، مع ترقب ما ستسفر عنه الأيام المقبولة.",
    "وفي انتظار المزيد من التفاصيل، يُبقي الموقع باب التحديث مفتوحاً أمام قرائه.",
    "وستكون صفحات الموقع حاضرة لرصد أي مستجدات جديدة في هذا الملف."
  ];

  function makeBody(item) {
    if (typeof item.body === "string" && item.body.trim()) {
      const paras = item.body.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
      if (paras.length) return paras;
    }
    const seed = parseInt((item.id || "0").slice(0, 8), 16) || 0;
    const i = seed % OPENERS.length;
    const region = item.region === "arab" ? "في الوطن العربي" : "بالمغرب";
    const first = item.artist
      ? "شارك " + item.artist + " منشوراً جديداً على حسابه الرسمي في إنستغرام، لافتاً انتباه متابعيه إلى آخر مستجداته."
      : OPENERS[i].replace("{region}", region);
    return [
      first,
      MIDDLES[(i + 2) % MIDDLES.length],
      CLOSERS[(i + 1) % CLOSERS.length]
    ];
  }

  function renderRelated(items, current) {
    const grid = $("#relatedGrid");
    if (!grid) return;
    const same = items.filter(it => it.id !== current.id && it.category === current.category);
    const others = items.filter(it => it.id !== current.id && it.category !== current.category);
    const okImg = it => it.image && !/(^|\/)assets\/img\//.test(it.image);
    const picks = same.concat(others).filter(okImg).slice(0, 3);
    grid.innerHTML = picks.map(item => `
      <a class="related-card" ${internalLink(item)}>
        <span class="related-thumb"><img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.title)}" onerror="this.closest('.related-card').remove()"></span>
        <span class="related-info">
          <span class="cat cat-${escapeHtml(item.category)}">${escapeHtml(item.category_label)}</span>
          <strong>${escapeHtml(item.title)}</strong>
          <small>${formatDate(item.published)}</small>
        </span>
      </a>`).join("");
  }

  async function loadArticle() {
    let data = { items: [] };
    let igItems = [];
    try {
      const [newsRes, igRes] = await Promise.all([
        fetch("assets/data/news.json", { cache: "no-store" }),
        fetch("assets/data/instagram.json", { cache: "no-store" })
      ]);
      if (newsRes.ok) data = await newsRes.json();
      if (igRes.ok) igItems = (await igRes.json()).items || [];
    } catch (err) {
      $("#storyTitle").textContent = "تعذّر تحميل الخبر. يرجى العودة للرئيسية.";
      return;
    }

    const id = new URLSearchParams(location.search).get("id");
    const item = (data.items || []).find(it => it.id === id) || igItems.find(it => it.id === id) || (data.items || [])[0];
    if (!item) {
      $("#storyTitle").textContent = "لا يوجد خبر لعرضه.";
      return;
    }

    if (item.category === "fashion") { item.category = "mix"; item.category_label = "ميكس"; }
    document.title = item.title + " | nojoum7";
    $("#storyTitle").textContent = item.title;
    $("#storyCat").textContent = item.category_label || "ميكس";
    $("#storyCat").className = "story-cat cat cat-" + item.category;
    const catPage = item.region === "arab" ? "stars.html" : (RUBRIC_PAGE[item.category] || "index.html#news");
    $("#crumbCategory").innerHTML = `<a href="${catPage}">${escapeHtml(item.category_label || "الأخبار")}</a>`;
    $("#storyDate").textContent = formatDate(item.published);
    const img = $("#storyImage");
    if (/(^|\/)assets\/img\//.test(item.image || "") || !item.image) {
      const fig = img.closest("figure");
      if (fig) fig.hidden = true; else img.remove();
    } else {
      img.onerror = () => { const fig = img.closest("figure"); if (fig) fig.hidden = true; };
      img.src = item.image;
      img.alt = item.title;
      const fig = img.closest("figure");
      if (fig) {
        let cap = fig.querySelector(".img-credit");
        if (!cap) { cap = document.createElement("figcaption"); cap.className = "img-credit"; fig.appendChild(cap); }
        cap.textContent = item.image_credit ? "صورة: " + item.image_credit : "";
        cap.hidden = !item.image_credit;
      }
    }

    $("#storyContent").innerHTML = makeBody(item).map(p => `<p>${escapeHtml(p)}</p>`).join("");

    renderRelated(data.items || [], item);
    renderRubricNav(data.items || [], item, catPage);
  }

  /* القائمة الجانبية */
  const menuBtn = $("#menuBtn");
  const menu = $("#mobileMenu");
  const overlay = $("#menuOverlay");
  function setMenu(open) {
    menu.classList.toggle("open", open);
    menu.setAttribute("aria-hidden", String(!open));
    menuBtn.setAttribute("aria-expanded", String(open));
    overlay.hidden = !open;
  }
  menuBtn.addEventListener("click", () => setMenu(!menu.classList.contains("open")));
  $("#menuClose").addEventListener("click", () => setMenu(false));
  overlay.addEventListener("click", () => setMenu(false));
  $$("#mobileMenu a").forEach(a => a.addEventListener("click", () => setMenu(false)));

  loadArticle();
})();
