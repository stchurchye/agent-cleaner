import type { ProjectCardData } from '../types/project';
import { AnalysisStatusBadge } from './AnalysisStatusBadge';
import { HudPanel } from './HudPanel';

type Props = {
  project: ProjectCardData;
  onSelect?: () => void;
  onOpenProject?: (mode: 'claude' | 'codex') => void;
  onRunStartup?: () => void;
  onOpenFolder?: () => void;
  onRemove?: () => void;
};

function isInteractiveTarget(target: EventTarget | null) {
  return target instanceof Element && Boolean(target.closest('button, input, textarea, select, a'));
}

export function ProjectCard({ project, onSelect, onOpenProject, onRunStartup, onOpenFolder, onRemove }: Props) {
  return (
    <article
      className="project-card-button"
      onClick={(event) => {
        if (!isInteractiveTarget(event.target)) {
          onSelect?.();
        }
      }}
      tabIndex={0}
      onKeyDown={(event) => {
        if (isInteractiveTarget(event.target)) return;
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onSelect?.();
        }
      }}
    >
      <HudPanel
        className="project-card-panel"
        title={project.name}
        subtitle={project.detectedType}
        action={<AnalysisStatusBadge status={project.analysisStatus} />}
      >
        <div className="path-line mono">{project.path}</div>
        <p className="project-summary compact-summary">{project.summaryOneLine}</p>

        <div className="chip-row compact-chip-row">
          {project.techStack.slice(0, 5).map((item) => (
            <span className="tech-chip" key={item}>{item}</span>
          ))}
          <span className="meta-chip">{project.isGitRepo ? 'Git' : '未 Git'}</span>
        </div>

        <div className="project-actions command-strip command-strip-compact">
          <div className="project-actions-group">
            <button type="button" className="command-button command-secondary" onClick={onOpenFolder}>文件夹</button>
            {project.startupGuess.confidence !== 'low' && onRunStartup ? (
              <button
                type="button"
                className="command-button command-secondary"
                onClick={onRunStartup}
                title={project.startupGuess.command}
              >
                启动
              </button>
            ) : null}
            <button type="button" className="command-button command-danger" onClick={onRemove}>移除</button>
          </div>
          <div className="project-actions-group">
            <button type="button" className="command-button command-primary project-launch-button" onClick={() => onOpenProject?.('claude')}>Claude</button>
            <button type="button" className="command-button command-primary project-launch-button" onClick={() => onOpenProject?.('codex')}>Codex</button>
          </div>
        </div>
      </HudPanel>
    </article>
  );
}
