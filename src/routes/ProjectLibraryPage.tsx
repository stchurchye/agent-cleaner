import type { ProjectCardData } from '../types/project';
import { EmptyState } from '../components/EmptyState';
import { ProjectCard } from '../components/ProjectCard';

type Props = {
  projects: ProjectCardData[];
  onSelectProject: (projectId: string) => void;
  onOpenProject: (project: ProjectCardData, mode: 'claude' | 'codex') => void;
  onRunStartup: (project: ProjectCardData) => void;
  onOpenFolder: (project: ProjectCardData) => void;
  onRemoveProject: (project: ProjectCardData) => void;
};

export function ProjectLibraryPage({
  projects,
  onSelectProject,
  onOpenProject,
  onRunStartup,
  onOpenFolder,
  onRemoveProject,
}: Props) {
  if (projects.length === 0) {
    return <EmptyState title="暂无项目" description="添加本地项目、拉取 GitHub 仓库或新建文件夹后，管理台会自动分析并生成项目卡片。" />;
  }

  return (
    <div className="project-list">
      {projects.map((project) => (
        <ProjectCard
          key={project.id}
          project={project}
          onSelect={() => onSelectProject(project.id)}
          onOpenProject={(mode) => onOpenProject(project, mode)}
          onRunStartup={() => onRunStartup(project)}
          onOpenFolder={() => onOpenFolder(project)}
          onRemove={() => onRemoveProject(project)}
        />
      ))}
    </div>
  );
}
