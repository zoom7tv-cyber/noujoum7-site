#!/usr/bin/env python3
"""
تحديث أخبار nojoum7 يومياً — المحتوى عربي فقط.
يجلب أخبار الفن والسينما والمسرح والمسلسلات (60% مغربية و40% مشاهير)
من خلاصات RSS، ويبحث عن صورة عالية الدقة مرتبطة بعنوان كل خبر
ويحفظها محلياً، ثم يكتب assets/data/news.json ليقرأها الموقع مباشرة.

 الاستخدام:
   python3 update_news.py                     # آخر 7 أيام، 30 خبراً
   python3 update_news.py --days 3 --limit 20
   python3 update_news.py --no-images          # بدون جلب صور (صور افتراضية)
   python3 update_news.py --dry-run            # عرض النتيجة بدون كتابة
"""

import argparse
import hashlib
import html
import io
import json
import os
import shutil
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime

try:
    from PIL import Image
except ImportError:
    Image = None

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, "assets", "data", "news.json")
IMG_DIR = os.path.join(ROOT, "assets", "data", "images")
CREDITS_PATH = os.path.join(ROOT, "assets", "data", "image_credits.json")
BOT_UA = "Nojoum7TV-newsbot/1.0 (contact: nojoum7tv@gmail.com)"
# Regle: aucune image sans credit. CREDITS = {chemin_image_locale: "nom du credit"}
try:
    with open(CREDITS_PATH, encoding="utf-8") as _fh:
        CREDITS = json.load(_fh) or {}
except Exception:
    CREDITS = {}

def save_credits():
    os.makedirs(os.path.dirname(CREDITS_PATH), exist_ok=True)
    with open(CREDITS_PATH, "w", encoding="utf-8") as fh:
        json.dump(CREDITS, fh, ensure_ascii=False, indent=1, sort_keys=True)

def host_of(url):
    try:
        h = (urllib.parse.urlparse(url).hostname or "").lower()
        return h[4:] if h.startswith("www.") else h
    except Exception:
        return ""

UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/122.0 Safari/537.36"

ARABIC_QUERIES = [
    "السينما المغربية",
    "فيلم مغربي جديد",
    "مسلسل مغربي",
    "المسرح المغربي",
    "فنان مغربي",
    "مهرجان مراكش السينمائي",
    "أفلام مغربية",
    "نجوم الفن بالمغرب",
    "إطلالات الفنانين المغاربة",
    "الموسيقى المغربية",
]
ARAB_QUERIES = [
    "أخبار المشاهير العرب",
    "نجوم الفن العربي",
    "أخبار النجوم اللبنانيين",
    "أخبار النجوم المصريين",
    "فنانون عرب",
    "أفلام عربية جديدة",
    "مسلسلات عربية جديدة",
    "إطلالات النجوم العرب",
]
DIRECT_FEEDS = [("هسبريس", "https://www.hespress.com/rss")]

MOROCCO_WORDS = [
    "المغرب", "مغربي", "مغربية", "مغاربة", "مراكش", "الدار البيضاء",
    "الرباط", "طنجة", "فاس", "أكادير", "وجدة", "مكناس", "الناظور", "أسفي",
    "maroc", "marocain", "marrakech", "casablanca", "rabat", "tanger", "agadir",
]
MA_DOMAIN = re.compile(r"(^|\.)ma$", re.I)

CATEGORY_KEYWORDS = {
    "tv": ["مسلسل", "مسلسلات", "سلسلة", "تلفزيون", "تليفزيون", "دراما"],
    "film": ["فيلم", "أفلام", "سينما", "مهرجان مراكش", "مراكش السينمائي", "نجمة ذهبية"],
    "theater": ["مسرح", "مسرحية", "مسرحي", "فرقة مسرحية"],
    "music": ["موسيقى", "موسيقي", "غناء", "أغنية", "مغني", "مغنية", "حفل غنائي"],
}

