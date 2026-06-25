import type { SkillCardData } from '../types/skill';
import { skillCategoryLabel } from '../types/skillCategories';
import { HudPanel } from './HudPanel';

type Props = {
  skill: SkillCardData;
  translating?: boolean;
  onLaunch: () => void;
  onCopy: () => void;
};

const sourceLabels: Record<SkillCardData['source'], string> = {
  claude: 'Claude',
  hermes: 'Hermes',
  codex: 'Codex',
};

export function SkillCard({ skill, translating, onLaunch, onCopy }: Props) {
  const categoryLabel = skillCategoryLabel(skill.category);

  return (
    <HudPanel
      title={skill.name}
      subtitle={`${sourceLabels[skill.source]} / ${categoryLabel}${translating ? ' · 汉化中…' : ''}`}
      action={
        <button type="button" className="command-button command-primary skill-launch-button" onClick={onLaunch}>
          启用
        </button>
      }
    >
      <div className="skill-card-body">
        <p className="skill-description">{skill.description}</p>
        <button type="button" className="skill-copy-link" onClick={onCopy}>复制</button>
      </div>
    </HudPanel>
  );
}
