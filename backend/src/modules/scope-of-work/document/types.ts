import type { ScopeOfWork } from '../models/scope-of-work.model';

export type ScopeRecord = ScopeOfWork & {
  project?: ScopeOfWork['project'] & { total_area_sqft?: number | null };
};

export interface ScopeBrief {
  siteArea?: number | null;
  siteAreaUnit?: string | null;
  projectCategory?: string | null;
  projectType?: { name: string } | null;
  siteType?: string | null;
  siteTypeOther?: string | null;
  siteCondition?: string | null;
  siteConditionOther?: string | null;
  siteAddress?: string | null;
  services?: { serviceType: string }[];
  servicesOther?: string | null;
  procurementCategories?: {
    category: string;
    otherDescription?: string | null;
  }[];
}

export interface ScopeCoverPeople {
  architect?: string;
  lead?: string;
}
