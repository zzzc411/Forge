import { useMeta } from '../meta.jsx';
import { ListView } from '../render/ViewRenderer.jsx';

export default function ModelList({ schema }) {
  const { blueprint } = useMeta();
  const view = schema.views?.list ?? blueprint.models[schema.key].views.list;
  return <ListView schema={schema} view={view} />;
}