SHOWBIZ_WORDS = [
    "فن", "فنان", "فنانة", "نجوم", "نجم", "نجمة", "ممثل", "ممثلة", "مخرج", "مخرجة",
    "سينما", "فيلم", "مهرجان", "مسرح", "موسيقى", "أغنية", "أزياء", "إطلالة", "مسلسل",
]
EXCLUDE = [
    "كهرباء", "الماء", "المدرسة", "امتحانات", "الامتحانات", "انتخابات", "رئيس الحكومة",
    "وزير", "كرة القدم", "الطقس", "الصحة", "التربية", "سوق الصرف", "الاقتصاد",
    "مترجمة", "قصة عشق", "أومور", "الحلقة", "الأهلي", "الزمالك", "الرجاء", "الوداد", "برشلونة", "ريال مدريد", "الدوري", "منتخب", "لاعب", "لاعبة", "كرة اليد", "كرة السلة", "مونديال", "حارس المرمى", "المدرب", "المباراة", "أفضل لاعب", "غزة", "أفغان", "الكاف", "الكرة الذهبية", "حبس", "دعوى", "قضية", "محكمة", "اعتقال", "حرب", "الجوع", 
]
CATEGORY_LABELS = {
    "tv": "تليفزيون", "film": "أفلام", "theater": "مسرح",
    "music": "موسيقى", "mix": "ميكس",
}
PLACEHOLDER_IMAGE = "assets/img/placeholder.svg"
PLACEHOLDER_IMAGES = {
    "tv": "assets/img/placeholder.svg",
    "film": "assets/img/placeholder.svg",
    "theater": "assets/img/placeholder.svg",
    "music": "assets/img/placeholder.svg",
    "mix": "assets/img/placeholder.svg",
}


def fetch(url, timeout=20):
    req = urllib.request.Request(url, headers={
        "User-Agent": UA,
        "Accept": "application/rss+xml, application/xml, text/xml, text/html, */*",
    })
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def feed_urls():
    urls = []
    for query, region in [(q, "morocco") for q in ARABIC_QUERIES] + [(q, "arab") for q in ARAB_QUERIES]:
        gq = urllib.parse.urlencode({
            "q": query + " when:7d", "hl": "ar", "gl": "MA", "ceid": "MA:ar",
        })
        urls.append(("Google/" + query, "https://news.google.com/rss/search?" + gq, "google", region))
        if region == "morocco":
            bq = urllib.parse.urlencode({
                "q": query + " when:7d", "format": "rss", "setlang": "ar", "cc": "MA",
            })
            urls.append(("Bing/" + query, "https://www.bing.com/news/search?" + bq, "bing", region))
    urls.extend((name, url, "direct", "morocco") for name, url in DIRECT_FEEDS)
    return urls


SOURCE_PAT = re.compile(
    r"[^.!؟?\n]*(?:وكالة|وكالات|بحسب|وفقا|وفقًا|نقلا عن|نقلًا عن|مما رصدته|حسبما|"
    r"رويترز|فرانس برس|الفرنسية|AFP|Reuters)[^.!؟?\n]*[.!؟?]?\s*")


def strip_sources(text):
    """حذف الجمل التي تشير إلى مصدر صحفي."""
    return re.sub(r"\s+", " ", SOURCE_PAT.sub("", text)).strip(" -–—|،")


def build_excerpt(description, source, region):
    """مقتطف نظيف من الوصف، بدون اسم المصدر أو روابط."""
    desc = description or ""
    if source:
        desc = desc.replace(source, " ")
    desc = re.sub(r"https?://\S+", " ", desc)
    desc = re.sub(r"[\w.-]+\.(?:ma|com|net|org|tv|info|press)\b", " ", desc, flags=re.I)
    desc = re.sub(r"\s+", " ", desc).strip(" -–—|،")
    if len(desc) < 40 or not is_arabic(desc):
        desc = ""
    if desc:
        return (desc[:157].rsplit(" ", 1)[0] + "…") if len(desc) > 160 else desc
    return "أخبار الفن والثقافة بالمغرب." if region == "morocco" else "أخبار نجوم الفن العربي."


def strip_html(value):
    value = re.sub(r"<script.*?</script>", " ", value, flags=re.I | re.S)
    value = re.sub(r"<style.*?</style>", " ", value, flags=re.I | re.S)
    value = re.sub(r"<[^>]+>", " ", value)
    return re.sub(r"\s+", " ", html.unescape(value)).strip()


