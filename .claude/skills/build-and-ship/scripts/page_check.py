#!/usr/bin/env python3
"""First check of a web page before a person looks at it: what is missing, broken or left over.

page_check.py <https address or HTML file> [--root FOLDER] [--forbid TEXT ...] [--no-links]

FAIL has to be fixed, WARN has to be looked at. It reads the page as it is delivered. What scripts add later (many page
builders) is not seen: check those pages in a browser too. It does not replace looking at the page on a phone.
"""
import argparse
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser
from pathlib import Path

AGENT = {"User-Agent": "Mozilla/5.0 (compatible; page-check)"}
# [GAP: ...] is the mark of this skill.
LEFT_OVER = re.compile(
    r"(?i:lorem ipsum|\{\{.*?\}\}|\[(?:gap|missing|testimonial|quote|e-?mail(?!.protected)|address|your|insert|add|name|company|date|time|link|phone|price|first name|full name)\b[^\]]*\]"
    r"|your (?:text|headline|title|name) here|\b(?:www\.)?example\.com\b)"
    r"|\b(?:TODO|FIXME|TBD|XXX|UNVERIFIED)\b"  # in capitals only: "todo" is a normal word in Spanish
)
# Often a gap ([LENGTH]), sometimes a normal button ([BOOK NOW]).
CAPITALS = re.compile(r"\[(?:[A-Z]{4,}|[A-Z]{2,},? [A-Z]{2,})[^\]]*\]")
# Opening these would count a visit that never happened.
COUNTERS = re.compile(r"facebook\.com/tr|google-analytics\.com|googletagmanager\.com|doubleclick\.net|goatcounter\.com/count|/collect\?")
VOID = {"img", "input", "meta", "link", "source", "br", "hr"}


class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.titles = []
        self.text = []
        self.notes = []  # texts people read that stand in attributes
        self.meta = {}
        self.links = []  # [address, words]
        self.sources = []
        self.ids = set()
        self.no_alt = []
        self.h1 = 0
        self.lang = self.icon = None
        self.fields = []
        self.labels = set()
        self.inside = []

    def handle_starttag(self, tag, attributes):
        a = {key: value or "" for key, value in attributes}
        if a.get("id"):
            self.ids.add(a["id"])
        self.notes += [a[key] for key in ("alt", "aria-label", "title") if a.get(key)]
        # "you@example.com" inside an empty field is a normal hint
        self.notes.append(re.sub(r"\S+@(?:www\.)?example\.com\b", "", a.get("placeholder", "")))
        if tag not in VOID:
            self.inside.append(tag)
        if "noscript" in self.inside:
            return  # counters live here. Nobody sees it
        if tag == "title" and "svg" not in self.inside:
            self.titles.append("")
        if tag == "html":
            self.lang = a.get("lang")
        elif tag == "meta":
            self.meta[(a.get("name") or a.get("property") or "").lower()] = a.get("content", "")
        elif tag == "link":
            rel = a.get("rel", "").lower()
            if "icon" in rel:
                self.icon = a.get("href")
            if "stylesheet" in rel:
                self.sources.append(a.get("href", ""))
        elif tag == "a":
            if "href" in a:
                self.links.append([a["href"], a.get("aria-label", "")])
            if a.get("name"):
                self.ids.add(a["name"])
        elif tag == "h1":
            self.h1 += 1
        elif tag == "label" and a.get("for"):
            self.labels.add(a["for"])
        if tag == "img" and "alt" not in a and not (a.get("width") in ("0", "1") and a.get("height") in ("0", "1")):
            self.no_alt.append(a.get("src", "?")[:80])
        if tag in ("img", "script", "iframe", "video", "source") and a.get("src"):
            self.sources.append(a["src"])
        if tag in ("input", "select", "textarea") and a.get("type") not in ("hidden", "submit", "button", "image", "reset"):
            named = "label" in self.inside or a.get("aria-label") or a.get("aria-labelledby")
            self.fields.append((a.get("id"), bool(named), a.get("name") or a.get("id") or tag))

    def handle_endtag(self, tag):
        if tag in self.inside:
            del self.inside[len(self.inside) - 1 - self.inside[::-1].index(tag) :]

    def handle_data(self, data):
        if "script" in self.inside or "style" in self.inside or "noscript" in self.inside:
            return
        if "title" in self.inside:
            if "svg" not in self.inside:
                self.titles[-1] += data
            return
        self.text.append(data)
        if "a" in self.inside and self.links:
            self.links[-1][1] += data


