import { useParams } from 'react-router-dom';
import { FormView } from '../render/ViewRenderer.jsx';

export default function ModelForm({ schema }) {
  const { id } = useParams();
  const view = schema.views?.form;
  return <FormView schema={schema} view={view} mode={id ? 'edit' : 'create'} />;
}
