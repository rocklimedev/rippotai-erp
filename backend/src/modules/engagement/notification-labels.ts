import { LeadStage, STAGE_LABELS } from '@/common/enums/leads.enums';

export function notificationStatusLabel(status: unknown): string {
  if (typeof status !== 'string') return '';
  const words = status.trim().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  return words ? words[0].toUpperCase() + words.slice(1) : '';
}

export function notificationLeadStageLabel(stage: unknown): string {
  if (typeof stage !== 'string') return '';
  return STAGE_LABELS[stage.toLowerCase() as LeadStage] || notificationStatusLabel(stage);
}
