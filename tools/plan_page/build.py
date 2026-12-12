#!/usr/bin/env python3
"""Build the plan page (the artifact the owner reads on a phone) from the docs.

    python3 -I tools/plan_page/build.py            # writes dist-plan/index.html

`page.json` beside this file holds what is not in the docs: the header, the route of steps, the tabs and the
decisions the owner answers. Publish the result as the artifact's index.html (publish_files, patch mode); the
artifact's pictures (spike-3d.jpg, kes-states.jpg) stay on it. Standard library only.
"""

import html
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent

CODE = re.compile(r"`([^`]+)`")
LINK = re.compile(r"\[((?:[^\[\]]|\[[^\]]*\])+)\]\(([^)\s]+)\)")
BOLD = re.compile(r"\*\*(.+?)\*\*")
EM = re.compile(r"(?<![\w*])\*(?![\s*])(.+?)(?<![\s*])\*(?![\w*])")
LIST = re.compile(r"^( *)([-*+]|\d+[.)])\s+(.*)$")
RULE = re.compile(r"^ {0,3}(-{3,}|\*{3,})\s*$")
HEAD = re.compile(r"^(#{1,6})\s+(.*?)\s*#*\s*$")


def esc(s):
    return html.escape(s, quote=True)


def inline(s):
    """Markdown inline: code spans, links, bold and italics, everything else escaped."""
    spans = []

    def keep(m):
        spans.append("<code>" + esc(m.group(1)) + "</code>")
        return "%d" % (len(spans) - 1)

    t = CODE.sub(keep, s.replace("\\*", "").replace("\\|", "|"))
    t = esc(t)
    t = LINK.sub(lambda m: '<a href="%s">%s</a>' % (m.group(2), m.group(1)), t)
    t = BOLD.sub(r"<strong>\1</strong>", t)
    t = EM.sub(r"<em>\1</em>", t)
    t = re.sub("(\\d+)", lambda m: spans[int(m.group(1))], t)
    return t.replace("", "*")


def cells(row):
    row = row.strip()
    if row.startswith("|"):
        row = row[1:]
    if row.endswith("|") and not row.endswith("\\|"):
        row = row[:-1]
    return [c.strip() for c in re.split(r"(?<!\\)\|", row)]


def table(rows):
    head = cells(rows[0])
    body = [cells(r) for r in rows[2:]]
    out = ['<div class="scroll"><table class="%s"><thead><tr>' % ("stack" if len(head) > 3 else "plain")]
    out += ["<th>%s</th>" % inline(c) for c in head]
    out.append("</tr></thead><tbody>")
    for r in body:
        out.append("<tr>")
        for n, c in enumerate(r):
            label = re.sub(r"<[^>]+>", "", inline(head[n])) if n < len(head) else ""
            out.append('<td data-l="%s">%s</td>' % (label, inline(c)))
        out.append("</tr>")
    out.append("</tbody></table></div>")
    return "".join(out)


def render_list(lst):
    tag = lst["tag"]
    start = ' start="%d"' % lst["start"] if tag == "ol" and lst["start"] != 1 else ""
    out = ["<%s%s>" % (tag, start)]
    for item in lst["items"]:
        paras = [b for b in item if b[0] == "p"]
        parts = []
        for kind, val in item:
            if kind == "p":
                text = inline(" ".join(val))
                parts.append(text if len(paras) == 1 else "<p>%s</p>" % text)
            else:
                parts.append(val)
        out.append("<li>%s</li>" % "".join(parts))
    out.append("</%s>" % tag)
    return "".join(out)


