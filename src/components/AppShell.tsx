import type { ReactNode } from 'react';
import type { RouteKey } from '../types/navigation';

type NavItem = {
  key: RouteKey;
  label: string;
  count: number;
};

type Props = {
  activeRoute: RouteKey;
  navItems: NavItem[];
  onNavigate: (route: RouteKey) => void;
  children: ReactNode;
};

export function AppShell({ activeRoute, navItems, onNavigate, children }: Props) {
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-kicker">本地作战台</div>
          <h1>Skill / 项目管理台</h1>
          <p>扫描本地项目与技能，用 Claude Code 生成轻量理解卡片，并快速进入工作现场。</p>
        </div>

        <nav className="nav-list" aria-label="主导航">
          {navItems.map((item) => (
            <button
              key={item.key}
              className={`nav-button ${activeRoute === item.key ? 'active' : ''}`}
              type="button"
              onClick={() => onNavigate(item.key)}
            >
              <span>{item.label}</span>
              <span className="nav-count mono">{item.count.toString().padStart(2, '0')}</span>
            </button>
          ))}
        </nav>
      </aside>
      {children}
    </div>
  );
}
