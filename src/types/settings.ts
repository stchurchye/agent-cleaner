export type AppSettings = {
  projectScanRoots: string[];
  skillRoots: string[];
  claudeCommand: string;
  terminalMode: 'external' | 'embedded';
  externalTerminalApp: 'Terminal' | 'iTerm2' | 'custom';
  themeMode: 'eva-dark';
  reducedMotion: boolean;
};
