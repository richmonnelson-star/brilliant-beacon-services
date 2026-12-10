#!/usr/bin/env python3
"""Build css/site.min.css from style.css + responsive.css + premium.css.
Run after editing any of those three files:  python3 tools/build-css.py
Then bump the ?v= on the site.min.css <link> in the HTML pages."""
import re, pathlib
root = pathlib.Path(__file__).resolve().parent.parent / "css"
src = "\n".join((root / f).read_text(encoding="utf-8") for f in ("style.css", "responsive.css", "premium.css"))
css = re.sub(r"/\*.*?\*/", "", src, flags=re.S)          # comments
css = re.sub(r"\s+", " ", css)                            # collapse whitespace
css = re.sub(r"\s*([{};,>])\s*", r"\1", css)              # around safe punctuation
css = css.replace(";}", "}")
(root / "site.min.css").write_text(css.strip() + "\n", encoding="utf-8")
print(f"site.min.css: {len(src.encode())} -> {len(css.encode())} bytes")