def strip_source_suffix(title, source):
    """إزالة اسم المصدر الملاصق بالعنوان (عربياً أو أجنبياً)."""
    title = title.strip()
    if source and title.endswith(" - " + source):
        return title[: -(len(source) + 3)].strip()
    return re.sub(r"\s+-\s+[\u0600-\u06FFA-Za-z0-9\. ]{1,45}$", "", title).strip()


def is_arabic(text):
    ar = len(re.findall(r"[\u0600-\u06FF]", text))
    lat = len(re.findall(r"[A-Za-z]", text))
    return ar >= 4 and ar >= lat * 2


def is_morocco(text, source_url):
    lowered = text.lower()
    if any(word.lower() in lowered for word in MOROCCO_WORDS):
        return True
    if source_url:
        try:
            host = urllib.parse.urlparse(source_url).hostname or ""
            if MA_DOMAIN.search(host):
                return True
        except Exception:
            pass
    return False


def detect_category(text):
    lowered = text.lower()
    for cat, words in CATEGORY_KEYWORDS.items():
        if any(word.lower() in lowered for word in words):
            return cat
    return "mix"


def parse_date(value):
    if not value:
        return None
    try:
        dt = parsedate_to_datetime(value)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)
    except Exception:
        return None


def norm_title(title):
    return re.sub(r"[^0-9\u0600-\u06ff]+", "", title.lower())


def clean_title(title):
    title = strip_html(title)
    title = re.sub(r"\s+-\s+[^\u0600-\u06FF]+$", "", title)
    title = re.sub(r"\s*[…\.\|]+$", "", title).strip()
    return title


def rewrite_title(title, category, enabled=True):
    """تنظيف خفيف للعنوان، بدون بادئات أو تكرار، مع بقاء الصياغة العربية الطبيعية."""
    text = clean_title(title)
    if not enabled:
        return text
    text = text.replace("«", '"').replace("»", '"')
    text = re.sub(r"\bالـ(\d+)\b", r"\1", text)
    text = re.sub(r"\s*\.\.\s*", "، ", text)
    text = re.sub(r"\s+[-–—:]\s+[^؟!.\u0600-\u06FF]*$", "", text).strip()
    text = re.sub(r"\s+", " ", text).strip(" -–—|،")
    return text


def child_endswith(node, suffix):
    for child in node:
        if child.tag.split("}")[-1].lower() == suffix:
            return child
    return None


def decode_bing_link(link):
    try:
        parsed = urllib.parse.urlparse(link)
        target = urllib.parse.parse_qs(parsed.query).get("url", [None])[0]
        return target or link
    except Exception:
        return link


def save_image(blob, path):
    """يحفظ الصورة بجودة عالية (1200px) ويضغطها JPEG لتقليل الحجم."""
    if Image is not None:
        try:
            im = Image.open(io.BytesIO(blob)).convert("RGB")
            if im.width < 700:
                return False
            if im.width > 1200:
                ratio = 1200 / im.width
                im = im.resize((1200, int(im.height * ratio)), Image.LANCZOS)
            os.makedirs(os.path.dirname(path), exist_ok=True)
            im.save(path, "JPEG", quality=88, optimize=True)
            return True
        except Exception:
            return False
    if len(blob) < 2000:
        return False
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as fh:
        fh.write(blob)
    return True


def safe_url(url):
    """ترميز أي أحرف عربية داخل رابط الصورة قبل طلبه."""
    parts = urllib.parse.urlsplit(url)
    return urllib.parse.urlunsplit((
        parts.scheme, parts.netloc,
        urllib.parse.quote(parts.path),
        urllib.parse.quote(parts.query, safe="=&%&+:?/"),
        parts.fragment
    ))


