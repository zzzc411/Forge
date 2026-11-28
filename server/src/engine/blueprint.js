/**
 * 路由蓝图（Route Blueprint）构建器。
 *
 * 前端不硬编码任何业务路由，启动时调用 /api/meta/bootstrap 拿到这份蓝图，
 * 然后用 React.lazy 动态挂载。模型增删改名后刷新即生效。
 *
 * 蓝图结构：
 * {
 *   version, app: { name, tagline, domain },
 *   nav: [ { modelKey, label, icon, path, order, group } ],
 *   models: { [key]: ModelSchema },   // 含 fields、views、permissions、serviceList
 *   routes: [ { path, page, modelKey, view } ],
 * }
 */
import { getMetaGraph } from '../meta/repository.js';
import { FIELD_TYPE_LIST, VIEW_KINDS } from '../meta/types.js';

export function buildBootstrap() {
  const graph = getMetaGraph({ force: true });
  const models = {};
  const nav = [];
  const routes = [];

  for (const key of graph.order) {
    const m = graph.models[key];
    const schema = {
      key: m.key,
      label: m.label,
      pluralLabel: m.pluralLabel,
      icon: m.icon,
      description: m.description,
      domain: m.domain,
      navOrder: m.navOrder,
      isSystem: m.isSystem,
      sequencer: m.sequencer,
      fields: m.businessFields.map((f) => ({
        key: f.key,
        label: f.label,
        type: f.type,
        required: f.required,
        unique: f.unique,
        searchable: f.searchable,
        listable: f.listable,
        defaultValue: f.defaultValue,
        options: f.options,
        refModel: f.refModel,
        refDisplay: f.refDisplay,
        helpText: f.helpText,
        order: f.order,
      })),
      systemFields: m.fields
        .filter((f) => f.system)
        .map((f) => ({ key: f.key, label: f.label, type: f.type })),
      views: Object.fromEntries(
        VIEW_KINDS.map((k) => [k, m.views[k] ? { ...m.views[k] } : null])
      ),
      services: m.services.map((s) => ({
        key: s.key,
        label: s.label,
        kind: s.kind,
        method: s.method,
        params: s.params,
      })),
    };
    models[key] = schema;

    nav.push({
      modelKey: m.key,
      label: m.pluralLabel,
      icon: m.icon,
      path: `/app/${m.key}`,
      order: m.navOrder,
      group: m.domain,
    });

    // 动态路由：列表 / 新建 / 详情
    routes.push({ path: `/app/${m.key}`, page: 'list', modelKey: m.key, view: `${m.key}.list` });
    routes.push({ path: `/app/${m.key}/new`, page: 'form', modelKey: m.key, view: `${m.key}.form` });
    routes.push({ path: `/app/${m.key}/:id`, page: 'detail', modelKey: m.key, view: `${m.key}.detail` });
    routes.push({ path: `/app/${m.key}/:id/edit`, page: 'form', modelKey: m.key, view: `${m.key}.form` });
  }

  nav.sort((a, b) => a.order - b.order || a.label.localeCompare(b.label));

  return {
    version: graph.version,
    generatedAt: new Date().toISOString(),
    app: {
      name: 'Forge',
      tagline: '模型驱动的低代码平台',
      domain: 'fastener',
      domainLabel: '紧固件生产车间',
    },
    fieldTypes: FIELD_TYPE_LIST,
    viewKinds: VIEW_KINDS,
    nav,
    models,
    routes,
    stats: { modelCount: graph.order.length, routeCount: routes.length },
  };
}

/**
 * 运行时生成 OpenAPI 3.1 文档。
 * 这是「动态生成 API」的可验证证据：打开 /api/meta/_openapi.json 就能看到
 * 每个模型的 CRUD 路径与 Schema 都是根据元模型现算出来的。
 */
export function buildOpenApi() {
  const graph = getMetaGraph({ force: true });
  const paths = {};
  const schemas = {};

  for (const key of graph.order) {
    const m = graph.models[key];
    const tag = m.pluralLabel;

    const props = { id: { type: 'string' } };
    const required = [];
    for (const f of m.businessFields) {
      props[f.key] = fieldSchema(f);
      if (f.required) required.push(f.key);
    }
    props.created_at = { type: 'string', format: 'date-time' };
    props.updated_at = { type: 'string', format: 'date-time' };

    schemas[m.label] = {
      type: 'object',
      description: m.description || `由元模型 ${m.key} 铸造出的数据结构`,
      properties: props,
      required,
    };

    paths[`/api/data/${key}`] = {
      get: {
        tags: [tag],
        summary: `查询${m.pluralLabel}`,
        parameters: [
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'pageSize', in: 'query', schema: { type: 'integer', default: 20 } },
          { name: 'sort', in: 'query', schema: { type: 'string' } },
          { name: 'dir', in: 'query', schema: { type: 'string', enum: ['asc', 'desc'] } },
          { name: 'q', in: 'query', schema: { type: 'string' } },
          ...m.businessFields
            .filter((f) => f.searchable)
            .map((f) => ({ name: f.key, in: 'query', schema: { type: 'string' } })),
        ],
        responses: {
          200: {
            description: '列表',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    items: { type: 'array', items: { $ref: `#/components/schemas/${m.label}` } },
                    total: { type: 'integer' },
                    page: { type: 'integer' },
                    pageSize: { type: 'integer' },
                    pages: { type: 'integer' },
                  },
                },
              },
            },
          },
        },
      },
      post: {
        tags: [tag],
        summary: `新建${m.label}`,
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: `#/components/schemas/${m.label}` } } },
        },
        responses: { 201: { description: '已创建' }, 422: { description: '校验失败' } },
      },
    };

    paths[`/api/data/${key}/{id}`] = {
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      get: { tags: [tag], summary: `读取${m.label}详情`, responses: { 200: { description: 'OK' } } },
      patch: { tags: [tag], summary: `更新${m.label}`, responses: { 200: { description: 'OK' } } },
      delete: { tags: [tag], summary: `删除${m.label}`, responses: { 200: { description: 'OK' } } },
    };

    for (const s of m.services) {
      const p = s.path || `/api/services/${s.key}`;
      paths[p] = {
        [s.method.toLowerCase()]: {
          tags: [tag],
          summary: s.label,
          description: `服务 \`${s.key}\`，由开发者定义于模型 ${m.key}`,
          responses: { 200: { description: 'OK' } },
        },
      };
    }
  }

  return {
    openapi: '3.1.0',
    info: {
      title: 'Forge Runtime API',
      version: '1.0.0',
      description:
        '本文件由 Forge 平台在请求时根据元模型**即时生成**，不是手写、不是构建产物。' +
        '元模型改变后刷新本页即可看到新的 API。',
    },
    servers: [{ url: 'http://localhost:4000' }],
    tags: graph.order.map((k) => ({ name: graph.models[k].pluralLabel })),
    paths,
    components: { schemas },
  };
}

function fieldSchema(f) {
  switch (f.type) {
    case 'number':
      return { type: 'number' };
    case 'integer':
      return { type: 'integer' };
    case 'boolean':
      return { type: 'boolean' };
    case 'date':
      return { type: 'string', format: 'date' };
    case 'datetime':
      return { type: 'string', format: 'date-time' };
    case 'enum':
      return {
        type: 'string',
        enum: f.options.map((o) => (typeof o === 'string' ? o : o.value)),
        description: f.label,
      };
    case 'relation':
      return { type: 'string', description: `引用 ${f.refModel}`, 'x-ref-model': f.refModel };
    default:
      return { type: 'string' };
  }
}
