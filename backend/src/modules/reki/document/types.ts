import type { SiteRecce } from '../models/site-recce.model';

export type LayoutReference =
  | string
  | { url?: string; file_url?: string }
  | null;
export type ReccePdfRecord = Omit<SiteRecce, 'existing_site_layouts'> & {
  floor_layouts?: LayoutReference[];
  existing_site_layouts: LayoutReference[] | null;
  project_type?: string | null;
  site_type_other?: string | null;
  site_condition?: string | null;
  site_condition_category?: string | null;
  site_condition_other?: string | null;
  version?: number;
};
