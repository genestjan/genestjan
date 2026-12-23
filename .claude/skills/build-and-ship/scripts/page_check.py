#!/usr/bin/env python3
"""First check of a web page before a person looks at it: what is missing, broken or left over.

page_check.py <https address or HTML file> [--forbid TEXT ...] [--no-links]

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
LEFT_OVER = r"lorem ipsum|\bTODO\b|\bFIXME\b|\bTBD\b|\{\{.*?\}\}|\[(?:your|insert|name|company)[^\]]*\]|your (?:text|headline) here|example\.com"


class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.title = ""
        self.text = []
        self.meta = {}
        self.links = []
        self.sources = []
        self.ids = set()
        self.no_alt = []
        self.h1 = 0
        self.lang = self.icon = self.canonical = None
        self.forms = 0
        self.fields = []
        self.labels = set()
        self.inside = []

    def handle_starttag(self, tag, attributes):
        a = {key: value or "" for key, value in attributes}
        if a.get("id"):
            self.ids.add(a["id"])
        if tag in ("title", "script", "style", "label", "noscript"):
            self.inside.append(tag)
        if tag == "html":
            self.lang = a.get("lang")
        elif tag == "meta":
            self.meta[(a.get("name") or a.get("property") or "").lower()] = a.get("content", "")
        elif tag == "link":
            rel = a.get("rel", "").lower()
            if "icon" in rel:
                self.icon = a.get("href")
            if rel == "canonical":
                self.canonical = a.get("href")
            if "stylesheet" in rel:
                self.sources.append(a.get("href", ""))
        elif tag == "a":
            self.links.append(a.get("href"))
            if a.get("name"):
                self.ids.add(a["name"])
        elif tag == "h1":
            self.h1 += 1
        elif tag == "form":
            self.forms += 1
        elif tag == "label" and a.get("for"):
            self.labels.add(a["for"])
        if tag == "img" and "alt" not in dict(attributes):
            self.no_alt.append(a.get("src", "?")[:80])
        if tag in ("img", "script", "iframe", "video", "source") and a.get("src"):
            self.sources.append(a["src"])
        if tag in ("input", "select", "textarea") and a.get("type") not in ("hidden", "submit", "button", "image", "reset"):
            named = "label" in self.inside or a.get("aria-label") or a.get("aria-labelledby")
            self.fields.append((a.get("id"), bool(named), a.get("name") or a.get("id") or tag))

    def handle_endtag(self, tag):
        if tag in self.inside:
            del self.inside[len(self.inside) - 1 - self.inside[::-1].index(tag)]

    def handle_data(self, data):
        if "title" in self.inside:
            self.title += data
        elif "script" not in self.inside and "style" not in self.inside:
            self.text.append(data)


def answer(url):
    """None when the address answers, otherwise the reason."""
    for method in ("HEAD", "GET"):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=AGENT, method=method), timeout=15):
                return None
        except urllib.error.HTTPError as error:
            problem = error.code
            if error.code == 404 and method == "GET":
                break
        except Exception as error:
            problem = str(error)
    return problem


def main():
    ask = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ask.add_argument("page")
    ask.add_argument("--forbid", nargs="*", default=[], help="texts that must not appear, such as an old brand name")
    ask.add_argument("--no-links", action="store_true", help="do not open the links")
    args = ask.parse_args()
    fails, warns = [], []
    online = re.match(r"https?://", args.page)
    if online:
        try:
            with urllib.request.urlopen(urllib.request.Request(args.page, headers=AGENT), timeout=30) as reply:
                raw, base = reply.read(), reply.geturl()
        except Exception as error:
            sys.exit(f"FAIL the page does not open: {error}")
        if not base.startswith("https://") and not re.match(r"http://(127\.0\.0\.1|localhost)", base):
            fails.append("the page is not on https://")
    else:
        path = Path(args.page)
        if not path.is_file():
            sys.exit(f"FAIL there is no file {path}")
        raw, base = path.read_bytes(), path.resolve().as_uri()
    page = Page()
    page.feed(raw.decode("utf-8", "replace"))
    text = " ".join(" ".join(page.text).split())
    title = " ".join(page.title.split())

    if len(text) < 200:
        warns.append(f"only {len(text)} characters of text: probably built by scripts, so check it in a browser")
    if not title:
        fails.append("no page title")
    elif not 10 <= len(title) <= 65:
        warns.append(f"title has {len(title)} characters (10 to 65 fit in search): {title}")
    description = page.meta.get("description", "")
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
    for name in ("og:title", "og:image"):
        if not page.meta.get(name):
            warns.append(f"{name} is missing: a shared link shows no proper {'picture' if 'image' in name else 'title'}")
    if not page.icon:
        warns.append("no icon for the browser tab")
    if "noindex" in page.meta.get("robots", "").lower():
        warns.append("search engines are told not to list this page. Is that right?")
    for source in page.no_alt:
        fails.append(f"picture without a description (alt): {source}")
    for id_, named, name in page.fields:
        if not named and id_ not in page.labels:
            fails.append(f"field without a label: {name}")
    if page.fields and not re.search(r"privacy|data protection", " ".join([text, *filter(None, page.links)]), re.I):
        warns.append("asks for data, but there is no privacy link")
    for found in sorted({hit.group(0) for hit in re.finditer(LEFT_OVER, title + " " + description + " " + text, re.I)}):
        fails.append(f"left over: {found}")
    for word in args.forbid:
        if word.lower() in (title + " " + description + " " + text).lower():
            fails.append(f"must not appear: {word}")

    check = set()
    for link in page.links:
        if link is None:
            continue
        if link.strip() in ("", "#") or link.lower().startswith("javascript:"):
            warns.append("a link leads nowhere (empty or #). Fine only if a script handles it")
        elif link.startswith("#"):
            if urllib.parse.unquote(link[1:]) not in page.ids and link != "#top":
                fails.append(f"link to a part that does not exist: {link}")
        elif not re.match(r"(mailto|tel|sms|whatsapp|viber|intent|data):", link, re.I):
            check.add(urllib.parse.urldefrag(urllib.parse.urljoin(base, link))[0])
    for source in page.sources:
        if source.startswith("http://") and base.startswith("https://"):
            fails.append(f"loaded without https, browsers block it: {source}")
        if source and not source.startswith("data:"):
            check.add(urllib.parse.urljoin(base, source))
    if args.no_links:
        check = set()
    # A file on this computer can only lead to other files here. Its web addresses are opened as well.
    local = {url for url in check if url.startswith("file:")}
    for url in local:
        target = Path(urllib.request.url2pathname(urllib.parse.urlparse(url).path))
        if not (target.is_file() or (target / "index.html").is_file()):
            fails.append(f"file is missing: {target}")
    web = sorted(url for url in check - local if url.startswith("http"))
    with ThreadPoolExecutor(8) as pool:
        for url, problem in zip(web, pool.map(answer, web)):
            if problem in (404, 410):
                fails.append(f"broken ({problem}): {url}")
            elif problem:
                # Many sites refuse programs. A person has to click.
                warns.append(f"could not be checked ({problem}): {url}")

    for item in dict.fromkeys(fails):
        print("FAIL", item)
    for item in dict.fromkeys(warns):
        print("WARN", item)
    print(f"page-check: {len(dict.fromkeys(fails))} to fix, {len(dict.fromkeys(warns))} to look at, {len(web) + len(local)} addresses opened")
    sys.exit(1 if fails else 0)


if __name__ == "__main__":
    main()
