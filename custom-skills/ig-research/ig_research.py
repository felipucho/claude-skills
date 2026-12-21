"""Instagram niche research: Apify collects, outlier multiple ranks, Gemini watches.

Stdlib only. Secrets come from env vars and never reach a URL or stdout:
  APIFY_TOKEN     https://console.apify.com/settings/integrations
  GEMINI_API_KEY  https://aistudio.google.com/apikey
  GEMINI_MODEL    optional, default gemini-flash-latest

  python ig_research.py discover --hashtags disenoweb paginasweb --out DIR
  python ig_research.py fetch    --accounts cuenta1 cuenta2 --out DIR
  python ig_research.py rank     --out DIR
  python ig_research.py watch    --out DIR --top 20
  python ig_research.py selftest
"""
import argparse, base64, json, os, statistics, subprocess, sys, tempfile, time
import urllib.error, urllib.parse, urllib.request
from collections import defaultdict

APIFY = "https://api.apify.com/v2"
GEMINI = "https://generativelanguage.googleapis.com/v1beta/models/{}:generateContent"
MEDIA_HOSTS = ("cdninstagram.com", "fbcdn.net")
INLINE_MAX = 18 * 1024 * 1024  # Gemini inline request limit is 20 MB
HOOKS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "ig-reel", "hooks.json")


def env(name):
    v = os.environ.get(name)
    if not v:
        sys.exit(f"Falta la variable de entorno {name}.")
    return v


def http(url, data=None, headers=None, timeout=120):
    body = json.dumps(data).encode() if data is not None else None
    req = urllib.request.Request(url, body, {"Content-Type": "application/json", **(headers or {})})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read())


def apify_run(actor, run_input, max_usd):
    auth = {"Authorization": f"Bearer {env('APIFY_TOKEN')}"}
    # Hard spending cap per run: Apify stops charging (and collecting) past it.
    run = http(f"{APIFY}/acts/{actor}/runs?waitForFinish=60&maxTotalChargeUsd={max_usd}", run_input, auth)["data"]
    while run["status"] in ("READY", "RUNNING"):
        run = http(f"{APIFY}/actor-runs/{run['id']}?waitForFinish=60", headers=auth)["data"]
        print(f"  {actor}: {run['status']}", file=sys.stderr)
    if run["status"] != "SUCCEEDED":
        sys.exit(f"Apify {actor} terminó en {run['status']}.")
    return http(f"{APIFY}/datasets/{run['defaultDatasetId']}/items?clean=true", headers=auth)


def normalize(it):
    views = it.get("videoPlayCount") or it.get("videoViewCount")
    likes = max(it.get("likesCount") or 0, 0)  # -1 when the owner hides likes
    images = [it.get("displayUrl")] + [c.get("displayUrl") for c in it.get("childPosts") or []]
    return {
        "url": it.get("url") or f"https://www.instagram.com/p/{it.get('shortCode')}/",
        "owner": it.get("ownerUsername"),
        "type": it.get("type"),  # Video | Image | Sidecar
        "views": views,
        "likes": likes,
        "comments": it.get("commentsCount") or 0,
        "caption": (it.get("caption") or "")[:500],
        "timestamp": it.get("timestamp"),
        "video": it.get("videoUrl"),
        "images": [u for u in images if u][:4],
    }


def rank(posts, followers=None):
    """Outlier multiple per ig-viral: metric / that account's own median, per format."""
    groups = defaultdict(list)
    for p in posts:
        p["kind"] = "video" if p["views"] else "static"
        p["metric"] = p["views"] if p["views"] else p["likes"] + p["comments"]
        groups[(p["owner"], p["kind"])].append(p)
    for g in groups.values():
        med = statistics.median(p["metric"] for p in g)
        for p in g:
            p["median"] = med
            # shortcut: under 4 posts the median means little, so no multiple
            p["multiple"] = round(p["metric"] / med, 2) if len(g) >= 4 and med > 0 else None
            p["followers"] = (followers or {}).get(p["owner"])
    return sorted(posts, key=lambda p: p["multiple"] or 0, reverse=True)


