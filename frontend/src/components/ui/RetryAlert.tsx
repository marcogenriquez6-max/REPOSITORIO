import { getErrorMessage } from '../../api/errors';
import Alert from './Alert';

interface Props {
  title: string;
  error: unknown;
  onRetry: () => void;
  isRetrying?: boolean;
}

export default function RetryAlert({ title, error, onRetry, isRetrying = false }: Props) {
  return (
    <Alert tone="error" title={title}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="min-w-0 flex-1">{getErrorMessage(error)}</p>
        <button type="button" onClick={onRetry} disabled={isRetrying} className="btn-secondary !px-3 !py-1.5 text-xs disabled:cursor-wait disabled:opacity-60">
          {isRetrying ? 'Reintentando…' : 'Reintentar'}
        </button>
      </div>
    </Alert>
  );
}
