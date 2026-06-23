import type { ReactNode } from 'react';

type Props = {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
};

export function HudPanel({ title, subtitle, action, children, className = '' }: Props) {
  return (
    <section className={`hud-panel ${className}`}>
      <header className="hud-panel-header">
        <div>
          <h3 className="hud-title">{title}</h3>
          {subtitle ? <p className="hud-subtitle">{subtitle}</p> : null}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}
