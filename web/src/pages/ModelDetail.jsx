import { DetailView } from '../render/ViewRenderer.jsx';

export default function ModelDetail({ schema }) {
  const view = schema.views?.detail;
  return <DetailView schema={schema} view={view} />;
}
