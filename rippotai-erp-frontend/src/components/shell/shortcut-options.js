import { APP_META, LANDING_ORDER } from '@/config/appNav';
import { historyOptions } from './shortcut-history';
import { canOpenApp, canUseDocumentRoute } from '@/lib/permissions';
import { sidebarItems } from './nav-items';
export const CURRENT = 'current-project';

export function destinations(user, project, history, currentPath) {
  const options = historyOptions(user, history, currentPath);
  for (const app of [...LANDING_ORDER, 'settings']) {
    if (!canOpenApp(user, app)) continue;
    const { name, base } = APP_META[app];
    const rows = sidebarItems(app, user);
    if (app === 'projects') {
      const recent = project?.to?.startsWith('/projects/') && canUseDocumentRoute(user, project.to);
      if (recent || canUseDocumentRoute(user, base)) {
        options.set(CURRENT, {
          id: CURRENT,
          label: 'Current Project',
          section: name,
          to: recent ? project.to : base,
          detail: recent ? project.label : 'Opens Projects until you visit a project',
        });
      }
    }
    if (!rows.some((row) => row.to === base)) rows.unshift({ label: name, to: base });
    for (const { label, to, group } of rows) {
      if (options.has(to) || !canUseDocumentRoute(user, to)) continue;
      options.set(to, { id: to, label, to, section: group ? name + ' / ' + group : name });
    }
  }
  return options;
}
