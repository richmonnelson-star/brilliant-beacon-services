#!/usr/bin/env python3
"""Build css/site.min.css from style.css + responsive.css + premium.css.
Run after editing any of those three files:  python3 tools/build-css.py
Then bump the ?v= on the site.min.css <link> in the HTML pages (index.html is inlined automatically)."""
import re, pathlib
root = pathlib.Path(__file__).resolve().parent.parent / "css"
src = "\n".join((root / f).read_text(encoding="utf-8") for f in ("style.css", "responsive.css", "premium.css"))
css = re.sub(r"/\*.*?\*/", "", src, flags=re.S)          # comments
css = re.sub(r"\s+", " ", css)                            # collapse whitespace
css = re.sub(r"\s*([{};,>])\s*", r"\1", css)              # around safe punctuation
css = css.replace(";}", "}")
(root / "site.min.css").write_text(css.strip() + "\n", encoding="utf-8")
print(f"site.min.css: {len(src.encode())} -> {len(css.encode())} bytes")

# Homepage: inline the CSS so it doesn't block the first paint (PageSpeed "render-blocking resources").
# Everything between the two markers in index.html is replaced on every build.
idx = root.parent / "index.html"
html = idx.read_text(encoding="utf-8")
start, end = "<!--inline-css-start-->", "<!--inline-css-end-->"
inline = css.strip().replace("../assets/fonts/", "/assets/fonts/")
block = f"{start}<style>{inline}</style>{end}"
if start in html:
    a = html.index(start); b = html.index(end) + len(end)
    html = html[:a] + block + html[b:]
else:
    import re
    html, n = re.subn(r'<link rel="stylesheet" href="css/site\.min\.css\?v=[^"]*">', lambda m: block, html, count=1)
    assert n == 1, "site.min.css link not found in index.html"
idx.write_text(html, encoding="utf-8", newline="\n")
print("index.html: CSS inlined")