def quoted(url):
    """Spaces and letters such as ü, the way a browser sends them. What is quoted already stays."""
    return urllib.parse.quote(url, safe="%/:=&?~#+!$,;'@()*[]")


def answer(url):
    """None when the address answers, otherwise the reason."""
    problem = None
    for method in ("HEAD", "GET"):
        try:
            with urllib.request.urlopen(urllib.request.Request(quoted(url), headers=AGENT, method=method), timeout=15):
                return None
        except urllib.error.HTTPError as error:
            problem = error.code
        except Exception as error:
            problem = str(error)
    return problem


def on_disk(url):
    """Hosts also serve /about for about.html and about/index.html."""
    path = Path(urllib.request.url2pathname(urllib.parse.urlparse(url).path))
    return any(p.is_file() for p in (path, path / "index.html", path.with_name(path.name + ".html")))


def main():
    ask = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ask.add_argument("page")
    ask.add_argument("--root", type=Path, help="for a file: the folder that is the top of the website, for links like /about")
    ask.add_argument("--forbid", nargs="*", default=[], help="texts that must not appear, such as an old brand name")
    ask.add_argument("--no-links", action="store_true", help="do not open the links")
    args = ask.parse_args()
    fails, warns = [], []
    if re.match(r"https?://", args.page):
        try:
            with urllib.request.urlopen(urllib.request.Request(quoted(args.page), headers=AGENT), timeout=30) as reply:
                raw, base = reply.read(), reply.geturl()
        except Exception as error:
            sys.exit(f"FAIL the page does not open: {error}")
        if not re.match(r"https://|http://(127\.0\.0\.1|localhost)\b", base):
            fails.append("the page is not on https://")
    else:
        path = Path(args.page)
        if not path.is_file():
            sys.exit(f"FAIL there is no file {path}")
        raw, base = path.read_bytes(), path.resolve().as_uri()
    local = base.startswith("file:")
    page = Page()
    page.feed(raw.decode("utf-8", "replace"))
    text = " ".join(" ".join(page.text).split())
    title = " ".join(" ".join(page.titles[:1]).split())
    description = page.meta.get("description", "")

    if len(text) < 200:
        warns.append(f"only {len(text)} characters of text: probably built by scripts, so check it in a browser")
    if not title:
        fails.append("no page title")
    elif not 10 <= len(title) <= 65:
        warns.append(f"title has {len(title)} characters (10 to 65 fit in search): {title}")
    if not description:
        fails.append("no description (search and chats show it)")
    elif not 50 <= len(description) <= 170:
        warns.append(f"description has {len(description)} characters (50 to 170 is good)")
    if "width=device-width" not in page.meta.get("viewport", "").replace(" ", ""):
        fails.append("no viewport setting: the page will be tiny on phones")
    if not page.lang:
        warns.append("the language is not set (<html lang>)")
    if page.h1 != 1:
        warns.append(f"{page.h1} main headings (h1), one is right")
    if not page.meta.get("og:title"):
        warns.append("og:title is missing: a shared link shows no proper title")
    if not page.meta.get("og:image"):
        warns.append("og:image is missing: a shared link shows no picture")
    elif not re.match(r"https?://", page.meta["og:image"]):
        warns.append("og:image needs the full address with https://, or chats show no picture")
    if not page.icon:
        warns.append("no icon for the browser tab")
    if re.search(r"noindex|(?<!:)\bnone\b", page.meta.get("robots", ""), re.I):
        warns.append("search engines are told not to list this page. Is that right?")
    for source in page.no_alt:
        fails.append(f"picture without a description (alt): {source}")
    for id_, named, name in page.fields:
        if not named and id_ not in page.labels:
            fails.append(f"field without a label: {name}")
    if page.fields and not any(re.search(r"privacy|privacidad|datenschutz", " ".join(link), re.I) for link in page.links):
        warns.append("asks for data, but there is no link to a privacy page")
    shown = " | ".join([title, description, page.meta.get("og:title", ""), page.meta.get("og:description", ""), *page.notes, text])
    links = [address.strip() for address, _ in page.links]
    for found in sorted({hit.group(0) for hit in LEFT_OVER.finditer(shown)}):
        if found == "TODO" and (page.lang or "")[:2].lower() in ("es", "pt"):
            continue  # "TODO INCLUIDO": everything included
        fails.append(f"left over: {found}")
    for found in sorted({hit.group(0) for hit in CAPITALS.finditer(shown) if not LEFT_OVER.match(hit.group(0))}):
        warns.append(f"a gap that was not filled in? {found}")
    for word in args.forbid:
        if word.lower() in shown.lower():
            fails.append(f"must not appear: {word}")

    check, unknown = set(), 0
    for link in dict.fromkeys(links):
        if LEFT_OVER.search(urllib.parse.unquote(link)):
            fails.append(f"left over in a link: {link}")
        elif link in ("", "#") or link.lower().startswith("javascript:"):
            warns.append("a link leads nowhere (empty or #). Fine only if a script handles it")
        elif link.startswith("#"):
            if urllib.parse.unquote(link[1:]) not in page.ids and link != "#top":
                fails.append(f"link to a part that does not exist: {link}")
        elif not re.match(r"(?!https?:|file:)[a-z][a-z0-9+.-]*:", link, re.I):  # mailto:, tel:, viber: ...
            check.add(link)
    for source in [*page.sources, page.icon, page.meta.get("og:image")]:
        if source and not source.startswith(("data:", "blob:")):
            if source.startswith("http://") and base.startswith("https://"):
                fails.append(f"loaded without https, browsers block it: {source}")
            check.add(source)
    web, files = set(), set()
    for address in () if args.no_links else check:
        try:
            if local and address.startswith("//"):
                address = "https:" + address
            elif local and address.startswith("/"):
                if not args.root:
                    unknown += 1
                    continue
                address = args.root.resolve().as_uri() + address
            url = urllib.parse.urldefrag(urllib.parse.urljoin(base, address))[0]
        except ValueError:
            fails.append(f"not a real address: {address}")
            continue
        if url.startswith("file:"):
            files.add(url)
        elif url.startswith("http") and not COUNTERS.search(url):
            web.add(url)
    if unknown:
        warns.append(f"{unknown} links that start with / were not checked. Give the top folder with --root")
    for url in sorted(files):
        if not on_disk(url):
            fails.append(f"file is missing: {urllib.parse.unquote(urllib.parse.urlparse(url).path)}")
    with ThreadPoolExecutor(8) as pool:
        for url, problem in zip(sorted(web), pool.map(answer, sorted(web))):
            if problem in (404, 410):
                fails.append(f"broken ({problem}): {url}")
            elif problem:
                # Many sites refuse programs. A person has to click.
                warns.append(f"could not be checked ({problem}): {url}")

    fails, warns = list(dict.fromkeys(fails)), list(dict.fromkeys(warns))
    for item in fails:
        print("FAIL", item)
    for item in warns:
        print("WARN", item)
    print(f"page-check: {len(fails)} to fix, {len(warns)} to look at, {len(web) + len(files)} addresses opened")
    sys.exit(1 if fails else 0)


if __name__ == "__main__":
    main()
