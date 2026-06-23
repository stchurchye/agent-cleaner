import type { ProjectCardData } from '../types/project';
import type { ActivityLine } from '../types/activity';
import { AnalysisStatusBadge } from './AnalysisStatusBadge';
import { CommandStrip } from './CommandStrip';
import { HudPanel } from './HudPanel';

type Props = {
  project: ProjectCardData;
  selected?: boolean;
  activityLines?: ActivityLine[];
  onSelect?: () => void;
  onOpenProject?: (mode: 'claude' | 'codex') => void;
  onOpenFolder?: () => void;
  onRemove?: () => void;
};

function isInteractiveTarget(target: EventTarget | null) {
  return target instanceof Element && Boolean(target.closest('button, input, textarea, select, a'));
}

export function ProjectCard({ project, selected = false, activityLines, onSelect, onOpenProject, onOpenFolder, onRemove }: Props) {
  return (
    <article
      className={`project-card-button ${selected ? 'expanded' : ''}`}
      onClick={(event) => {
        if (!isInteractiveTarget(event.target)) {
          onSelect?.();
        }
      }}
      aria-selected={selected}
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
        className={`project-card-panel ${selected ? 'selected-panel' : ''}`}
        title={project.name}
        subtitle={project.detectedType}
        action={<AnalysisStatusBadge status={project.analysisStatus} />}
      >
        <div className="path-line mono">{project.path}</div>
        <p className="project-summary compact-summary">{project.summaryOneLine}</p>

        <div className="compact-startup">
          <span>启动</span>
          <code>{project.startupGuess.command}</code>
        </div>

        <div className="chip-row compact-chip-row">
          {project.techStack.slice(0, 5).map((item) => (
            <span className="tech-chip" key={item}>{item}</span>
          ))}
          <span className="meta-chip">{project.isGitRepo ? 'Git' : '未 Git'}</span>
        </div>

        {selected ? (
          <div className="card-expanded-section">
            <div className="detail-list">
              <div className="detail-row">
                <strong>项目用途</strong>
                <span>{project.purpose}</span>
              </div>
              <div className="detail-row">
                <strong>关键目录</strong>
                <span className="key-dir-list">
                  {project.keyDirectories.map((dir) => (
                    <span className="key-dir-item" key={dir.path}>
                      <code>{dir.path}</code> <em>{dir.reason}</em>
                    </span>
                  ))}
                </span>
              </div>
            </div>

            {activityLines && activityLines.length > 0 ? (
              <div className="card-activity">
                <strong>处理过程</strong>
                <div className="console-lines">
                  {activityLines.map((line, index) => (
                    <div className="console-line" key={index}>
                      <span className="console-time mono">{line.time}</span>
                      <span>{line.message}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        <CommandStrip
          compact
          actions={[
            { label: 'Claude', onClick: () => onOpenProject?.('claude'), tone: 'primary' },
            { label: 'Codex', onClick: () => onOpenProject?.('codex'), tone: 'primary' },
            { label: '文件夹', onClick: onOpenFolder, tone: 'secondary' },
            { label: '移除', onClick: onRemove, tone: 'danger' },
          ]}
        />
      </HudPanel>
    </article>
  );
}