def search_image_url(title):
    """صورة مرتبطة بالعنوان بدقة عالية، محفوظة محلياً."""
    query = re.sub(r"[^\u0600-\u06FF0-9\s]", " ", title)
    query = re.sub(r"\s+", " ", query).strip()
    if len(query.split()) > 9:
        query = " ".join(query.split()[:9])
    key = hashlib.md5(query.encode("utf-8")).hexdigest()[:14] + "-hq"
    existing = os.path.join(IMG_DIR, key + ".jpg")
    rel = "assets/data/images/" + key + ".jpg"
    if os.path.exists(existing) and CREDITS.get(rel):
        return rel

    url = "https://www.bing.com/images/search?" + urllib.parse.urlencode({
        "q": query, "setlang": "ar", "cc": "MA",
    })
    try:
        raw = fetch(url, timeout=18).decode("utf-8", "ignore")
    except Exception:
        return None

    candidates = []
    for encoded in re.findall(r'\bm="([^"]+)"', raw):
        try:
            data = json.loads(html.unescape(encoded))
            candidates.append(data)
        except Exception:
            continue

    attempts = []
    for data in candidates[:4]:
        origin = host_of(data.get("purl") or "") or host_of(data.get("murl") or "")
        if not origin:
            continue
        if data.get("murl"):
            attempts.append((data["murl"], origin))
        if data.get("turl"):
            attempts.append((data["turl"] + "&w=1200&h=800", origin))

    for image_url, origin in attempts[:6]:
        try:
            blob = fetch(safe_url(image_url), timeout=20)
            if save_image(blob, existing):
                CREDITS[rel] = origin
                return rel
        except Exception as exc:
            print("  ! صورة: %s" % str(exc)[:60], file=sys.stderr)
            continue
    return None


COMMONS_TERMS = {
    "tv": ["television studio interior", "broadcast studio"],
    "film": ["cinema auditorium interior", "movie theater interior"],
    "theater": ["theatre auditorium interior", "opera house interior"],
    "music": ["concert hall interior", "stage lighting concert hall"],
    "mix": ["festival stage lights", "red carpet venue", "theatre facade"],
}
# Regle: salles, scenes, foules, monuments seulement; jamais de portraits identifiables.
PERSON_WORDS = re.compile(r"portrait|actor|actress|singer|musician|guitar|drummer|performer|\bman\b|\bwoman\b|\bgirl\b|\bboy\b|\bborn\b|\bwith\b|\band\b.*\bat\b|selfie|president|minister|player|band\b", re.I)
if CREDITS.get("_commons_rule") != "venues-v1":
    for _k in [k for k in CREDITS if k.startswith("assets/data/images/cm-")]:
        del CREDITS[_k]
    CREDITS["_commons_rule"] = "venues-v1"
OK_LICENSES = ("cc0", "public domain", "pd", "cc by", "cc-by")

def commons_fallback(title, category, _tried=()):
    """Image libre (Wikimedia Commons) avec credit exact; None si rien de sur."""
    terms = COMMONS_TERMS.get(category) or ["theatre auditorium interior"]
    left = [t for t in terms if t not in _tried]
    if not left:
        return None
    term = left[int(hashlib.md5(title.encode("utf-8")).hexdigest(), 16) % len(left)]
    url = "https://commons.wikimedia.org/w/api.php?" + urllib.parse.urlencode({
        "action": "query", "format": "json", "generator": "search", "gsrsearch": term + " filetype:bitmap",
        "gsrnamespace": 6, "gsrlimit": 30, "prop": "imageinfo", "iiprop": "url|extmetadata|size",
        "iiurlwidth": 1200,
    })
    try:
        req = urllib.request.Request(url, headers={"User-Agent": BOT_UA})
        data = json.loads(urllib.request.urlopen(req, timeout=25).read().decode("utf-8"))
    except Exception as exc:
        print(" ! commons: %s" % str(exc)[:60], file=sys.stderr)
        return None
    cands = []
    for page in (data.get("query", {}).get("pages", {}) or {}).values():
        info = (page.get("imageinfo") or [{}])[0]
        meta = info.get("extmetadata") or {}
        desc = " ".join([page.get("title", ""), meta.get("ImageDescription", {}).get("value") or "",
                         meta.get("Categories", {}).get("value") or ""])
        if PERSON_WORDS.search(re.sub(r"<[^>]+>", " ", desc)):
            continue
        lic = (meta.get("LicenseShortName", {}).get("value") or "").strip()
        if not lic or not lic.lower().startswith(OK_LICENSES) or re.search(r"(^|[\s-])(nc|nd)([\s-]|$)", lic.lower()):
            continue
        if (info.get("width") or 0) < 1200 or not info.get("thumburl"):
            continue
        artist = re.sub(r"<[^>]+>", "", meta.get("Artist", {}).get("value") or "").strip()
        artist = html.unescape(re.sub(r"\s+", " ", artist))[:60] or "auteur inconnu"
        cands.append((info["thumburl"], "Wikimedia Commons / %s (%s)" % (artist, lic)))
    if not cands:
        return commons_fallback(title, category, _tried + (term,))
    n = int(hashlib.md5(title.encode("utf-8")).hexdigest(), 16)
    for k in range(len(cands)):
        thumb, credit = cands[(n + k) % len(cands)]
        key = "cm-" + hashlib.md5(thumb.encode("utf-8")).hexdigest()[:12]
        rel = "assets/data/images/" + key + ".jpg"
        dest = os.path.join(IMG_DIR, key + ".jpg")
        try:
            if os.path.exists(dest) or save_image(urllib.request.urlopen(urllib.request.Request(thumb, headers={"User-Agent": BOT_UA}), timeout=25).read(), dest):
                CREDITS[rel] = credit
                return rel
        except Exception:
            continue
    return None

