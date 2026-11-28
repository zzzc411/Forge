# -*- coding: utf-8 -*-
"""Forge 汇报 PPT 页面 02–14。由 build_all.py 调用。"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_pages import (  # noqa: E402
    svg_head, bg, eyebrow, title, page_num, card, write,
    INK, INK_SOFT, PAPER, SURFACE, STEEL, STEEL_L, LINE,
    BRASS, BRASS_SOFT, EMBER, WHITE_TXT, FONT, MONO, W, H, M,
)

TOTAL = 14


# ============================================================ 02 问题
def p02():
    s = [svg_head("content"), bg()]
    s.append(eyebrow("02", TOTAL, "THE PROBLEM"))
    s.append(title("新增一张业务表，代价是什么", "传统写法里，一个字段要穿过六道工序，每一道都要改代码、重新构建。"))

    steps = [
        ("01", "建表", "DDL"),
        ("02", "实体类", "ORM"),
        ("03", "接口", "CRUD"),
        ("04", "列表页", "查询"),
        ("05", "表单页", "校验"),
        ("06", "路由菜单", "菜单"),
    ]
    x0, y0, bw, bh, gap = M, 300, 176, 132, 12
    for i, (num, t, sub) in enumerate(steps):
        x = x0 + i * (bw + gap)
        s.append(
            f'<g id="step-{i + 1}" data-pptx-bounds="{x} {y0} {bw} {bh}">'
            + card(f"s{i}", x, y0, bw, bh)
            + f'<text x="{x + 16}" y="{y0 + 34}" font-family="{MONO}" font-size="15" fill="{BRASS}">{num}</text>'
            + f'<text x="{x + 16}" y="{y0 + 66}" font-size="19" font-weight="bold" fill="{INK}">{t}</text>'
            + f'<text x="{x + 16}" y="{y0 + 94}" font-family="{MONO}" font-size="13" fill="{STEEL}">{sub}</text>'
            + "</g>"
        )
        if i < len(steps) - 1:
            ax = x + bw + 3
            s.append(
                f'<path d="M{ax} {y0 + bh // 2} L{ax + 10} {y0 + bh // 2}" stroke="{BRASS}" stroke-width="2"/>'
                f'<path d="M{ax + 6} {y0 + bh // 2 - 4} L{ax + 11} {y0 + bh // 2} L{ax + 6} {y0 + bh // 2 + 4}" fill="{BRASS}"/>'
            )

    s.append(
        f'<g id="cost-line" data-pptx-bounds="{M} 470 1088 100">'
        f'<line x1="{M}" y1="470" x2="{W - M}" y2="470" stroke="{LINE}" stroke-width="1"/>'
        f'<text x="{M}" y="512" font-size="24" fill="{INK}">六道工序、六次改动、一次重新构建。做十张表，就是六十次。</text>'
        f'<text x="{M}" y="550" font-size="19" fill="{STEEL}">而这六步里，真正带业务信息量的只有第一步 —— 其余五步都是在把「表长什么样」翻译成代码。</text>'
        "</g>"
    )

    s.append(
        f'<g id="insight" data-pptx-bounds="856 586 328 84">'
        + card("ic", 856, 586, 328, 84, INK)
        + f'<text x="876" y="622" font-size="17" fill="{BRASS}" font-family="{MONO}">关键洞察</text>'
        + f'<text x="876" y="650" font-size="17" fill="{WHITE_TXT}">既然翻译是机械的，就该让机器做。</text>'
        + "</g>"
    )
    s.append(page_num(2, TOTAL))
    s.append("</svg>")
    return "".join(s)


# ============================================================ 03 主张
def p03():
    s = [svg_head("content"), bg(INK)]
    s.append(eyebrow("03", TOTAL, "THE THESIS", dark=True))
    s.append(title("把「写代码」换成「定义元模型」", None, dark=True))

    # 左：旧路径
    lx, ly, lw, lh = M, 300, 500, 300
    s.append(
        f'<g id="panel-before" data-pptx-bounds="{lx} {ly} {lw} {lh}">'
        f'<rect x="{lx}" y="{ly}" width="{lw}" height="{lh}" fill="none" stroke="{STEEL}" stroke-width="1"/>'
        f'<text x="{lx + 24}" y="{ly + 38}" font-family="{MONO}" font-size="14" fill="{STEEL_L}" letter-spacing="2">BEFORE</text>'
        f'<text x="{lx + 24}" y="{ly + 84}" font-size="24" font-weight="bold" fill="#8A929E">为每张表写代码</text>'
        f'<text x="{lx + 24}" y="{ly + 130}" font-size="15" fill="#7F8794">加字段 → 改 5 文件</text>'
        f'<text x="{lx + 24}" y="{ly + 162}" font-size="15" fill="#7F8794">加模型 → 重构前端</text>'
        f'<text x="{lx + 24}" y="{ly + 194}" font-size="15" fill="#7F8794">改需求 → 数据漂移</text>'
                f'<text x="{lx + 24}" y="{ly + 264}" font-size="16" fill="#5B6472">代码量随表数量线性增长</text>'
        "</g>"
    )

    # 右：新路径
    rx = M + lw + 88
    s.append(
        f'<g id="panel-after" data-pptx-bounds="{rx} {ly} {lw} {lh}">'
        f'<rect x="{rx}" y="{ly}" width="{lw}" height="{lh}" fill="{BRASS_SOFT}" stroke="{BRASS}" stroke-width="2"/>'
        f'<text x="{rx + 24}" y="{ly + 38}" font-family="{MONO}" font-size="14" fill="{BRASS}" letter-spacing="2">AFTER</text>'
        f'<text x="{rx + 24}" y="{ly + 84}" font-size="24" font-weight="bold" fill="{INK}">定义元模型</text>'
        f'<text x="{rx + 24}" y="{ly + 130}" font-size="15" fill="{INK_SOFT}">加字段 → 建模器加一行</text>'
            + f'<text x="{rx + 24}" y="{ly + 162}" font-size="15" fill="{INK_SOFT}">加模型 → 路由即时铸出</text>'
            + f'<text x="{rx + 24}" y="{ly + 194}" font-size="15" fill="{INK_SOFT}">改需求 → 只改元数据</text>'
                        f'<text x="{rx + 24}" y="{ly + 264}" font-size="16" fill="#8A651C">代码量与表数量无关</text>'
        "</g>"
    )

    # 箭头
    ax = M + lw + 20
    s.append(
        f'<g id="arrow" data-pptx-bounds="{ax} {ly + lh // 2 - 16} 48 32">'
        f'<path d="M{ax} {ly + lh // 2} L{ax + 32} {ly + lh // 2}" stroke="{BRASS}" stroke-width="2"/>'
        f'<path d="M{ax + 26} {ly + lh // 2 - 7} L{ax + 36} {ly + lh // 2} L{ax + 26} {ly + lh // 2 + 7}" fill="none" stroke="{BRASS}" stroke-width="2"/>'
        "</g>"
    )

    s.append(
        f'<g id="statement" data-pptx-bounds="{M} 630 1088 50">'
        f'<text x="{M}" y="662" font-size="19" fill="#A8B0BC">Forge 的答案：把「表长什么样」这件事本身就当作程序，让平台在运行期解释它。</text>'
        "</g>"
    )
    s.append(page_num(3, TOTAL, dark=True))
    s.append("</svg>")
    return "".join(s)


# ============================================================ 04 架构
def p04():
    s = [svg_head("content"), bg()]
    s.append(eyebrow("04", TOTAL, "ARCHITECTURE"))
    s.append(title("四层架构", "每一层只回答一个问题：数据长什么样 / 怎么执行 / 怎么暴露 / 怎么呈现。"))

    layers = [
        ("表现层", "Presentation", ["React 18 + React Router 6", "ViewRenderer · Studio", "按蓝图动态挂载路由"], BRASS),
        ("接入层", "Access", ["Express 路由", "/api/data/:model", "/api/meta/*"], STEEL),
        ("引擎层", "Engine", ["dataEngine · serviceEngine", "blueprint · watchdog", "运行期解释执行"], INK),
        ("元模型层", "Meta Model", ["forge_meta_model / field", "forge_meta_service / view", "SQLite 元数据表"], INK_SOFT),
    ]
    y = 296
    for i, (cn, en, items, color) in enumerate(layers):
        h = 84
        s.append(
            f'<g id="layer-{i + 1}" data-pptx-bounds="{M} {y} 1088 {h}">'
            + card(f"l{i}", M, y, 1088, h)
            + f'<rect x="{M}" y="{y}" width="6" height="{h}" fill="{color}"/>'
            + f'<text x="{M + 28}" y="{y + 38}" font-size="21" font-weight="bold" fill="{INK}">{cn}</text>'
            + f'<text x="{M + 28}" y="{y + 64}" font-family="{MONO}" font-size="13" fill="{STEEL_L}">{en}</text>'
            + f'<line x1="{M + 190}" y1="{y + 18}" x2="{M + 190}" y2="{y + 66}" stroke="{LINE}" stroke-width="1"/>'
            + f'<text x="{M + 214}" y="{y + 34}" font-size="16" fill="{INK_SOFT}">{items[0]}</text>'
            + f'<text x="{M + 214}" y="{y + 56}" font-size="16" fill="{INK_SOFT}">{items[1]}</text>'
            + f'<text x="{M + 214}" y="{y + 78}" font-size="16" fill="{STEEL}">{items[2]}</text>'
            "</g>"
        )
        y += h + 8

    s.append(
        f'<g id="note" data-pptx-bounds="{M} 668 1088 34">'
        f'<text x="{M}" y="690" font-size="16" fill="{STEEL}">关键：引擎层不生成任何文件，它在每个请求到来时读取元模型并即时执行。</text>'
        "</g>"
    )
    s.append(page_num(4, TOTAL))
    s.append("</svg>")
    return "".join(s)


# ============================================================ 05 四类元数据
def p05():
    s = [svg_head("content"), bg()]
    s.append(eyebrow("05", TOTAL, "FOUR KINDS OF METADATA"))
    s.append(title("开发者定义四样东西", "课题要求的第一条：「开发者可以通过定义模型、属性、服务、视图」。"))

    items = [
        ("模型", "Model", "一张业务表的元描述", ["key / label / icon", "业务域 · 导航顺序", "模型定义表"], "forge_meta_model", BRASS),
        ("属性", "Field", "每一列怎么定义", ["9 种类型可选", "必填 · 唯一 · 可搜", "支持引用其他模型"], STEEL, 330),
        ("服务", "Service", "可以做哪些动作", ["沙箱脚本执行", "编码规则生成", "通过 ctx 访问数据"], INK, 660),
        ("视图", "View", "页面怎么呈现", ["list / form / detail", "列顺序 · 表单布局", "一段 JSON 声明"], INK_SOFT, 990),
    ]
    for cn, en, desc, bullets, table, color, *pos in items:
        x = pos[0] if pos else None
        pass

    coords = [(M, 290), (M + 268, 290), (M, 462), (M + 268, 462)]
    for i, ((cn, en, desc, bullets, table, color), (x, y)) in enumerate(zip(items, coords)):
        w, h = 248, 152
        s.append(
            f'<g id="meta-{i + 1}" data-pptx-bounds="{x} {y} {w} {h}">'
            + card(f"m{i}", x, y, w, h)
            + f'<rect x="{x}" y="{y}" width="{w}" height="4" fill="{color}"/>'
            + f'<text x="{x + 20}" y="{y + 40}" font-size="22" font-weight="bold" fill="{INK}">{cn}</text>'
            + f'<text x="{x + 20}" y="{y + 62}" font-family="{MONO}" font-size="12" fill="{STEEL_L}" letter-spacing="1">{en}</text>'
            + f'<text x="{x + 20}" y="{y + 88}" font-size="15" fill="{STEEL}">{bullets[0]}</text>'
            + f'<text x="{x + 20}" y="{y + 110}" font-size="15" fill="{STEEL}">{bullets[1]}</text>'
            + f'<text x="{x + 20}" y="{y + 132}" font-size="13" fill="{BRASS}">{table}</text>'
            "</g>"
        )

    # 右侧：属性类型
    rx = M + 552
    s.append(
        f'<g id="field-types" data-pptx-bounds="{rx} 290 536 324">'
        + card("ft", rx, 290, 536, 324, INK)
        + f'<text x="{rx + 28}" y="{330}" font-family="{MONO}" font-size="14" fill="{BRASS}" letter-spacing="2">FIELD TYPES · 9</text>'
        + f'<text x="{rx + 28}" y="{368}" font-size="20" font-weight="bold" fill="{WHITE_TXT}">属性类型决定了三件事</text>'
        + f'<text x="{rx + 28}" y="{400}" font-size="16" fill="#A8B0BC">SQL 列类型 · 校验规则 · 界面控件</text>'
        + f'<line x1="{rx + 28}" y1="{422}" x2="{rx + 508}" y2="{422}" stroke="#3A414D" stroke-width="1"/>'
        + "".join(
            f'<rect x="{rx + 28 + (i % 3) * 164}" y="{442 + (i // 3) * 40}" width="148" height="28" fill="#22272F" stroke="#3A414D" stroke-width="1"/>'
            f'<text x="{rx + 28 + (i % 3) * 164 + 14}" y="{462 + (i // 3) * 40}" font-family="{MONO}" font-size="14" fill="#A8B0BC">{t}</text>'
            for i, t in enumerate(["string", "text", "number", "integer", "boolean", "date", "datetime", "enum", "relation"])
        )
        + f'<text x="{rx + 28}" y="{586}" font-size="15" fill="#7F8794">relation 类型让模型之间可以互相引用，BOM 就靠它串起来。</text>'
        "</g>"
    )

    s.append(
        f'<g id="caption" data-pptx-bounds="{M} 636 704 40">'
        f'<text x="{M}" y="662" font-size="16" fill="{STEEL}">四类元数据本身也是数据 —— 存在同一套 SQLite 表里，由平台自己管理。</text>'
        "</g>"
    )
    s.append(page_num(5, TOTAL))
    s.append("</svg>")
    return "".join(s)


# ============================================================ 06 动态 API
def p06():
    s = [svg_head("content"), bg()]
    s.append(eyebrow("06", TOTAL, "DYNAMIC API"))
    s.append(title("动态生成 API：请求到来时才拼 SQL", "不是代码生成，是运行期解释。所以模型改完立即生效，不用重启、不用重新构建。"))

    # 左：请求链路
    chain = [
        ("通用请求 /api/data/:model", "客户端发来，模型由元数据决定"),
        ("读元模型", "getMetaGraph() 取模型与属性"),
        ("解析查询参数", "过滤 · 排序 · 分页 · 搜索"),
        ("拼参数化 SQL", "字段合法性来自元模型"),
        ("校验并执行", "类型转换 · 唯一性 · 引用展开"),
        ("返回 JSON", "附带引用显示名"),
    ]
    y = 288
    for i, (t, d) in enumerate(chain):
        xx = M
        w = 470
        h = 52
        s.append(
            f'<g id="chain-{i + 1}" data-pptx-bounds="{xx} {y} {w} {h}">'
            + card(f"c{i}", xx, y, w, h)
            + f'<text x="{xx + 16}" y="{y + 22}" font-family="{MONO}" font-size="13" fill="{BRASS}">STEP {i + 1}</text>'
            + f'<text x="{xx + 92}" y="{y + 22}" font-size="18" font-weight="bold" fill="{INK}">{t}</text>'
            + f'<text x="{xx + 92}" y="{y + 42}" font-size="14" fill="{STEEL}">{d}</text>'
            "</g>"
        )
        if i < len(chain) - 1:
            s.append(f'<path d="M{M + 24} {y + h} L{M + 24} {y + h + 6}" stroke="{BRASS}" stroke-width="1.5"/>')
        y += h + 6

    # 右：能力清单
    rx = M + 520
    s.append(
        f'<g id="capabilities" data-pptx-bounds="{rx} 288 568 300">'
        + card("cp", rx, 288, 568, 300, INK)
        + f'<text x="{rx + 26}" y="{326}" font-family="{MONO}" font-size="13" fill="{BRASS}" letter-spacing="2">ONE GATEWAY · ALL MODELS</text>'
        + "".join(
            f'<text x="{rx + 26}" y="{362 + i * 32}" font-family="{MONO}" font-size="15" fill="{WHITE_TXT}">{m}</text>'
            f'<text x="{rx + 190}" y="{362 + i * 32}" font-size="14" fill="#8A929E">{d}</text>'
            for i, (m, d) in enumerate([
                ("?field=value", "等值筛选"),
                ("?field__gt=100", "比较运算符"),
                ("?field__in=a,b", "集合筛选"),
                ("?q=螺母", "全文搜索"),
                ("?sort=...&#38;dir=...", "排序"),
                ("?page=&#38;pageSize=", "分页"),
            ])
        )
        + f'<line x1="{rx + 26}" y1="{566}" x2="{rx + 540}" y2="{566}" stroke="#3A414D" stroke-width="1"/>'
        + f'<text x="{rx + 26}" y="{580}" font-size="14" fill="#7F8794">参数化查询，天然防注入；未知字段静默忽略，不会 500。</text>'
        "</g>"
    )

    s.append(
        f'<g id="proof" data-pptx-bounds="{M} 648 1088 36">'
        f'<text x="{M}" y="672" font-size="15" fill="{STEEL}">证据：打开 </text>'
        f'<text x="{M + 54}" y="672" font-family="{MONO}" font-size="15" fill="{BRASS}">/api/meta/_openapi.json</text>'
        f'<text x="{M + 296}" y="672" font-size="15" fill="{STEEL}"> 能看到 CRUD 路径与 Schema 都是现算出来的。</text>'
        "</g>"
    )
    s.append(page_num(6, TOTAL))
    s.append("</svg>")
    return "".join(s)


# ============================================================ 07 动态路由
def p07():
    s = [svg_head("content"), bg()]
    s.append(eyebrow("07", TOTAL, "DYNAMIC ROUTING"))
    s.append(title("动态路由：前端没有一行业务路径", "启动时拉一份路由蓝图，前端据此构造 React Router 的路由表。"))

    # 蓝图 JSON
    jx, jy, jw, jh = M, 288, 520, 320
    s.append(
        f'<g id="blueprint-json" data-pptx-bounds="{jx} {jy} {jw} {jh}">'
        + card("j", jx, jy, jw, jh, INK)
        + f'<text x="{jx + 24}" y="{jy + 32}" font-family="{MONO}" font-size="13" fill="{BRASS}">GET /api/meta/bootstrap</text>'
        + f'<text x="{jx + 24}" y="{jy + 64}" font-family="{MONO}" font-size="14" fill="#A8B0BC">{{</text>'
        + f'<text x="{jx + 44}" y="{jy + 92}" font-family="{MONO}" font-size="14" fill="#8FB8E8">"version"</text>'
        + f'<text x="{jx + 138}" y="{jy + 92}" font-family="{MONO}" font-size="14" fill="{WHITE_TXT}">: 5,</text>'
        + f'<text x="{jx + 44}" y="{jy + 120}" font-family="{MONO}" font-size="14" fill="#8FB8E8">"nav"</text>'
        + f'<text x="{jx + 104}" y="{jy + 120}" font-family="{MONO}" font-size="14" fill="{WHITE_TXT}">: [ {{ label, path }} ],</text>'
        + f'<text x="{jx + 44}" y="{jy + 148}" font-family="{MONO}" font-size="14" fill="#8FB8E8">"routes"</text>'
        + f'<text x="{jx + 120}" y="{jy + 148}" font-family="{MONO}" font-size="14" fill="{WHITE_TXT}">: [ {{ path, page, modelKey }} ],</text>'
        + f'<text x="{jx + 44}" y="{jy + 176}" font-family="{MONO}" font-size="14" fill="#8FB8E8">"models"</text>'
        + f'<text x="{jx + 120}" y="{jy + 176}" font-family="{MONO}" font-size="14" fill="{WHITE_TXT}">: {{ fields, views, services }}</text>'
        + f'<text x="{jx + 24}" y="{jy + 204}" font-family="{MONO}" font-size="14" fill="#A8B0BC">}}</text>'
        + f'<line x1="{jx + 24}" y1="{jy + 226}" x2="{jx + jw - 24}" y2="{jy + 226}" stroke="#3A414D" stroke-width="1"/>'
        + f'<text x="{jx + 24}" y="{jy + 254}" font-size="14" fill="#8A929E">5 个模型 → 20 条路由</text>'
        + f'<text x="{jx + 24}" y="{jy + 280}" font-size="14" fill="#8A929E">模型改名 → 路由自动改名</text>'
        "</g>"
    )

    # 路由产物
    rx = M + 568
    s.append(
        f'<g id="routes-out" data-pptx-bounds="{rx} 288 520 320">'
        + card("r", rx, 288, 520, 320)
        + f'<text x="{rx + 24}" y="{322}" font-family="{MONO}" font-size="13" fill="{STEEL}" letter-spacing="2">GENERATED ROUTES</text>'
        + "".join(
            f'<rect x="{rx + 24}" y="{344 + i * 32}" width="472" height="26" fill="{PAPER if i % 2 == 0 else SURFACE}"/>'
            f'<text x="{rx + 36}" y="{362 + i * 32}" font-family="{MONO}" font-size="13" fill="{INK}">{p}</text>'
            f'<text x="{rx + 396}" y="{362 + i * 32}" font-family="{MONO}" font-size="12" fill="{BRASS}">{pg}</text>'
            for i, (p, pg) in enumerate([
                ("/app/materials", "list"),
                ("/app/materials/new", "form"),
                ("/app/materials/:id", "detail"),
                ("/app/materials/:id/edit", "form"),
                ("/app/work_orders", "list"),
                ("/app/work_orders/new", "form"),
                ("/app/bom_items/:id", "detail"),
            ])
        )
        + f'<text x="{rx + 24}" y="{592}" font-size="14" fill="{STEEL}">React.lazy 按页面类型分块加载</text>'
        "</g>"
    )

    s.append(
        f'<g id="key-point" data-pptx-bounds="{M} 632 1088 50">'
        + card("kp", M, 632, 1088, 50, BRASS_SOFT, BRASS, 2)
        + f'<text x="{M + 24}" y="663" font-size="18" fill="{INK}">元模型一变，蓝图 version +1，前端重建路由表 —— 新模型的路由立刻可用，不用刷新页面。</text>'
        "</g>"
    )
    s.append(page_num(7, TOTAL))
    s.append("</svg>")
    return "".join(s)


# ============================================================ 08 建模器
def p08():
    s = [svg_head("content"), bg()]
    s.append(eyebrow("08", TOTAL, "FORGE STUDIO"))
    s.append(title("建模器：左边是定义，右边是铸件", "改一个字段，右侧表格立刻重绘 —— 这是我们最想让老师看到的一屏。"))

    # 左：属性定义
    lx, ly, lw, lh = M, 288, 512, 342
    s.append(
        f'<g id="studio-left" data-pptx-bounds="{lx} {ly} {lw} {lh}">'
        + card("sl", lx, ly, lw, lh)
        + f'<rect x="{lx}" y="{ly}" width="{lw}" height="40" fill="{PAPER}"/>'
        + f'<text x="{lx + 20}" y="{ly + 26}" font-family="{MONO}" font-size="13" fill="{STEEL}" letter-spacing="2">属性定义 · materials</text>'
        + f'<text x="{lx + lw - 20}" y="{ly + 26}" font-family="{MONO}" font-size="13" fill="{BRASS}" text-anchor="end">+ 添加属性</text>'
        + "".join(
            f'<line x1="{lx}" y1="{ly + 40 + i * 42}" x2="{lx + lw}" y2="{ly + 40 + i * 42}" stroke="#EFF1F4" stroke-width="1"/>'
            f'<text x="{lx + 20}" y="{ly + 66 + i * 42}" font-size="16" fill="{INK}">{lab}</text>'
            f'<text x="{lx + 20}" y="{ly + 84 + i * 42}" font-family="{MONO}" font-size="11" fill="{STEEL_L}">{key}</text>'
            f'<rect x="{lx + 300}" y="{ly + 56 + i * 42}" width="86" height="22" fill="{SURFACE}" stroke="{LINE}" stroke-width="1"/>'
            f'<text x="{lx + 312}" y="{ly + 72 + i * 42}" font-family="{MONO}" font-size="12" fill="{STEEL}">{typ}</text>'
            f'<text x="{lx + 408}" y="{ly + 72 + i * 42}" font-size="13" fill="{STEEL}">{con}</text>'
            for i, (lab, key, typ, con) in enumerate([
                ("物料名称", "name", "string", "必填 · 可搜"),
                ("物料编码", "material_code", "string", "唯一 · 可搜"),
                ("物料类别", "category", "enum", "必填"),
                ("规格型号", "spec", "string", "可搜"),
                ("材质", "material_grade", "enum", "—"),
                ("计量单位", "unit", "enum", "必填"),
                ("库存数量", "stock_qty", "number", "—"),
            ])
        )
        + "</g>"
    )

    # 右：铸出的表格
    rx = M + 552
    s.append(
        f'<g id="studio-right" data-pptx-bounds="{rx} {ly} 536 {lh}">'
        + card("sr", rx, ly, 536, lh)
        + f'<rect x="{rx}" y="{ly}" width="536" height="40" fill="{PAPER}"/>'
        + f'<text x="{rx + 20}" y="{ly + 26}" font-family="{MONO}" font-size="13" fill="{STEEL}" letter-spacing="2">铸出的表格</text>'
        + f'<text x="{rx + 516}" y="{ly + 26}" font-family="{MONO}" font-size="13" fill="{BRASS}" text-anchor="end">12 列</text>'
        + f'<text x="{rx + 20}" y="{ly + 76}" font-size="14" fill="{STEEL}">物料名称</text>'
        + f'<text x="{rx + 140}" y="{ly + 76}" font-size="14" fill="{STEEL}">物料编码</text>'
        + f'<text x="{rx + 320}" y="{ly + 76}" font-size="14" fill="{STEEL}">物料类别</text>'
        + f'<text x="{rx + 440}" y="{ly + 76}" font-size="14" fill="{STEEL}">库存</text>'
        + f'<line x1="{rx}" y1="{ly + 88}" x2="{rx + 536}" y2="{ly + 88}" stroke="{LINE}" stroke-width="1"/>'
        + "".join(
            f'<text x="{rx + 20}" y="{ly + 120 + i * 40}" font-size="15" fill="{INK}">{n}</text>'
            f'<text x="{rx + 140}" y="{ly + 120 + i * 40}" font-family="{MONO}" font-size="13" fill="{INK}">{c}</text>'
            f'<rect x="{rx + 320}" y="{ly + 106 + i * 40}" width="58" height="20" fill="{BRASS_SOFT}" stroke="#E8D5AE" stroke-width="1"/>'
            f'<text x="{rx + 331}" y="{ly + 121 + i * 40}" font-size="12" fill="#8A651C">{cat}</text>'
            f'<text x="{rx + 440}" y="{ly + 120 + i * 40}" font-family="{MONO}" font-size="13" fill="{INK}">{q}</text>'
            f'<line x1="{rx}" y1="{ly + 132 + i * 40}" x2="{rx + 536}" y2="{ly + 132 + i * 40}" stroke="#EFF1F4" stroke-width="1"/>'
            for i, (n, c, cat, q) in enumerate([
                ("六角螺栓 M6×20", "MAT-202611-0001", "螺栓", "18500"),
                ("六角螺栓 M8×30", "MAT-202611-0002", "螺栓", "6200"),
                ("六角螺母 M6", "MAT-202611-0003", "螺母", "24000"),
                ("平垫片 φ6", "MAT-202611-0004", "垫片", "9800"),
                ("弹簧垫圈 φ6", "MAT-202611-0005", "垫片", "31000"),
            ])
        )
        + "</g>"
    )

    s.append(
        f'<g id="annotation" data-pptx-bounds="{M} 646 1088 40">'
        f'<text x="{M}" y="670" font-size="16" fill="{STEEL}">同一份元模型，既是表单的输入，也是表格的输出 —— 它们不是两份配置，是同一份。</text>'
        "</g>"
    )
    s.append(page_num(8, TOTAL))
    s.append("</svg>")
    return "".join(s)


# ============================================================ 09 业务系统
def p09():
    s = [svg_head("content"), bg()]
    s.append(eyebrow("09", TOTAL, "THE APP WE FORGED"))
    s.append(title("铸出的第一个系统：紧固件生产车间", "课题要求「在平台上面做一个简单的管理系统」—— 这是我们挑的具体业务。"))

    models = [
        ("物料", "materials", "10", "MAT-202611-0001", "原材料与标准件"),
        ("产品", "products", "3", "PDS-202611-0001", "对外销售型号"),
        ("BOM", "bom_items", "9", "product_id → material_id", "产品用料与数量"),
        ("工单", "work_orders", "5", "WO-20261128-001", "车间生产任务"),
        ("供应商", "suppliers", "4", "supplier_id", "物料来源"),
    ]
    for i, (cn, key, cnt, sample, desc) in enumerate(models):
        y = 288 + i * 56
        s.append(
            f'<g id="model-{i + 1}" data-pptx-bounds="{M} {y} 640 50">'
            + card(f"md{i}", M, y, 640, 50)
            + f'<text x="{M + 16}" y="{y + 32}" font-size="15" font-weight="bold" fill="{INK}">{cn}　</text>'
            + f'<text x="{M + 110}" y="{y + 32}" font-family="{MONO}" font-size="11" fill="{STEEL_L}">{key}</text>'
            + f'<text x="{M + 250}" y="{y + 32}" font-size="13" fill="{STEEL}">{desc}</text>'
            + f'<text x="{M + 410}" y="{y + 32}" font-family="{MONO}" font-size="11" fill="{BRASS}">{sample}</text>'
            + f'<text x="{M + 622}" y="{y + 32}" font-family="{MONO}" font-size="12" fill="{INK}" text-anchor="end">{cnt}</text>'
            "</g>"
        )

    # 右：服务
    rx = M + 660
    s.append(
        f'<g id="services" data-pptx-bounds="{rx} 288 428 280">'
        + card("sv", rx, 288, 428, 280, INK)
        + f'<text x="{rx + 24}" y="{326}" font-family="{MONO}" font-size="13" fill="{BRASS}" letter-spacing="2">SERVICES · 6</text>'
        + "".join(
            f'<text x="{rx + 24}" y="{358 + i * 30}" font-family="{MONO}" font-size="13" fill="#A8B0BC">{k}</text>'
            for i, k in enumerate([
                "material_shortage",
                "bom_of_product",
                "issue_work_order",
                "advance_work_order",
                "generate_material_code",
                "create_material_with_code",
            ])
        )
        + f'<line x1="{rx + 24}" y1="{520}" x2="{rx + 404}" y2="{520}" stroke="#3A414D" stroke-width="1"/>'
        + f'<text x="{rx + 24}" y="{548}" font-size="14" fill="#7F8794">BOM 服务实测算出单件材料成本 0.1423 元</text>'
        "</g>"
    )

    # 右下：为什么选它
    s.append(
        f'<g id="why" data-pptx-bounds="{rx} 586 428 100">'
        + card("w", rx, 586, 428, 100)
        + f'<text x="{rx + 20}" y="{616}" font-family="{MONO}" font-size="12" fill="{BRASS}" letter-spacing="1">WHY FASTENERS</text>'
        + f'<text x="{rx + 20}" y="{644}" font-size="15" fill="{INK_SOFT}">螺栓螺母天然有规格维度，BOM 结构真实，</text>'
        + f'<text x="{rx + 20}" y="{668}" font-size="15" fill="{INK_SOFT}">编码规则有非做不可的理由 —— 不是编出来的例子。</text>'
        "</g>"
    )
    s.append(page_num(9, TOTAL))
    s.append("</svg>")
    return "".join(s)


# ============================================================ 10 沙箱
def p10():
    s = [svg_head("content"), bg()]
    s.append(eyebrow("10", TOTAL, "SERVICE SANDBOX"))
    s.append(title("服务沙箱：让人写脚本，又不让它搞坏平台", "开发者可以写 JavaScript，但只能通过受控的 ctx 访问数据。"))

    # 左：ctx API
    lx, ly, lw, lh = M, 288, 500, 300
    s.append(
        f'<g id="ctx-api" data-pptx-bounds="{lx} {ly} {lw} {lh}">'
        + card("cx", lx, ly, lw, lh, INK)
        + f'<text x="{lx + 24}" y="{ly + 32}" font-family="{MONO}" font-size="13" fill="{BRASS}" letter-spacing="2">ctx · 唯一的数据入口</text>'
        + "".join(
            f'<text x="{lx + 24}" y="{ly + 68 + i * 30}" font-family="{MONO}" font-size="13" fill="{WHITE_TXT}">{m}</text>'
            f'<text x="{lx + 250}" y="{ly + 68 + i * 30}" font-size="13" fill="#8A929E">{d}</text>'
            for i, (m, d) in enumerate([
                ("ctx.query(model, params)", "查询列表"),
                ("ctx.get(model, id)", "取单条"),
                ("ctx.create(model, data)", "新建"),
                ("ctx.update(model, id, data)", "更新"),
                ("ctx.remove(model, id)", "删除"),
                ("ctx.code(rule, vars)", "取编码"),
                ("ctx.log(...)", "写日志"),
            ])
        )
        + f'<line x1="{lx + 24}" y1="{ly + 264}" x2="{lx + 476}" y2="{ly + 264}" stroke="#3A414D" stroke-width="1"/>'
        + f'<text x="{lx + 24}" y="{ly + 288}" font-family="{MONO}" font-size="12" fill="#7F8794">require / process / setTimeout 全部 undefined</text>'
        "</g>"
    )

    # 右：看门狗
    rx = M + 548
    s.append(
        f'<g id="watchdog" data-pptx-bounds="{rx} 288 540 300">'
        + card("wd", rx, 288, 540, 300)
        + f'<text x="{rx + 24}" y="320" font-family="{MONO}" font-size="13" fill="{EMBER}" letter-spacing="2">THE HARD PART</text>'
        + f'<text x="{rx + 24}" y="356" font-size="19" font-weight="bold" fill="{INK}">一个死循环能卡死整个 Node</text>'
        + f'<text x="{rx + 24}" y="388" font-size="15" fill="{STEEL}">JS 单线程，没有任何机制能在同线程中断死循环。</text>'
        + f'<line x1="{rx + 24}" y1="408" x2="{rx + 516}" y2="408" stroke="{LINE}" stroke-width="1"/>'
        + "".join(
            f'<text x="{rx + 24}" y="{436 + i * 26}" font-family="{MONO}" font-size="13" fill="{BRASS}">{n}</text>'
            f'<text x="{rx + 56}" y="{436 + i * 26}" font-size="14" fill="{INK_SOFT}">{d}</text>'
            for i, (n, d) in enumerate([
                ("1", "检测：服务执行超过阈值未返回"),
                ("2", "记录：把它写进 service-killed.json"),
                ("3", "退出：进程自重启，平台恢复可用"),
                ("4", "熔断：重启后该服务返回 503，改好保存即恢复"),
            ])
        )
        + f'<text x="{rx + 24}" y="562" font-size="14" fill="{STEEL}">代价是当前请求失败，收益是坏脚本不会拖垮整个系统。</text>'
        "</g>"
    )

    s.append(page_num(10, TOTAL))
    s.append("</svg>")
    return "".join(s)


# ============================================================ 11 三个硬仗
def p11():
    s = [svg_head("content"), bg()]
    s.append(eyebrow("11", TOTAL, "THREE HARD FIGHTS"))
    s.append(title("开发中真正卡住的三个问题", "过程文档里每个问题都记了 3–4 轮讨论、被否决的方案和最终结论。"))

    fights = [
        (
            "01",
            "数据库驱动装不上",
            ["better-sqlite3 在 Node 24 无预编译包", "node-gyp 编译直接报错", "降级 Node？装 VS Build Tools？"],
            ["改用内置 sqlite", "自写适配层 60 行", "零依赖，装完即跑"],
            EMBER,
        ),
        (
            "02",
            "死循环卡死平台",
            ["vm 的 timeout 对异步函数无效", "Promise.race 在循环占满时不触发", "worker 因 ctx 含函数无法克隆"],
            ["承认单线程限制", "检测记录重启熔断", "坏脚本死，平台活"],
            BRASS,
        ),
        (
            "03",
            "保存后新路由不出现",
            ["前端只在启动时拉一次蓝图", "蓝图未回时路由表为空，首屏 404", "React 不允许异步渲染组件"],
            ["按版本号重建", "加事件广播", "标记验证未刷新"],
            STEEL,
        ),
    ]
    w = 340
    gap = 36
    for i, (num, title_, problems, solutions, color) in enumerate(fights):
        x = M + i * (w + gap)
        y = 288
        h = 360
        s.append(
            f'<g id="fight-{i + 1}" data-pptx-bounds="{x} {y} {w} {h}">'
            + card(f"f{i}", x, y, w, h)
            + f'<rect x="{x}" y="{y}" width="{w}" height="5" fill="{color}"/>'
            + f'<text x="{x + 22}" y="{y + 42}" font-family="{MONO}" font-size="15" fill="{color}">{num}</text>'
            + f'<text x="{x + 22}" y="{y + 78}" font-size="21" font-weight="bold" fill="{INK}">{title_}</text>'
            + f'<text x="{x + 22}" y="{y + 112}" font-family="{MONO}" font-size="11" fill="{STEEL_L}" letter-spacing="2">现象</text>'
            + "".join(
                f'<text x="{x + 22}" y="{y + 140 + j * 24}" font-size="12" fill="{STEEL}">· {p}</text>'
                for j, p in enumerate(problems)
            )
            + f'<line x1="{x + 22}" y1="{y + 212}" x2="{x + w - 22}" y2="{y + 212}" stroke="{LINE}" stroke-width="1"/>'
            + f'<text x="{x + 22}" y="{y + 240}" font-family="{MONO}" font-size="11" fill="{BRASS}" letter-spacing="2">结论</text>'
            + "".join(
                f'<text x="{x + 22}" y="{y + 262 + j * 28}" font-size="13" fill="{INK_SOFT}">{sol}</text>'
                for j, sol in enumerate(solutions)
            )
            + "</g>"
        )

    s.append(
        f'<g id="takeaway" data-pptx-bounds="{M} 672 1088 32">'
        f'<text x="{M}" y="692" font-size="15" fill="{STEEL}">三个问题的共同点：都曾让我们以为「这个方向走不通」，最后都是换一层抽象解决的。</text>'
        "</g>"
    )
    s.append(page_num(11, TOTAL))
    s.append("</svg>")
    return "".join(s)


# ============================================================ 12 结果
def p12():
    s = [svg_head("content"), bg(INK)]
    s.append(eyebrow("12", TOTAL, "MEASURED RESULTS", dark=True))
    s.append(title("实测结果", "所有数字都是脚本跑出来的，不是估的。", dark=True))

    metrics = [
        ("26", "后端冒烟测试", "引擎层单元用例，全部通过"),
        ("42", "端到端联调", "含运行时热建模型并验证立即生效"),
        ("15", "路由热更新回归", "页内标记证明未整页刷新"),
        ("5", "业务模型", "物料 产品 BOM 工单 供应商"),
    ]
    w = 248
    gap = 32
    for i, (num, label, desc) in enumerate(metrics):
        x = M + i * (w + gap)
        s.append(
            f'<g id="metric-{i + 1}" data-pptx-bounds="{x} 288 {w} 160">'
            f'<rect x="{x}" y="288" width="{w}" height="160" fill="#1E232B" stroke="#3A414D" stroke-width="1"/>'
            f'<text x="{x + 24}" y="366" font-family="{MONO}" font-size="64" font-weight="bold" fill="{BRASS}">{num}</text>'
            f'<text x="{x + 24}" y="400" font-size="17" fill="{WHITE_TXT}">{label}</text>'
            f'<text x="{x + 24}" y="424" font-size="13" fill="#7F8794">{desc}</text>'
            "</g>"
        )

    # 覆盖点
    s.append(
        f'<g id="coverage" data-pptx-bounds="{M} 480 1088 170">'
        + f'<line x1="{M}" y1="480" x2="{W - M}" y2="480" stroke="#3A414D" stroke-width="1"/>'
        + f'<text x="{M}" y="514" font-family="{MONO}" font-size="13" fill="{BRASS}" letter-spacing="2">端到端覆盖</text>'
        + "".join(
            f'<text x="{M + (i % 4) * 272}" y="{548 + (i // 4) * 32}" font-size="15" fill="#A8B0BC">· {t}</text>'
            for i, t in enumerate([
                "元模型 → 蓝图",
                "过滤 · 排序 · 分页",
                "引用字段批量展开",
                "唯一性与必填校验",
                "服务沙箱执行",
                "编码 20 并发唯一",
                "删除引用完整性保护",
                "热建模型即时生效",
            ])
        )
        + "</g>"
    )

    s.append(
        f'<g id="code-size" data-pptx-bounds="{M} 656 1088 40">'
        f'<text x="{M}" y="680" font-size="16" fill="#7F8794">代码规模：后端引擎约 1,900 行 · 前端约 2,600 行 · 全部依赖只有 express / cors / react</text>'
        "</g>"
    )
    s.append(page_num(12, TOTAL, dark=True))
    s.append("</svg>")
    return "".join(s)


# ============================================================ 13 反思
def p13():
    s = [svg_head("content"), bg()]
    s.append(eyebrow("13", TOTAL, "REFLECTION"))
    s.append(title("做对了什么，还差什么", "这一页是我们自己写的，不是自我表扬。"))

    good = [
        ("把动态性做到了可验证", "不是「理论上可以」，而是脚本里建模型、立刻查路由、立刻写数据。"),
        ("承认边界并写进文档", "死循环那条写进了已知问题，答辩时主动说出来，而不是藏起来。"),
        ("设计来自业务而非模板", "黄铜与图纸灰，是从紧固件车间里拿的，不是从配色网站拿的。"),
    ]
    bad = [
        ("同步死循环只能重启兜底", "真正的隔离要上 worker_threads，改造量超出课程范围。"),
        ("没有鉴权与多租户", "课程范围外，但真上生产这是第一道门槛。"),
        ("视图表达能力有限", "目前只能配列与布局，做不到自定义组件与复杂联动。"),
    ]

    for col, (head, items, color) in enumerate([("做到了", good, BRASS), ("还不够", bad, STEEL)]):
        x = M + col * (528 + 32)
        s.append(
            f'<g id="col-{col + 1}" data-pptx-bounds="{x} 288 528 344">'
            + card(f"col{col}", x, 288, 528, 344)
            + f'<rect x="{x}" y="288" width="528" height="4" fill="{color}"/>'
            + f'<text x="{x + 24}" y="326" font-size="20" font-weight="bold" fill="{INK}">{head}</text>'
            + "".join(
                f'<text x="{x + 24}" y="{370 + i * 86}" font-size="16" font-weight="bold" fill="{INK}">{t}</text>'
                f'<text x="{x + 24}" y="{394 + i * 86}" font-size="14" fill="{STEEL}">{d}</text>'
                for i, (t, d) in enumerate(items)
            )
            + "</g>"
        )

    s.append(
        f'<g id="lesson" data-pptx-bounds="{M} 652 1088 44">'
        + card("ls", M, 652, 1088, 44, BRASS_SOFT, BRASS, 2)
        + f'<text x="{M + 24}" y="680" font-size="17" fill="{INK}">最大的收获：低代码平台难的从来不是「生成界面」，而是想清楚「元数据到底该有什么」。</text>'
        "</g>"
    )
    s.append(page_num(13, TOTAL))
    s.append("</svg>")
    return "".join(s)


# ============================================================ 14 结尾
def p14():
    s = [svg_head("ending"), bg(INK)]
    s.append(eyebrow("14", TOTAL, "END", dark=True))

    s.append(
        f'<g id="closing" data-pptx-bounds="{M} 260 900 200">'
        f'<text x="{M}" y="330" font-size="52" font-weight="bold" fill="{WHITE_TXT}" letter-spacing="2">模具改了，铸件就变了。</text>'
        f'<text x="{M}" y="392" font-size="22" fill="#A8B0BC">Forge 想做的，是把这句话变成工程事实。</text>'
        "</g>"
    )

    s.append(
        f'<g id="links" data-pptx-bounds="{M} 470 1088 130">'
        f'<line x1="{M}" y1="470" x2="{W - M}" y2="470" stroke="#3A414D" stroke-width="1"/>'
        f'<text x="{M}" y="512" font-family="{MONO}" font-size="14" fill="{BRASS}" letter-spacing="2">REPOSITORY</text>'
        f'<text x="{M}" y="544" font-family="{MONO}" font-size="20" fill="{WHITE_TXT}">github.com/zzzc411/Forge</text>'
        f'<text x="{M + 560}" y="512" font-family="{MONO}" font-size="14" fill="{BRASS}" letter-spacing="2">QUICK START</text>'
        f'<text x="{M + 560}" y="544" font-family="{MONO}" font-size="16" fill="{WHITE_TXT}">npm install &amp;&amp; npm run seed:reset</text>'
        f'<text x="{M + 560}" y="572" font-family="{MONO}" font-size="16" fill="{WHITE_TXT}">npm run dev  →  localhost:5173</text>'
        "</g>"
    )

    s.append(
        f'<g id="thanks" data-pptx-bounds="{M} 620 500 60">'
        f'<text x="{M}" y="660" font-size="28" font-weight="bold" fill="{BRASS}">谢谢，请提问。</text>'
        "</g>"
    )
    s.append(page_num(14, TOTAL, dark=True))
    s.append("</svg>")
    return "".join(s)


PAGES = {
    "02_problem.svg": p02,
    "03_thesis.svg": p03,
    "04_architecture.svg": p04,
    "05_metamodel.svg": p05,
    "06_dynamic_api.svg": p06,
    "07_dynamic_route.svg": p07,
    "08_studio.svg": p08,
    "09_demo.svg": p09,
    "10_sandbox.svg": p10,
    "11_challenges.svg": p11,
    "12_results.svg": p12,
    "13_reflection.svg": p13,
    "14_end.svg": p14,
}

if __name__ == "__main__":
    out = sys.argv[1] if len(sys.argv) > 1 else "svg_output"
    for name, fn in PAGES.items():
        write(name, fn())
    print(f"共生成 {len(PAGES)} 页")
