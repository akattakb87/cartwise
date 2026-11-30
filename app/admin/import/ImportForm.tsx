'use client';

import { useActionState } from 'react';
import type { ImportState } from './actions';

export default function ImportForm({ action, placeholder, button }: {
  action: (prev: ImportState, form: FormData) => Promise<ImportState>;
  placeholder: string;
  button: string;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <form action={formAction} className="stack">
      <textarea name="csv" required placeholder={placeholder} spellCheck={false}
        style={{ minHeight: 180, fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 13 }} />
      <div><button type="submit" disabled={pending}>{pending ? 'Importing…' : button}</button></div>
      {state && (
        <div className={`notice ${state.ok ? 'ok' : 'err'}`}>
          {state.message}
          {state.errors.length > 0 && <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>{state.errors.slice(0, 40).map((e, i) => <li key={i}>{e}</li>)}</ul>}
          {state.errors.length > 40 && <div>…and {state.errors.length - 40} more.</div>}
        </div>
      )}
    </form>
  );
}
