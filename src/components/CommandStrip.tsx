type CommandAction = {
  label: string;
  onClick?: () => void;
  tone?: 'primary' | 'secondary' | 'danger';
};

type Props = {
  actions: CommandAction[];
  compact?: boolean;
};

export function CommandStrip({ actions, compact = false }: Props) {
  return (
    <div className={`command-strip ${compact ? 'command-strip-compact' : ''}`}>
      {actions.map((action) => (
        <button
          key={action.label}
          className={`command-button command-${action.tone ?? 'secondary'}`}
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            action.onClick?.();
          }}
        >
          {action.label}
        </button>
      ))}
    </div>
  );
}
