import { useMemo } from 'react';
import type { SkillCardData } from '../types/skill';
import { SKILL_CATEGORIES, SKILL_CATEGORY_ORDER, skillCategoryLabel } from '../types/skillCategories';
import { EmptyState } from '../components/EmptyState';
import { SkillCard } from '../components/SkillCard';

type Props = {
  skills: SkillCardData[];
  scanMessage: string;
  translatingIds: Set<string>;
  filter: string;
  onFilterChange: (key: string) => void;
  onRefresh: () => void;
  onLaunchSkill: (skill: SkillCardData, mode: 'claude' | 'codex') => void;
};

export function SkillsLibraryPage({
  skills,
  scanMessage,
  translatingIds,
  filter,
  onFilterChange,
  onRefresh,
  onLaunchSkill,
}: Props) {
  const counts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const skill of skills) {
      const key = skill.category ?? 'other';
      map[key] = (map[key] ?? 0) + 1;
    }
    return map;
  }, [skills]);

  const grouped = useMemo(() => {
    const groups: Record<string, SkillCardData[]> = {};
    for (const skill of skills) {
      const key = (skill.category ?? 'other');
      (groups[key] ??= []).push(skill);
    }
    return groups;
  }, [skills]);

  if (skills.length === 0) {
    return <EmptyState title="暂无 Skills" description="扫描 Claude/Hermes skill roots 后会显示技能卡片。" />;
  }

  const visibleOrders = filter === 'all' ? SKILL_CATEGORY_ORDER : [filter];

  return (
    <div className="side-stack">
      <div className="scan-status-line">
        <span>{scanMessage}</span>
        <button type="button" className="command-button command-secondary" onClick={onRefresh}>重新扫描技能</button>
      </div>

      <div className="category-filter-row">
        <button
          type="button"
          className={`category-chip ${filter === 'all' ? 'active' : ''}`}
          onClick={() => onFilterChange('all')}
        >
          全部 <span className="category-chip-count">{skills.length}</span>
        </button>
        {SKILL_CATEGORIES.map((cat) => {
          const count = counts[cat.key] ?? 0;
          if (count === 0) return null;
          return (
            <button
              key={cat.key}
              type="button"
              className={`category-chip ${filter === cat.key ? 'active' : ''}`}
              onClick={() => onFilterChange(cat.key)}
            >
              {cat.label} <span className="category-chip-count">{count}</span>
            </button>
          );
        })}
      </div>

      {visibleOrders.map((key) => {
        const list = grouped[key];
        if (!list || list.length === 0) return null;
        return (
          <section key={key} className="skill-group">
            <header className="skill-group-header">
              <h3>{skillCategoryLabel(key)}</h3>
              <span className="skill-group-count mono">{list.length.toString().padStart(2, '0')}</span>
            </header>
            <div className="card-grid">
              {list.map((skill) => (
                <SkillCard
                  key={skill.id}
                  skill={skill}
                  translating={translatingIds.has(skill.id)}
                  onLaunch={(mode) => onLaunchSkill(skill, mode)}
                />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