def save(out, name, data):
    os.makedirs(out, exist_ok=True)
    with open(os.path.join(out, name), "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)


def load(out, name):
    with open(os.path.join(out, name), encoding="utf-8") as f:
        return json.load(f)


def cmd_discover(a):
    items = apify_run("apify~instagram-hashtag-scraper", {"hashtags": a.hashtags, "resultsLimit": a.limit}, a.max_usd)
    acc = defaultdict(lambda: {"posts": 0, "engagement": 0, "views": 0, "example": None})
    for it in items:
        p = normalize(it)
        if not p["owner"]:
            continue
        s = acc[p["owner"]]
        s["posts"] += 1
        s["engagement"] += p["likes"] + p["comments"]
        s["views"] += p["views"] or 0
        s["example"] = s["example"] or p["url"]
    cands = sorted(({"account": k, **v} for k, v in acc.items()), key=lambda x: x["engagement"], reverse=True)
    save(a.out, "candidatos.json", cands)
    print(f"{len(cands)} cuentas en {a.out}/candidatos.json")


def cmd_fetch(a):
    urls = [f"https://www.instagram.com/{u.lstrip('@')}/" for u in a.accounts]
    details = apify_run("apify~instagram-scraper", {"directUrls": urls, "resultsType": "details", "resultsLimit": 1}, 0.1)
    followers = {d.get("username"): d.get("followersCount") for d in details}
    items = apify_run("apify~instagram-scraper", {"directUrls": urls, "resultsType": "posts", "resultsLimit": a.limit}, a.max_usd)
    posts = [normalize(it) for it in items if it.get("ownerUsername")]
    save(a.out, "posts.json", {"followers": followers, "posts": posts})
    print(f"{len(posts)} posts de {len(followers)} cuentas en {a.out}/posts.json")


def cmd_rank(a):
    d = load(a.out, "posts.json")
    ranked = rank(d["posts"], d["followers"])
    save(a.out, "ranked.json", ranked)
    top = [p for p in ranked if p["multiple"]][: a.top]
    for p in top:
        print(f"{p['multiple']:>6}x  {p['kind']:6} @{p['owner']:<20} {p['metric']:>9,}  (mediana {p['median']:,.0f})  {p['url']}")


def download(url):
    host = urllib.parse.urlparse(url).hostname or ""
    if not url.startswith("https://") or not host.endswith(MEDIA_HOSTS):
        raise ValueError(f"host no permitido: {host}")
    with urllib.request.urlopen(url, timeout=120) as r:
        return r.read()


def shrink(data):
    """Re-encode to 480p so a long reel fits inline."""
    with tempfile.TemporaryDirectory() as t:
        src, dst = os.path.join(t, "in.mp4"), os.path.join(t, "out.mp4")
        open(src, "wb").write(data)
        subprocess.run(["ffmpeg", "-loglevel", "error", "-i", src, "-vf", "scale=-2:480",
                        "-c:v", "libx264", "-crf", "30", "-c:a", "aac", "-b:a", "64k", dst], check=True)
        return open(dst, "rb").read()


def hook_list():
    try:
        with open(HOOKS, encoding="utf-8") as f:
            return "\n".join(f"{h['id']}. {h['name']}: {h['template']}" for h in json.load(f)["hooks"])
    except OSError:
        return "(sin lista)"


PROMPT = """Analizá esta publicación de Instagram (cuenta @{owner}, {kind}, {multiple}x su mediana).
Pie de foto: {caption}

Respondé sólo JSON con estas claves:
- persona_en_camara: true si se ve la cara o el cuerpo de una persona filmada o fotografiada en algún momento. Manos solas no cuentan.
- solo_manos: true si sólo aparecen manos.
- voz_en_off: true si alguien habla sin aparecer.
- hook: la primera frase (hablada o en pantalla, los primeros 3 segundos), textual.
- texto_en_pantalla: el texto principal que se lee, textual y corto.
- formato: uno de grabacion_de_pantalla, texto_animado, carrusel_de_texto, b_roll, demo_de_producto, meme, foto, otro.
- estructura: lista de 3 a 6 pasos de lo que pasa, en orden.
- duracion_s: segundos (0 si es imagen).
- formula_id: el número de la fórmula de gancho que mejor encaja de esta lista, o null:
{hooks}
- por_que_funciona: una oración.
- version_sin_cara: cómo hacer algo con la misma estructura sin que nadie salga en cámara, una oración.
Escribí todo en castellano."""


def gemini(parts):
    # Flash is often at capacity (503); the lite model is the fallback.
    models = [os.environ.get("GEMINI_MODEL", "gemini-flash-latest"), "gemini-flash-lite-latest"]
    body = {"contents": [{"parts": parts}], "generationConfig": {"responseMimeType": "application/json"}}
    for wait in (0, 20, 60):
        time.sleep(wait)
        for m in models:
            try:
                r = http(GEMINI.format(m), body, {"x-goog-api-key": env("GEMINI_API_KEY")}, timeout=300)
                return {**json.loads(r["candidates"][0]["content"]["parts"][0]["text"]), "modelo": m}
            except urllib.error.HTTPError as e:
                if e.code not in (429, 500, 503):
                    raise
            except (TimeoutError, json.JSONDecodeError):  # overloaded model or malformed JSON: retry
                pass
    raise RuntimeError("Gemini sigue limitando; probá más tarde o bajá --top.")


def cmd_watch(a):
    # The floor drops tiny accounts where "2x" means going from 2 likes to 4.
    ranked = [p for p in load(a.out, "ranked.json")
              if (p["multiple"] or 0) >= a.min and p["metric"] >= a.min_metric][: a.top]
    hooks, done = hook_list(), []
    try:  # resume: keep what an earlier run already analyzed, retry only the rest
        prev = {p["url"]: p for p in load(a.out, "watched.json") if p.get("analisis")}
    except OSError:
        prev = {}
    for i, p in enumerate(ranked, 1):
        if p["url"] in prev:
            done.append(prev[p["url"]])
            continue
        try:
            if p["video"]:
                data = download(p["video"])
                if len(data) > INLINE_MAX:
                    data = shrink(data)
                media = [("video/mp4", data)]
            else:
                media = [("image/jpeg", download(u)) for u in p["images"]]
            parts = [{"inline_data": {"mime_type": m, "data": base64.b64encode(d).decode()}} for m, d in media]
            parts.append({"text": PROMPT.format(hooks=hooks, **p)})
            p["analisis"] = gemini(parts)
        except Exception as e:  # expired CDN link, blocked host, model error: keep going
            p["error"] = str(e)[:200]
        done.append(p)
        print(f"  {i}/{len(ranked)} @{p['owner']} {'error' if 'error' in p else 'ok'}", file=sys.stderr)
        time.sleep(a.pause)  # free tier is rate limited per minute
    save(a.out, "watched.json", done)
    keep = [p for p in done if p.get("analisis") and not p["analisis"].get("persona_en_camara")]
    save(a.out, "sin_persona.json", keep)
    with open(os.path.join(a.out, "resumen.md"), "w", encoding="utf-8") as f:
        f.write("| x | cuenta | formato | fórmula | hook | por qué | sin cara | link |\n|---|---|---|---|---|---|---|---|\n")
        for p in keep:
            z = p["analisis"]
            row = [p["multiple"], "@" + p["owner"], z.get("formato"), z.get("formula_id"), z.get("hook"),
                   z.get("por_que_funciona"), z.get("version_sin_cara"), p["url"]]
            f.write("| " + " | ".join(str(c or "").replace("|", "/").replace("\n", " ") for c in row) + " |\n")
    errs = sum("error" in p for p in done)
    print(f"{len(keep)} sin persona de {len(done)} vistos ({errs} con error). {a.out}/resumen.md")


def cmd_selftest(_):
    raw = [{"ownerUsername": "a", "type": "Video", "videoPlayCount": v, "likesCount": 1, "shortCode": str(v)}
           for v in (100, 120, 80, 110, 1000)]
    raw.append({"ownerUsername": "a", "type": "Image", "likesCount": -1, "commentsCount": 3, "displayUrl": "x"})
    r = rank([normalize(x) for x in raw])
    assert r[0]["views"] == 1000 and r[0]["multiple"] == round(1000 / 110, 2), r[0]
    static = [p for p in r if p["kind"] == "static"][0]
    assert static["metric"] == 3 and static["multiple"] is None  # hidden likes clamp to 0; 1 post gets no multiple
    try:
        download("https://evil.example.com/x.mp4")
        raise AssertionError("host no filtrado")
    except ValueError:
        pass
    print("selftest ok")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("discover"); s.add_argument("--hashtags", nargs="+", required=True); s.add_argument("--limit", type=int, default=40)
    s.add_argument("--max-usd", type=float, default=1.0)
    s = sub.add_parser("fetch"); s.add_argument("--accounts", nargs="+", required=True); s.add_argument("--limit", type=int, default=24)
    s.add_argument("--max-usd", type=float, default=1.0)
    s = sub.add_parser("rank"); s.add_argument("--top", type=int, default=30)
    s = sub.add_parser("watch"); s.add_argument("--top", type=int, default=30); s.add_argument("--pause", type=float, default=7)
    s.add_argument("--min", type=float, default=2, help="only posts at least this many times their account median")
    s.add_argument("--min-metric", type=int, default=30, help="minimum views or likes+comments")
    sub.add_parser("selftest")
    for p in sub.choices.values():
        p.add_argument("--out", default=os.path.join("ig-research", time.strftime("%Y-%m-%d")))
    a = ap.parse_args()
    globals()["cmd_" + a.cmd](a)


if __name__ == "__main__":
    main()
