export const SKILL_CATEGORIES = [
  { key: 'product-docs', label: '产品文档' },
  { key: 'research', label: '研究分析' },
  { key: 'planning', label: '规划创意' },
  { key: 'productivity', label: '生产力集成' },
  { key: 'career', label: '职业求职' },
  { key: 'meta', label: '工程元技能' },
  { key: 'creative', label: '创意生成' },
  { key: 'other', label: '未分类' },
] as const;

export const SKILL_CATEGORY_LABELS: Record<string, string> = Object.fromEntries(
  SKILL_CATEGORIES.map((item) => [item.key, item.label]),
);

export const SKILL_CATEGORY_ORDER: string[] = SKILL_CATEGORIES.map((item) => item.key);

export function skillCategoryLabel(key: string | undefined): string {
  if (!key) return '未分类';
  return SKILL_CATEGORY_LABELS[key] ?? key;
}