def ensure_credit(item, with_images=True):
    """Chaque article doit avoir une image creditee, sinon image neutre sans credit."""
    img = item.get("image") or ""
    if img.startswith("http"):
        item["image_credit"] = host_of(img)
        return
    if img.startswith("assets/data/images/") and CREDITS.get(img) and os.path.exists(os.path.join(ROOT, img)):
        item["image_credit"] = CREDITS[img]
        return
    new = None
    if with_images:
        new = search_image_url(item["title"]) or commons_fallback(item["title"], item.get("category", "mix"))
    if new and CREDITS.get(new):
        item["image"], item["image_credit"] = new, CREDITS[new]
    else:
        item["image"], item["image_credit"] = PLACEHOLDER_IMAGE, ""

def collect(days, with_images=True, limit=60, rewrite=True, no_links=False):
    seen = set()
    items = []
    cutoff = datetime.now(timezone.utc).timestamp() - days * 86400
    now = datetime.now(timezone.utc).timestamp()

    for feed_name, url, kind, region in feed_urls():
        try:
            root = ET.fromstring(fetch(url))
        except Exception as exc:
            print("  ! فشل: %s (%s)" % (feed_name, str(exc)[:70]), file=sys.stderr)
            continue

        for node in root.findall(".//item"):
            title = clean_title(node.findtext("title") or "")
            link = (node.findtext("link") or "").strip()

            source_node = child_endswith(node, "source")
            source = strip_html(source_node.text or "") if source_node is not None else ""
            source_url = source_node.attrib.get("url", "") if source_node is not None else ""

            if kind == "bing":
                link = decode_bing_link(link)

            title = strip_source_suffix(title, source)
            if not title or not link or not is_arabic(title):
                continue

            description = strip_sources(strip_html(node.findtext("description") or ""))
            if description.startswith(title[:35]):
                description = description[len(title):].strip(" -–—|")
            combined = title + " " + description

            if region == "morocco" and not is_morocco(combined, source_url):
                continue
            if not any(word in combined for word in SHOWBIZ_WORDS):
                continue
            if any(word in combined for word in EXCLUDE):
                continue

            dt = parse_date(node.findtext("pubDate"))
            ts = dt.timestamp() if dt else now
            if ts < cutoff or ts > now + 86400:
                continue

            key = norm_title(title)
            short_key = key[:40]
            if len(key) < 12 or short_key in seen:
                continue
            seen.add(short_key)

            category = detect_category(combined)
            final_title = rewrite_title(title, category, rewrite)
            if re.search(r"[A-Za-z]{2,}", final_title):
                continue
            image = None
            if kind == "direct":
                media = child_endswith(node, "content")
                if media is not None and media.attrib.get("url", "").lower().endswith((".jpg", ".jpeg", ".png", ".webp")):
                    image = media.attrib["url"]

            items.append({
                "id": hashlib.md5(final_title.encode("utf-8")).hexdigest()[:10],
                "title": final_title,
                "url": "#" if no_links else link,
                "source": "",
                "category": category,
                "category_label": "مشاهير" if region == "arab" else CATEGORY_LABELS[category],
                "region": region,
                "published": dt.isoformat() if dt else datetime.now(timezone.utc).isoformat(),
                "excerpt": build_excerpt(description, source, region),
                "image": image,
            })
        time.sleep(0.15)

    items.sort(key=lambda x: x["published"], reverse=True)

    # نسبة 40% للمشاهير العرب و60% لأخبار المغرب
    arab = [i for i in items if i["region"] == "arab"]
    local = [i for i in items if i["region"] != "arab"]
    max_arab = int(limit * 0.4)
    chosen = arab[:max_arab] + local[: limit - max_arab]
    if len(chosen) < limit:
        used = {i["id"] for i in chosen}
        chosen += [i for i in items if i["id"] not in used][: limit - len(chosen)]
    items = sorted(chosen, key=lambda x: x["published"], reverse=True)[:limit]

    if with_images:
        for index, item in enumerate(items):
            if not item["image"]:
                item["image"] = search_image_url(item["title"])
            if not item["image"]:
                item["image"] = PLACEHOLDER_IMAGE
            if index % 10 == 0:
                print("  ... صور: %d/%d" % (index + 1, len(items)), file=sys.stderr)
            time.sleep(0.12)

    return items


