import { useEffect, useRef, useState } from 'react';
import { getCurrentWebview } from '@tauri-apps/api/webview';
import type { ProjectCardData } from '../types/project';
import type { SkillCardData } from '../types/skill';
import { PathPickerInput } from './PathPickerInput';

type Props = {
  skill: SkillCardData | null;
  projects: ProjectCardData[];
  onClose: () => void;
  onLaunchExisting: (project: ProjectCardData, mode: 'claude' | 'codex', message: string) => void;
  onCreateAndLaunch: (parent: string, folderName: string, mode: 'claude' | 'codex', message: string) => void;
};

const defaultParent = '/Users/hongpengwang/Workspace';

type Tab = 'existing' | 'new';
type Tool = 'claude' | 'codex';

function isSafeFolderName(value: string) {
  const trimmed = value.trim();
  return Boolean(trimmed) && trimmed !== '.' && trimmed !== '..' && !trimmed.includes('/') && !trimmed.includes('\\');
}

export function SkillLaunchDialog({ skill, projects, onClose, onLaunchExisting, onCreateAndLaunch }: Props) {
  const [tab, setTab] = useState<Tab>('existing');
  const [tool, setTool] = useState<Tool>('claude');
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [parent, setParent] = useState(defaultParent);
  const [folderName, setFolderName] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!skill) return;
    setError('');
    setTab('existing');
    setTool('claude');
    setSelectedProjectId(projects[0]?.id ?? '');
    setParent(defaultParent);
    setFolderName('');
    // 预填技能名作为触发意图，用户可在此后粘贴素材
    setMessage(skill.name);
  }, [skill, projects]);

  // 对话框打开时，监听文件拖放：把文件名+路径插入消息框
  useEffect(() => {
    if (!skill) return;
    let unlisten: (() => void) | undefined;
    let cancelled = false;

    (async () => {
      const unlistenFn = await getCurrentWebview().onDragDropEvent((event) => {
        if (event.payload.type !== 'drop') return;
        const paths: string[] = (event.payload as { paths?: string[] }).paths ?? [];
        if (paths.length === 0) return;
        const refs = paths
          .map((p) => {
            const name = p.split('/').filter(Boolean).pop() || p;
            return `[${name}](${p})`;
          })
          .join('\n');
        setMessage((prev) => {
          const sep = prev.length === 0 || prev.endsWith('\n') ? '' : '\n';
          return `${prev}${sep}${refs}\n`;
        });
      });
      if (cancelled) {
        unlistenFn();
      } else {
        unlisten = unlistenFn;
      }
    })();

    return () => {
      cancelled = true;
      if (unlisten) unlisten();
    };
  }, [skill]);

  if (!skill) return null;

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');

    const finalMessage = message.trim();

    if (tab === 'existing') {
      const target = projects.find((project) => project.id === selectedProjectId);
      if (!target) {
        setError('请选择一个项目。');
        return;
      }
      onLaunchExisting(target, tool, finalMessage);
      return;
    }

    const trimmedParent = parent.trim();
    const trimmedFolder = folderName.trim();
    if (!trimmedParent || !trimmedFolder) {
      setError('父目录和文件夹名都不能为空。');
      return;
    }
    if (!isSafeFolderName(trimmedFolder)) {
      setError('文件夹名只能是单个目录名，不能包含 /、\\、. 或 ..。');
      return;
    }
    onCreateAndLaunch(trimmedParent, trimmedFolder, tool, finalMessage);
  };

  return (
    <div className="dialog-backdrop" role="presentation" onClick={onClose}>
      <section className="dialog-panel" role="dialog" aria-modal="true" aria-labelledby="skill-launch-title" onClick={(event) => event.stopPropagation()}>
        <header className="dialog-header">
          <div>
            <p className="brand-kicker">技能优先入口</p>
            <h3 id="skill-launch-title">用「{skill.name}」开始</h3>
            <p>选择打开方式与目标位置，技能会自动可用。</p>
          </div>
          <button className="dialog-close" type="button" onClick={onClose} aria-label="关闭弹窗">×</button>
        </header>

        <form className="dialog-form" onSubmit={handleSubmit}>
          <div className="launch-field">
            <span className="launch-field-label">用哪个打开</span>
            <div className="mode-switch">
              <button type="button" className={`mode-button ${tool === 'claude' ? 'active' : ''}`} onClick={() => setTool('claude')}>
                Claude
              </button>
              <button type="button" className={`mode-button ${tool === 'codex' ? 'active' : ''}`} onClick={() => setTool('codex')}>
                Codex
              </button>
            </div>
          </div>

          <div className="launch-field">
            <span className="launch-field-label">目标位置</span>
            <div className="mode-switch">
              <button type="button" className={`mode-button ${tab === 'existing' ? 'active' : ''}`} onClick={() => setTab('existing')}>
                在已有项目中
              </button>
              <button type="button" className={`mode-button ${tab === 'new' ? 'active' : ''}`} onClick={() => setTab('new')}>
                新建文件夹
              </button>
            </div>
          </div>

          {tab === 'existing' ? (
            <label>
              <span>选择项目</span>
              <select value={selectedProjectId} onChange={(event) => setSelectedProjectId(event.target.value)} required>
                {projects.length === 0 ? <option value="">（暂无项目，请先添加）</option> : null}
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>{project.name} — {project.path}</option>
                ))}
              </select>
            </label>
          ) : (
            <>
              <label>
                <span>父目录</span>
                <PathPickerInput value={parent} onChange={setParent} placeholder={defaultParent} required />
              </label>
              <label>
                <span>新文件夹名</span>
                <input value={folderName} onChange={(event) => setFolderName(event.target.value)} placeholder="meeting-notes-2026-06" required />
              </label>
            </>
          )}

          <label className="launch-message-label">
            <span>第一条消息（触发技能 + 素材）<em className="drag-hint">可把文件拖入此窗口，自动插入名称和路径</em></span>
            <textarea
              ref={textareaRef}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder={`已预填技能名「${skill.name}」作为触发。换行后可粘贴该技能需要的素材，如会议转写、PRD 草稿、简历原文…整段会作为 ${tool === 'codex' ? 'Codex' : 'Claude'} 的第一条消息发出。`}
              rows={6}
            />
          </label>

          {error ? <div className="dialog-error">{error}</div> : null}

          <footer className="dialog-actions">
            <button className="command-button command-secondary" type="button" onClick={onClose}>取消</button>
            <button className="command-button command-primary" type="submit">打开 {tool === 'codex' ? 'Codex' : 'Claude Code'}</button>
          </footer>
        </form>
      </section>
    </div>
  );
}
