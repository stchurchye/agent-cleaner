import type { SkillCardData } from '../types/skill';

type Target = { source: string; root: string };

type Props = {
  skill: SkillCardData | null;
  targets: Target[];
  onClose: () => void;
  onCopy: (destRoot: string) => void;
};

const sourceLabels: Record<string, string> = {
  claude: 'Claude',
  hermes: 'Hermes',
  codex: 'Codex',
};

export function SkillCopyDialog({ skill, targets, onClose, onCopy }: Props) {
  if (!skill) return null;

  return (
    <div className="dialog-backdrop" role="presentation" onClick={onClose}>
      <section className="dialog-panel" role="dialog" aria-modal="true" aria-labelledby="skill-copy-title" onClick={(event) => event.stopPropagation()}>
        <header className="dialog-header">
          <div>
            <p className="brand-kicker">复制技能</p>
            <h3 id="skill-copy-title">复制「{skill.name}」到…</h3>
            <p>选择目标来源，会把整个技能目录复制过去。目标已存在同名技能时会报错，不会覆盖。</p>
          </div>
          <button className="dialog-close" type="button" onClick={onClose} aria-label="关闭弹窗">×</button>
        </header>

        <div className="copy-target-list">
          {targets.length === 0 ? (
            <p className="copy-empty">没有其他可复制的目标来源。请在设置里添加更多技能扫描目录。</p>
          ) : (
            targets.map((target) => (
              <button
                key={target.root}
                type="button"
                className="command-button copy-target-button"
                onClick={() => onCopy(target.root)}
              >
                <span className="copy-target-source">{sourceLabels[target.source] ?? target.source}</span>
                <span className="copy-target-root mono">{target.root}</span>
              </button>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
