export type SkillSource = 'claude' | 'hermes' | 'codex';

export type SkillUsage = {
  useCount?: number;
  viewCount?: number;
  patchCount?: number;
  lastUsedAt?: string | null;
  pinned?: boolean;
  state?: string;
};

export type SkillCardData = {
  id: string;
  name: string;
  source: SkillSource;
  category?: string;
  path: string;
  description: string;
  argumentHint?: string;
  hasScripts: boolean;
  hasReferences: boolean;
  hasExamples: boolean;
  hasEvals: boolean;
  usage?: SkillUsage;
};
