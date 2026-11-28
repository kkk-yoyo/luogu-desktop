# -*- coding: utf-8 -*-
"""用洛谷官方 logo 生成应用图标与界面素材。

源图：https://fecdn.luogu.com.cn/columba/static.08b304e3faa27052.logo-full.png
（「久」形图形标记 + 「洛谷」字标，515x262 RGBA）

产出：
  build/icon.ico               多尺寸应用图标（白底圆角 + 官方标记）
  build/icon.png               1024 母版
  src/assets/logo-mark.png     透明背景的图形标记（标题栏 / 闪屏用）
  src/assets/logo-wordmark.png 官方横版字标
"""
import os
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SRC = os.path.join(ROOT, ".tmp-icon", "logo-full.png")
LOGO_URL = "https://fecdn.luogu.com.cn/columba/static.08b304e3faa27052.logo-full.png"
ASSETS = os.path.join(ROOT, "src", "assets")
os.makedirs(ASSETS, exist_ok=True)

if not os.path.exists(SRC):
    # 首次运行没有缓存时，直接从洛谷 CDN 拉官方 logo
    import urllib.request

    os.makedirs(os.path.dirname(SRC), exist_ok=True)
    req = urllib.request.Request(
        LOGO_URL,
        headers={
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
            "(KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36"
        },
    )
    with urllib.request.urlopen(req, timeout=30) as resp, open(SRC, "wb") as f:
        f.write(resp.read())
    print("downloaded:", LOGO_URL)

src = Image.open(SRC).convert("RGBA")

# 图形标记在第 0~138 列（字标从 168 列开始）
MARK_BOX = (0, 26, 140, 231)
mark = src.crop(MARK_BOX)
bbox = mark.split()[3].getbbox()
mark = mark.crop(bbox)
print("mark size:", mark.size)
mark.save(os.path.join(ASSETS, "logo-mark.png"))
src.save(os.path.join(ASSETS, "logo-wordmark.png"))

# ---- 应用图标：白底圆角方形 + 居中标记 ----
S = 1024
canvas = Image.new("RGBA", (S, S), (0, 0, 0, 0))
mask = Image.new("L", (S, S), 0)
ImageDraw.Draw(mask).rounded_rectangle([0, 0, S - 1, S - 1], radius=int(S * 0.2), fill=255)

base = Image.new("RGBA", (S, S), (255, 255, 255, 255))
canvas.paste(base, (0, 0), mask)

# 极细描边：让白底在浅色桌面上仍有边界
edge = Image.new("RGBA", (S, S), (0, 0, 0, 0))
ImageDraw.Draw(edge).rounded_rectangle(
    [1, 1, S - 2, S - 2],
    radius=int(S * 0.2),
    outline=(203, 212, 223, 255),
    width=max(2, S // 340),
)
canvas = Image.alpha_composite(
    canvas, Image.composite(edge, Image.new("RGBA", (S, S), (0, 0, 0, 0)), mask)
)

# 标记按高度缩放到 60% 画布，居中
target_h = int(S * 0.66)
scale = target_h / mark.size[1]
mw, mh = int(mark.size[0] * scale), target_h
m = mark.resize((mw, mh), Image.LANCZOS)
pos = ((S - mw) // 2, (S - mh) // 2 + int(S * 0.01))

# 轻微投影增加层次
shadow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
sh = m.split()[3].point(lambda v: int(v * 0.22))
shadow.paste((60, 120, 180, 255), pos, sh)
shadow = shadow.filter(ImageFilter.GaussianBlur(S // 90))
canvas = Image.alpha_composite(canvas, shadow)
canvas.paste(m, pos, m)

canvas.save(os.path.join(HERE, "icon.png"))
canvas.save(
    os.path.join(HERE, "icon.ico"),
    sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)],
)
print("ok: build/icon.ico + build/icon.png + src/assets/*")
