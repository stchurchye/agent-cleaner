type QuickAction = {
  title: string;
  description: string;
  buttonLabel: string;
  tone: 'green' | 'purple' | 'orange';
  onClick: () => void;
};

type Props = {
  actions: QuickAction[];
};

export function ActionDock({ actions }: Props) {
  return (
    <section className="action-dock" aria-label="主动添加入口">
      {actions.map((action) => (
        <div className={`action-tile action-${action.tone}`} key={action.title}>
          <div>
            <strong>{action.title}</strong>
            <p>{action.description}</p>
          </div>
          <button className="command-button" type="button" onClick={action.onClick}>
            {action.buttonLabel}
          </button>
        </div>
      ))}
    </section>
  );
}
