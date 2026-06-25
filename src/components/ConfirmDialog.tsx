import { useEffect } from 'react';

export type DialogState = {
  kind: 'confirm' | 'alert';
  title: string;
  message: string;
  resolve: (value: boolean) => void;
};

type Props = {
  state: DialogState | null;
  onClose: (value: boolean) => void;
};

export function ConfirmDialog({ state, onClose }: Props) {
  useEffect(() => {
    if (!state) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose(state.kind === 'confirm' ? false : true);
      if (event.key === 'Enter') onClose(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [state, onClose]);

  if (!state) return null;

  return (
    <div className="dialog-backdrop" role="presentation" onClick={() => onClose(state.kind === 'confirm' ? false : true)}>
      <section className="dialog-panel confirm-dialog" role="alertdialog" aria-modal="true" onClick={(event) => event.stopPropagation()}>
        <header className="dialog-header">
          <div>
            <p className="brand-kicker">{state.kind === 'confirm' ? '请确认' : '提示'}</p>
            <h3>{state.title}</h3>
          </div>
        </header>
        <p className="confirm-message">{state.message}</p>
        <footer className="dialog-actions">
          {state.kind === 'confirm' ? (
            <button className="command-button command-secondary" type="button" onClick={() => onClose(false)}>取消</button>
          ) : null}
          <button className="command-button command-primary" type="button" onClick={() => onClose(true)}>
            {state.kind === 'confirm' ? '确定' : '知道了'}
          </button>
        </footer>
      </section>
    </div>
  );
}
