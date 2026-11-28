# Forge · 模型驱动的低代码平台

> 定义**模型、属性、服务、视图**，平台即时铸造出 API、路由与界面。
> —— 2024 级软件工程《中级软件设计实作》课题 4

![Forge](docs/design/preview-dashboard.png)

---

## 这是什么

Forge 不是一个「配置出来的系统」，而是一个**能配置出系统的系统**。

传统开发里，新增一张业务表意味着：写建表 SQL、写 CRUD 接口、写列表页、写表单页、配路由、配菜单 —— 六步，且每次都要改代码、重构建。

Forge 把这件事变成一步：**在建模器里定义一个模型**。剩下的由平台在运行期即时完成：

| 你做的 | 平台即时铸出的 |
|---|---|
| 定义「模型」 | 物理数据表 `forge_data_{key}` |
| 定义「属性」 | 表结构 + 校验规则 + 唯一索引 |
| 请求 `/api/data/:model` | 参数化 SQL、过滤/排序/分页/搜索 |
| 打开 `/api/meta/_openapi.json` | 完整 OpenAPI 3.1 文档 |
| 浏览器刷新 | 4 条动态路由 + 列表/表单/详情三套页面 |
| 定义「服务」 | 可在沙箱执行的业务逻辑端点 |
| 定义「视图」 | 表格显示哪些列、表单如何排版 |

**代码一行都不用改，也不用重新构建前端。**

---

## 快速开始

```bash
# 1. 安装依赖（无需编译，无原生模块）
npm install

# 2. 生成演示数据（紧固件生产车间管理系统）
node server/scripts/seed.mjs --reset

# 3. 同时启动前后端
npm run dev
```

打开 <http://localhost:5173>

> 环境要求：**Node.js ≥ 22**（使用了内置的 `node:sqlite`），无需安装数据库。

### 其他命令

| 命令 | 作用 |
|---|---|
| `npm run dev` | 同时启动后端 (:4000) 与前端 (:5173) |
| `npm run test:e2e` | 端到端联调测试（42 项） |
| `node server/scripts/smoke.mjs` | 后端冒烟测试（26 项） |
| `npm run build` | 构建前端生产包 |
| `node server/scripts/seed.mjs --reset` | 重置并重新生成演示数据 |

---

## 平台能力

### 1. 四类元数据

```
模型 Model    ── 一张业务表的元描述（名称、图标、业务域、导航顺序）
属性 Field    ── 一列的定义（9 种类型 + 必填/唯一/可搜索/引用）
服务 Service  ── 沙箱中执行的业务逻辑，或编码规则
视图 View     ── 页面怎么长（list / form / detail）
```

**属性类型**：`string` `text` `number` `integer` `boolean` `date` `datetime` `enum` `relation`

### 2. 动态 API（解释型，非代码生成）

所有请求走同一个通用网关，由元模型在**请求到来时**解释执行：

```
GET    /api/data/:model          ?page=&pageSize=&sort=&dir=&q=
                                 &field=value&field__gt=&field__in=&field__like=
POST   /api/data/:model
GET    /api/data/:model/:id
PATCH  /api/data/:model/:id
DELETE /api/data/:model/:id
```

- 参数化 SQL，天然防注入
- 引用字段自动批量展开显示名（避免 N+1）
- 删除前检查引用完整性

### 3. 动态路由（元模型驱动）

前端启动时拉取 `GET /api/meta/bootstrap`，得到一份**路由蓝图**：

```json
{
  "nav":   [{ "modelKey": "materials", "label": "物料", "path": "/app/materials" }],
  "routes":[{ "path": "/app/materials", "page": "list", "modelKey": "materials" }],
  "models":{ "materials": { "fields": [...], "views": {...}, "services": [...] } }
}
```

`main.jsx` 把蓝图翻译成 React Router 的路由对象，用 `React.lazy` 按页面类型分块加载。
**前端代码里没有任何 `/app/materials` 这样的硬编码路径。**

### 4. 动态视图渲染

`ViewRenderer` 按属性类型自动选择控件：

| 类型 | 列表中的呈现 | 表单中的控件 |
|---|---|---|
| string / text | 文本（编码类用等宽字） | input / textarea |
| number / integer | 右对齐等宽数字 | number input |
| date / datetime | 等宽日期 | date / datetime-local |
| enum | 铜色徽章 | select |
| relation | 可点击的引用名 | **联动选择器**（候选来自 refModel） |
| boolean | 是 / 否 徽章 | checkbox |

### 5. 服务沙箱与编码规则

服务是一段 JavaScript 函数体，在 `vm` 隔离环境中执行，只能通过受控的 `ctx` 访问数据：

