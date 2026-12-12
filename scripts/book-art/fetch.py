"""Downloads what book.py is built from (CC0 and public domain, the font OFL) into the folder given."""
import io, json, os, sys, urllib.parse, urllib.request, zipfile

OUT = sys.argv[1]
UA = {"User-Agent": "book-art/1.0"}


def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=180).read()


def save(url, path):
    if os.path.exists(path):
        return
    os.makedirs(os.path.dirname(path), exist_ok=True)
    data = get(url)
    with open(path, "wb") as f:
        f.write(data)


for h in ("studio_small_09", "meadow_2"):  # lighting, from polyhaven.com
    if not os.path.exists(f"{OUT}/hdri/{h}.hdr"):
        save(json.loads(get(f"https://api.polyhaven.com/files/{h}"))["hdri"]["2k"]["hdr"]["url"], f"{OUT}/hdri/{h}.hdr")

for a in ("Leather037", "Leather026", "Paper001", "Ground037"):  # scanned materials, from ambientcg.com
    if not os.path.isdir(f"{OUT}/{a}"):
        with zipfile.ZipFile(io.BytesIO(get(f"https://ambientcg.com/get?file={a}_2K-JPG.zip"))) as z:
            for n in z.namelist():
                if n.endswith(".jpg") and "/" not in n:
                    z.extract(n, f"{OUT}/{a}")

# the marbled lining: an 18th-century endpaper on Wikimedia Commons
title = "File:Marbled endpaper from a copy of Horace, Œuvres, traduction de M. Goupy"
if not os.path.exists(f"{OUT}/marble_full.jpg"):
    q = urllib.parse.urlencode({"action": "query", "format": "json", "generator": "search", "gsrnamespace": 6, "gsrlimit": 10,
                                "gsrsearch": "marbled endpaper Horace Goupy", "prop": "imageinfo", "iiprop": "url|size"})
    pages = json.loads(get(f"https://commons.wikimedia.org/w/api.php?{q}"))["query"]["pages"].values()
    whole = next(p for p in pages if p["title"].startswith(title) and p["imageinfo"][0]["width"] == 2858)
    save(whole["imageinfo"][0]["url"], f"{OUT}/marble_full.jpg")

save("https://github.com/google/fonts/raw/main/ofl/pinyonscript/PinyonScript-Regular.ttf", f"{OUT}/PinyonScript.ttf")
