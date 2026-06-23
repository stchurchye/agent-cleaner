import type { SkillCardData } from '../types/skill';
import { skillCategoryLabel } from '../types/skillCategories';
import { CommandStrip } from './CommandStrip';
import { HudPanel } from './HudPanel';

type Props = {
  skill: SkillCardData;
  translating?: boolean;
  onLaunch: (mode: 'claude' | 'codex') => void;
};

const sourceLabels: Record<SkillCardData['source'], string> = {
  claude: 'Claude',
  hermes: 'Hermes',
  codex: 'Codex',
};

export function SkillCard({ skill, translating, onLaunch }: Props) {
  const categoryLabel = skillCategoryLabel(skill.category);

  return (
    <HudPanel
      title={skill.name}
      subtitle={`${sourceLabels[skill.source]} / ${categoryLabel}${translating ? ' · 汉化中…' : ''}`}
    >
      <div className="skill-card-body">
        <p className="skill-description">{skill.description}</p>

        <CommandStrip actions={[
          { label: 'Claude', onClick: () => onLaunch('claude'), tone: 'primary' },
          { label: 'Codex', onClick: () => onLaunch('codex'), tone: 'primary' },
        ]} />
      </div>
    </HudPanel>
  );
}
