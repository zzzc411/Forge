#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
Forge 汇报 PPT 页面生成器。

统一输出 PPT Master 要求的扁平 SVG 页面：
  - viewBox 1280x720（ppt169）
  - 根 <svg> 声明 lang / data-pptx-page-role / font-family
  - 每个可见语义单元 = 一个顶层 <g id> + data-pptx-bounds
  - 段落用 <tspan> 续行，不拆成兄弟 <text>
  - 禁 mask / class / style 表 / foreignObject
"""
import os
import sys

OUT = sys.argv[1] if len(sys.argv) > 1 else "svg_output"

# ---------------------------------------------------------------- 设计 token
INK = "#16191F"
INK_SOFT = "#2B313B"
PAPER = "#E8EBEF"
SURFACE = "#FFFFFF"
STEEL = "#5B6472"
STEEL_L = "#8A929E"
LINE = "#CCD2DA"
BRASS = "#B98A2E"
BRASS_SOFT = "#F4EAD6"
EMBER = "#C4472A"
WHITE_TXT = "#F3F5F7"

FONT = "Microsoft YaHei"
MONO = "Consolas"

W, H = 1280, 720
M = 96  # 页边距


def svg_head(role, extra=""):
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" '
        f'lang="zh-CN" data-pptx-page-role="{role}" font-family="{FONT}"{extra}>'
    )


def bg(color=PAPER, sid="bg"):
    return f'<rect id="{sid}" data-pptx-role="background" x="0" y="0" width="{W}" height="{H}" fill="{color}"/>'


def eyebrow(num, total, label, dark=False, x=M, y=72):
    """左上角等宽标签：序号 + 标签 + 铜色短线。复刻产品界面的 eyebrow 排版。"""
    c = STEEL_L if dark else STEEL
    g = []
    g.append(f'<text x="{x}" y="{y}" font-family="{MONO}" font-size="15" fill="{BRASS}" letter-spacing="2">{num} / {total}</text>')
    g.append(f'<line x1="{x + 56}" y1="{y - 5}" x2="{x + 96}" y2="{y - 5}" stroke="{BRASS}" stroke-width="2"/>')
    g.append(f'<text x="{x + 108}" y="{y}" font-family="{MONO}" font-size="15" fill="{c}" letter-spacing="3">{label}</text>')
    return f'<g id="eyebrow" data-pptx-bounds="{x} {y - 20} 620 28">' + "".join(g) + "</g>"


def title(text, sub=None, dark=False, y=150, bounds_h=110, size=40):
    """页面标题。

    bounds 必须贴住字形：
      - 中文字号 size → 字高约 size，基线在 y + size + 4
      - bounds 顶从基线上方 size*1.1 开始，底到基线下方 size*0.35
    """
    c = WHITE_TXT if dark else INK
    sc = STEEL_L if dark else STEEL
    baseline = y + size + 4
    parts = [
        f'<text x="{M}" y="{baseline}" font-size="{size}" font-weight="bold" fill="{c}" letter-spacing="1">{text}</text>'
    ]
    bottom = baseline + size * 0.4
    if sub:
        sub_base = baseline + 42
        parts.append(f'<text x="{M}" y="{sub_base}" font-size="19" fill="{sc}">{sub}</text>')
        bottom = sub_base + 9
    top = baseline - size * 1.1
    h = int(bottom - top) + 2
    return f'<g id="title" data-pptx-bounds="{M} {int(top) - 2} {W - 2 * M - 120} {h}">' + "".join(parts) + "</g>"


def page_num(n, total, dark=False):
    c = STEEL_L if dark else STEEL_L
    return (
        f'<g id="page-num" data-pptx-bounds="{W - M - 60} {H - 56} 60 24" data-pptx-role="page-number">'
        f'<text x="{W - M}" y="{H - 36}" font-family="{MONO}" font-size="14" fill="{c}" text-anchor="end">{n:02d}</text></g>'
    )


def card(id_, x, y, w, h, fill=SURFACE, stroke=LINE, sw=1):
    return (
        f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"/>'
    )


def write(name, body):
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, name)
    with open(path, "w", encoding="utf-8") as f:
        f.write(body + "\n")
    print("  wrote", name)
