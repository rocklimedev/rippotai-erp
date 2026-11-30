import type { ProjectBrief } from '../models/project-brief.model';

export type BriefRecord = ProjectBrief & {
  siteAreaOtherUnit?: string;
  fundingStage?: string;
};

export interface CoverPeople {
  architect: string;
  lead: string;
}
