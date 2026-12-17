import type { TetTemplate, ToolCategory } from '../../types';
import { AVATAR_TEMPLATES } from './avatarTemplates';
import { GREETING_CARD_TEMPLATES } from './greetingCardTemplates';
import { MEME_TEMPLATES } from './memeTemplates';
import { PEOPLE_COUNTER_TEMPLATES } from './peopleCounterTemplates';
import { QR_LIXI_TEMPLATES } from './qrLixiTemplates';

export const ALL_TEMPLATES: TetTemplate[] = [
  ...AVATAR_TEMPLATES,
  ...QR_LIXI_TEMPLATES,
  ...PEOPLE_COUNTER_TEMPLATES,
  ...GREETING_CARD_TEMPLATES,
  ...MEME_TEMPLATES,
];

export function getTemplatesByCategory(category: ToolCategory): TetTemplate[] {
  return ALL_TEMPLATES.filter((t) => t.category === category);
}

export function getTemplateById(id: string): TetTemplate | undefined {
  return ALL_TEMPLATES.find((t) => t.id === id);
}

export function getDefaultTemplateForTool(category: ToolCategory): TetTemplate {
  return getTemplatesByCategory(category)[0] ?? AVATAR_TEMPLATES[0];
}

export function getTrendingTemplates(): TetTemplate[] {
  return ALL_TEMPLATES.filter((t) => t.trending);
}

export function getFeaturedTemplates(): TetTemplate[] {
  return ALL_TEMPLATES.filter((t) => t.featured);
}
