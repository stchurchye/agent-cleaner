type Props = {
  title: string;
  description: string;
};

export function EmptyState({ title, description }: Props) {
  return (
    <div className="empty-state">
      <div>
        <p className="brand-kicker">暂无信号</p>
        <h3>{title}</h3>
        <p>{description}</p>
      </div>
    </div>
  );
}
