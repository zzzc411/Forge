# Forge 统一语言（Ubiquitous Language）

> 本文件是项目的**唯一术语来源**。代码中的变量名、函数名、文件名、文档标题与 PPT 标题
> 都必须使用这里的词汇。当同一个概念出现多种叫法时，以本文件为准。

---

## 一、核心概念

| 中文 | 英文（代码中使用的标识符） | 定义 |
|---|---|---|
| 元模型 | `MetaModel` | 描述「业务数据长什么样」的数据。是 Forge 的核心输入，分四类：模型、属性、服务、视图。 |
| 模型 | `Model` | 一张业务表的元描述。包含 `key`、`label`、`pluralLabel`、`icon`、字段集合。模型是**被铸造出来的**东西。 |
| 属性 | `Field` | 模型上的一列。包含类型、校验、是否必填、是否唯一、是否可搜索、引用目标等。 |
| 服务 | `Service` | 挂在模型上的一段可在沙箱中执行的逻辑，或一个平台内建能力（如编码生成）。 |
| 视图 | `View` | 声明「某个模型的某个页面长什么样」。分 `list`、`form`、`detail` 三种 kind。 |
| 铸造 | `Forge` | 由元模型**即时**产出 API、路由、页面与导航的整个过程。突出「模具 → 铸件」的隐喻。 |
| 铸造引擎 | `forgeEngine` | 后端核心：读元模型 → 生成 SQL → 执行 → 返回。请求到来时即时工作，不预生成文件。 |
| 路由蓝图 | `RouteBlueprint` | 前端启动时从 `/api/meta/bootstrap` 取回的一份数据结构，包含导航树、模型清单、视图定义。前端据此**动态挂载路由**。 |
| 建模器 | `Studio` | 平台内建的可视化建模界面（`/studio`），供开发者增删改模型、属性、服务、视图。 |
| 运行时应用 | `Runtime App` | 由元模型铸造出来的业务系统页面，挂在 `/app/:modelKey/**` 下。 |
| 业务域 | `Domain` | 一组相关模型构成的一个业务系统。本项目的业务域是「紧固件生产车间」。 |

## 二、关键区分（容易混淆，务必遵守）

| 说法 | 不是 | 是 |
|---|---|---|
| **铸造** | 不是「代码生成」（不落地 .js 文件） | 是**运行期解释** + 元数据驱动的动态挂载 |
| **模型** | 不是前端组件或 TypeScript 类型 | 是一行元数据记录，存在 `forge_meta_model` 表中 |
| **视图** | 不是 React 组件文件 | 是一段 JSON 声明，由 `ViewRenderer` 在运行期解释 |
| **服务** | 不是微服务、不是进程 | 是一段受限 JavaScript 函数体，在 `vm` 沙箱中执行 |
| **属性** | 不是「字段的中文名」 | 是完整的列定义（类型 + 约束 + 展示 + 引用） |

## 三、命名约定

- 模型 `key`：小写蛇形，复数，如 `materials`、`products`、`bom_items`。
- 属性 `key`：小写下划线驼峰统一用**下划线**，如 `material_code`、`qty_per_unit`。
- 视图 `key`：`{modelKey}.{kind}` 或 `{modelKey}.{kind}.{variant}`，如 `materials.list`、`workers.detail`。
- 服务 `key`：动词短语，如 `generate_code`、`check_stock`。
- 数据表：`forge_data_{modelKey}`，元数据表：`forge_meta_{kind}`。

## 四、系统级标识

- 平台：**Forge**
- 建模器：**Forge Studio**（路径 `/studio`）
- 铸造引擎：**Forge Runtime**（路径 `/api/*`）
- 业务系统：**Forge Apps**（路径 `/app/*`）
- 本项目业务域示范：**紧固件生产车间管理系统**（`domain: fastener`）
