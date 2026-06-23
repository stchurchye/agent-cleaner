export type AnalysisStatus = 'pending' | 'running' | 'ready' | 'failed' | 'stale';

export type StartupGuess = {
  command: string;
  confidence: 'low' | 'medium' | 'high';
  reason: string;
};

export type KeyDirectory = {
  path: string;
  reason: string;
};

export type ProjectCardData = {
  id: string;
  name: string;
  path: string;
  summaryOneLine: string;
  purpose: string;
  detectedType: string;
  isGitRepo: boolean;
  gitOrigin?: string;
  techStack: string[];
  keyDirectories: KeyDirectory[];
  startupGuess: StartupGuess;
  importantFiles: string[];
  analysisStatus: AnalysisStatus;
  lastScannedAt: string;
  lastAnalyzedAt?: string;
};

export type ProjectScanResult = {
  name: string;
  path: string;
  summaryOneLine: string;
  purpose: string;
  detectedType: string;
  isGitRepo: boolean;
  gitOrigin?: string;
  techStack: string[];
  keyDirectories: KeyDirectory[];
  startupGuess: StartupGuess;
  importantFiles: string[];
};

export type ProjectAnalysisResult = {
  summaryOneLine: string;
  purpose: string;
  techStack: string[];
  keyDirectories: KeyDirectory[];
  startupGuess: StartupGuess;
  importantFiles: string[];
  unknowns: string[];
  confidence: 'low' | 'medium' | 'high';
};

export type DiscoveredProject = {
  name: string;
  path: string;
  isGitRepo: boolean;
  gitOrigin?: string;
};