def parse_list(lines, i):
    """Consume one list (with its nested lists) from lines[i]; return (html, next index)."""
    stack = []

    def close():
        h = render_list(stack.pop())
        if stack:
            stack[-1]["items"][-1].append(("h", h))
            return None
        return h

    blank = False
    while i < len(lines):
        line = lines[i]
        if not line.strip():
            blank = True
            i += 1
            continue
        ind = len(line) - len(line.lstrip(" "))
        m = LIST.match(line)
        if m:
            mind = len(m.group(1))
            tag = "ol" if m.group(2)[0].isdigit() else "ul"
            cind = len(line) - len(m.group(3))
            if stack and mind < stack[-1]["cind"]:
                while stack and mind < stack[-1]["mind"]:
                    h = close()
                    if h is not None:
                        return h, i
                if stack and stack[-1]["tag"] != tag:
                    h = close()
                    if h is not None:
                        return h, i
                if stack and mind < stack[-1]["cind"]:
                    stack[-1]["items"].append([("p", [m.group(3)])])
                    blank = False
                    i += 1
                    continue
            # A new list: the first one, or one nested in the current item.
            start = int(re.match(r"\d+", m.group(2)).group()) if tag == "ol" else 1
            stack.append({"tag": tag, "mind": mind, "cind": cind, "start": start, "items": [[("p", [m.group(3)])]]})
            blank = False
            i += 1
            continue
        if blank and ind < stack[0]["cind"]:
            break
        if HEAD.match(line) or line.lstrip().startswith("|") or RULE.match(line):
            break
        while blank and len(stack) > 1 and ind < stack[-1]["cind"]:
            close()
        item = stack[-1]["items"][-1]
        if blank or item[-1][0] != "p":
            item.append(("p", [line.strip()]))
        else:
            item[-1][1].append(line.strip())
        blank = False
        i += 1
    while len(stack) > 1:
        close()
    return close(), i


def md(text):
    lines = text.split("\n")
    out, para, i = [], [], 0

    def flush():
        if para:
            out.append("<p>%s</p>" % inline(" ".join(para)))
            para.clear()

    while i < len(lines):
        line = lines[i]
        s = line.strip()
        if not s:
            flush()
            i += 1
            continue
        h = HEAD.match(line)
        if h:
            flush()
            n = min(len(h.group(1)), 4)
            out.append("<h%d>%s</h%d>" % (n, inline(h.group(2)), n))
            i += 1
            continue
        if RULE.match(line) and not para:
            out.append("<hr>")
            i += 1
            continue
        if s.startswith("|"):
            flush()
            rows = []
            while i < len(lines) and lines[i].strip().startswith("|"):
                rows.append(lines[i])
                i += 1
            out.append(table(rows))
            continue
        if LIST.match(line) and not para:
            h, i = parse_list(lines, i)
            out.append(h)
            continue
        para.append(s)
        i += 1
    flush()
    return "\n".join(out)


def section(text, start=None, end=None):
    """The part of a doc from the line starting with `start` to the line before the one starting with `end`."""
    lines = text.split("\n")
    a = 0
    if start:
        a = next(n for n, l in enumerate(lines) if l.startswith(start))
    b = len(lines)
    if end:
        b = next(n for n, l in enumerate(lines) if n > a and l.startswith(end))
    return "\n".join(lines[a:b])


def bars(rows, top):
    out = ['<div class="bars" role="img" aria-label="%s">' % esc(rows["label"])]
    for r in rows["rows"]:
        lo, hi = r["h"]
        cls = r.get("tone", "")
        out.append(
            '<div class="bar %s"><span class="nm">%s</span><span class="tr"><i style="width:%.1f%%"></i>'
            '<i class="hi" style="width:%.1f%%"></i></span><span class="v">%s</span></div>'
            % (cls, esc(r["name"]), 100 * lo / top, 100 * (hi - lo) / top, esc(r["text"]))
        )
    out.append("</div>")
    return "".join(out)


def acts(strip):
    total = sum(a["min"] for a in strip["acts"])
    out = ['<div class="acts" role="img" aria-label="%s">' % esc(strip["label"])]
    for a in strip["acts"]:
        out.append(
            '<div class="act %s" style="flex:%.3f"><b>%s</b><span>%s</span></div>'
            % (a.get("tone", ""), a["min"] / total, esc(a["name"]), esc(a["text"]))
        )
    out.append("</div>")
    return "".join(out)