def main():
    parser = argparse.ArgumentParser(description="تحديث أخبار nojoum7 من RSS (عربية/مغربية فقط)")
    parser.add_argument("--days", type=int, default=7, help="عمر الخبر بالأيام (افتراضي 7)")
    parser.add_argument("--limit", type=int, default=30, help="عدد الأخبار (افتراضي 30)")
    parser.add_argument("--no-images", action="store_true", help="استخدام صور افتراضية فقط")
    parser.add_argument("--no-rewrite", action="store_true", help="إبقاء العنوان كما ورد")
    parser.add_argument("--no-links", action="store_true", help="إزالة روابط المصادر من البطاقات")
    parser.add_argument("--dry-run", action="store_true", help="بدون كتابة الملف")
    args = parser.parse_args()

    items = collect(args.days, with_images=not args.no_images,
                    limit=args.limit, rewrite=not args.no_rewrite,
                    no_links=args.no_links)
    payload = {
        "updated_at": datetime.now(timezone.utc).isoformat(),
        "count": len(items),
        "items": items,
    }
    if not items:
        print("لم يتم العثور على أخبار؛ لم يتم تعديل الملف.", file=sys.stderr)
        return 1

    if args.dry_run:
        print(json.dumps(payload, ensure_ascii=False, indent=2))
        return 0

    os.makedirs(os.path.dirname(OUT), exist_ok=True)

    # حماية: نسخة احتياطية + الإبقاء على النصوص اليدوية والصور الحقيقية السابقة
    previous = []
    if os.path.exists(OUT):
        try:
            with open(OUT, encoding="utf-8") as fh:
                previous = (json.load(fh) or {}).get("items") or []
            shutil.copyfile(OUT, OUT + ".bak")
        except Exception:
            previous = []
    old_by_id = {p.get("id"): p for p in previous}
    for item in items:
        old_item = old_by_id.get(item["id"])
        if not old_item:
            continue
        if old_item.get("body") and not item.get("body"):
            item["body"] = old_item["body"]
        # لا نستبدل صورة حقيقية موجودة بصورة افتراضية
        old_image = old_item.get("image", "")
        if (item.get("image", "").startswith("assets/img/")
                and old_image.startswith("assets/data/images/")
                and CREDITS.get(old_image)
            and os.path.exists(os.path.join(ROOT, old_image))):
            item["image"] = old_image
    # أخبار فيها نص (body) أو علامة manual تبقى حتى لو غابت من RSS
    new_ids = {i["id"] for i in items}
    kept = [p for p in previous if (p.get("body") or p.get("manual")) and p.get("id") not in new_ids]
    if kept:
        items = sorted(items + kept, key=lambda x: x["published"], reverse=True)
    for item in items:
        ensure_credit(item, with_images=not args.no_images)
    payload["items"] = items
    payload["count"] = len(items)

    tmp = OUT + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(payload, fh, ensure_ascii=False, indent=2)
    os.replace(tmp, OUT)
    save_credits()

    print("تم تحديث %d خبراً عربياً في %s" % (len(items), OUT))
    for item in items[:6]:
        print("  • [%s] %s" % (item["category_label"], item["title"][:85]))
    return 0


if __name__ == "__main__":
    sys.exit(main())
