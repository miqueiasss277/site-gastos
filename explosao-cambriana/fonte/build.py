import base64, json, pathlib
P = pathlib.Path(__file__).parent
css = "".join(
    f"@font-face{{font-family:'Fredoka';font-weight:{w};src:url(data:font/woff2;base64,{base64.b64encode((P/f'fonts/fredoka-latin-{w}-normal.woff2').read_bytes()).decode()}) format('woff2');}}\n"
    for w in (500, 600, 700))
timing = json.loads((P/"timing.json").read_text())
html = f"""<!DOCTYPE html><html><head><meta charset="utf-8"><style>{css}html,body{{margin:0;background:#000}}canvas{{display:block}}</style></head>
<body><canvas id="c" width="1920" height="1080"></canvas>
<script>const T = {json.dumps(timing, ensure_ascii=False)};</script>
<script>{(P/'creatures.js').read_text()}</script>
<script>{(P/'scenes.js').read_text()}</script>
</body></html>"""
(P/"anim.html").write_text(html)
print("ok", len(html))