def reply(r):
    """A reply form (several can share a page: everything in it is scoped to the form)."""
    key = esc(r["key"])
    out = ['<form class="reply" data-key="%s"><h3>%s</h3><p class="note">%s</p>' % (key, esc(r["title"]), esc(r["note"]))]
    for n, q in enumerate(r["questions"], 1):
        out.append('<fieldset class="q"><legend><b>%d</b> %s</legend>' % (n, esc(q["q"])))
        for k, opt in enumerate(q["options"]):
            out.append(
                '<label><input type="radio" name="%s-q%d" value="%s"%s> %s</label>'
                % (key, n, esc(opt["say"]), " checked" if k == 0 else "", esc(opt["label"]))
            )
        out.append("</fieldset>")
    out.append(
        '<label class="lab" for="%s-notes">%s</label><textarea class="notes" id="%s-notes" rows="3"></textarea>'
        '<div class="row"><button type="button" class="copy">Copy my reply</button><span class="note cmsg" role="status"></span></div>'
        '<pre class="msg" data-lead="%s"></pre></form>' % (key, esc(r["notes"]), key, esc(r["lead"]))
    )
    return "".join(out)


def figure(f):
    return (
        '<figure class="fig"><img src="%s" width="%d" height="%d" alt="%s"><figcaption class="note">%s</figcaption></figure>'
        % (esc(f["src"]), f["w"], f["h"], esc(f["alt"]), f["caption"])
    )


def build(page):
    css = (HERE / "page.css").read_text()
    js = (HERE / "page.js").read_text()
    rail = "".join(
        '<li class="%s"><i class="dot"></i><b>%s</b><span>%s</span></li>' % (s["state"], esc(s["step"]), esc(s["label"]))
        for s in page["rail"]
    )
    nav = "".join('<a href="#%s">%s</a>' % (t["id"], esc(t["label"])) for t in page["tabs"])
    tabs = []
    for t in page["tabs"]:
        body = ['<section class="tab" id="%s"><h2>%s</h2>' % (t["id"], esc(t["title"]))]
        body += ["<p>%s</p>" % p for p in t.get("intro", [])]
        if "reply" in t:
            body.append(reply(t["reply"]))
        body += [figure(f) for f in t.get("figures", [])]
        for src in t.get("md", []):
            text = (ROOT / src["file"]).read_text()
            h = md(section(text, src.get("from"), src.get("to")))
            for marker, extra in src.get("insert_before", {}).items():
                assert h.count(marker) == 1, marker
                h = h.replace(marker, figure(extra) + marker)
            body.append('<div class="md">%s</div>' % h)
        body.append("</section>")
        tabs.append("\n".join(body))
    head = page["header"]
    graphic = bars(head["bars"], head["bars"]["top"]) + acts(head["acts"])
    return (
        "<!DOCTYPE html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\">\n"
        '<meta name="viewport" content="width=device-width, initial-scale=1">\n'
        "<title>%s</title>\n<meta name=\"claude:search\" content=\"%s\">\n"
        '<link rel="preconnect" href="https://fonts.googleapis.com">\n'
        '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700&family=Barlow:wght@400;500;600&display=swap">\n'
        "<style>\n%s</style>\n</head>\n<body data-tab=\"%s\">\n"
        '<header class="wrap top"><h1>%s</h1><p class="lede">%s</p><div class="sum">%s</div></header>\n'
        '<div class="band" aria-label="%s"><ol class="rail" style="--n:%d">%s</ol>%s</div>\n'
        '<div class="wrap key"><span><i style="background:var(--ok)"></i>Done</span><span><i style="background:var(--rust)"></i>Next</span>'
        '<span><i style="border:2px solid var(--mu)"></i>Planned</span><span>Each stop: the step, then the effort to set for it</span></div>\n'
        '<nav aria-label="Sections"><div class="wrap">%s</div></nav>\n<main class="wrap">\n%s\n</main>\n'
        '<script>\n%s</script>\n</body>\n</html>\n'
        % (
            esc(page["title"]),
            esc(page["search"]),
            css,
            esc(page["tabs"][0]["id"]),
            esc(head["h1"]),
            head["lede"],
            graphic,
            esc(page["rail_label"]),
            len(page["rail"]),
            rail,
            page["ridge"],
            nav,
            "\n".join(tabs),
            js,
        )
    )


def main():
    out_dir = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "dist-plan"
    page = json.loads((HERE / "page.json").read_text())
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "index.html").write_text(build(page))
    print("wrote", out_dir / "index.html")


if __name__ == "__main__":
    main()