```js
// 示例：新建物料并自动编码
const code = ctx.input.material_code || ctx.code('rule_material', {}).code;
const rec  = ctx.create('materials', { ...ctx.input, material_code: code });
return rec;
```

`ctx` 提供：`model / input / log / query / get / create / update / remove / code / count`

**编码规则**保证编码唯一且有序：
`前缀 + 日期段 + 流水号`，如 `MAT-202611-0001`。
并发安全靠 SQLite 事务 + 唯一主键 `(rule_key, period_key)` 保证 —— 测试中 20 个并发请求拿到了 20 个不重复编码。

---

## 演示：紧固件生产车间管理系统

在 Forge 上铸出的第一个业务系统：

| 模型 | 说明 | 示例数据 |
|---|---|---|
| 物料 `materials` | 原材料与标准件 | 10 条，编码 `MAT-202611-0001` |
| 产品 `products` | 对外销售型号 | 3 条，编码 `PDS-202611-0001` |
| BOM 明细 `bom_items` | 产品用料关系 | 9 条 |
| 工单 `work_orders` | 车间生产任务 | 5 条，工单号 `WO-20261128-001` |
| 供应商 `suppliers` | 物料来源 | 4 条 |

内置服务：
- `material_shortage` —— 扫描库存低于安全库存的物料
- `bom_of_product` —— 展开产品 BOM 并计算单件材料成本
- `issue_work_order` —— 校验产品存在 → 自动取号 → 落库
- `advance_work_order` —— 推进工单进度，自动切换状态

---

## 技术栈

| 层 | 选型 | 理由 |
|---|---|---|
| 运行时 | Node.js 24 | 与课程建议一致 |
| HTTP | Express 4 | 稳定、路由灵活 |
| 存储 | **`node:sqlite`（内置）** | **零原生依赖**，`npm install` 无需编译 |
| 前端 | React 18 + Vite | 快、组件化 |
| 路由 | React Router 6 | 支持运行时构造路由表 |
| 样式 | 手写 CSS | 不引入 UI 库，保留完整设计控制权 |

> **关于 `node:sqlite`**：最初选 `better-sqlite3`，但在 Node 24 上无预编译二进制，
> `node-gyp` 编译失败。改用 Node 22+ 内置的 `node:sqlite`，代价是一层适配
> （`server/src/db.js`），收益是**任何装了 Node 的电脑都能直接跑起来**。

---

## 目录结构

```
Forge/
├── server/
│   ├── src/
│   │   ├── db.js                  # SQLite 适配层 + 元数据表
│   │   ├── index.js               # 应用入口
│   │   ├── meta/
│   │   │   ├── types.js           # 属性类型系统 + 校验
│   │   │   └── repository.js      # 元模型仓库 + 物理表管理
│   │   ├── engine/
│   │   │   ├── dataEngine.js      # ★ 动态数据引擎（拼 SQL、校验、展开引用）
│   │   │   ├── serviceEngine.js   # ★ 服务沙箱 + 编码规则
│   │   │   ├── blueprint.js       # ★ 路由蓝图 + OpenAPI 生成
│   │   │   └── watchdog.js        # 脚本卡死检测与熔断
│   │   └── routes/                # HTTP 层
│   └── scripts/
│       ├── seed.mjs               # 演示数据
│       └── smoke.mjs              # 冒烟测试
├── web/
│   └── src/
│       ├── main.jsx               # ★ 动态路由挂载
│       ├── meta.jsx               # 蓝图上下文
│       ├── render/
│       │   └── ViewRenderer.jsx   # ★ 视图渲染器
│       └── pages/
│           └── Studio.jsx         # ★ 建模器
├── docs/
│   ├── 01-项目开发文档.md
│   ├── 02-项目开发过程文档.md
│   └── design/DESIGN_DIRECTION.md
└── scripts/
    ├── dev.mjs
    └── e2e.mjs
```

---

## 测试

```bash
node server/scripts/smoke.mjs   # 26 项：引擎层单元测试
node scripts/e2e.mjs            # 42 项：端到端联调
```

e2e 覆盖：元模型 → 蓝图 → 动态 API → 服务 → 编码规则 → **运行时热新增模型并验证立即生效** → 前端可访问。

---

## 设计

界面遵循一份显式的设计文档（[docs/design/DESIGN_DIRECTION.md](docs/design/DESIGN_DIRECTION.md)）：
冷灰工程图纸底、黄铜作为唯一强调色、宋体/黑体/等宽三字体分工。
**签名元素**是建模器的「双栏对照」—— 左边是元模型定义，右边是它即时铸出的界面。

---

## 许可

MIT
