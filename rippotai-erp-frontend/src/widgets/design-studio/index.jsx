import { formatRevision } from '@/lib/format-revision';
import React from "react";
import { useNavigate } from "react-router-dom";
import { WidgetShell, Stat, RowList, useEndpoint } from "../common/hooks";

/* -------- Phase J: Design Studio widgets --------
 * Mirrors the shape of ./boqs, ./vendors, ./quots, ./materials, ./siteops, ./ledger, ./calendar:
 * small dashboard-grid widgets backed by useEndpoint("/design-studio/dashboard").
 */

const formatDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
};

export const DesignDrawingStatus = () => {
  const nav = useNavigate();
  const d = useEndpoint("/design-studio/dashboard");
  const rows = (d?.drawing_status || []).map(({ status, count }) => ({
    id: status,
    title: status,
    right: String(count),
  }));
  return (
    <WidgetShell title="Drawing Status" href="/design/dock">
      <RowList rows={rows} empty="No drawings yet" onClick={() => nav("/design/dock")} />
    </WidgetShell>
  );
};

export const DesignRecentRevisions = () => {
  const nav = useNavigate();
  const d = useEndpoint("/design-studio/dashboard");
  const rows = (d?.recent_revisions || []).map((r) => ({
    id: r.id,
    drawingId: r.drawing_id,
    title: r.title || r.drawing_number,
    subtitle: [r.project_name, r.drawing_number, formatRevision(r.revision)].filter(Boolean).join(" · "),
    right: formatDate(r.created_at),
  }));
  return (
    <WidgetShell title="Recent Drawing Revisions" href="/design/dock">
      <RowList
        rows={rows}
        empty="No drawing revisions yet"
        onClick={(row) => nav(`/design/drawings/${row.drawingId}`)}
      />
    </WidgetShell>
  );
};

export const DesignDrawingsToRevise = () => {
  const nav = useNavigate();
  const d = useEndpoint("/design-studio/dashboard");
  const rows = (d?.drawings_to_revise || []).map((drawing) => ({
    id: drawing.id,
    title: drawing.title || drawing.drawing_number,
    subtitle: [drawing.project_name, drawing.drawing_number].filter(Boolean).join(" · "),
    right: formatDate(drawing.updated_at),
  }));
  return (
    <WidgetShell title="Drawings to Revise" href="/design/dock">
      <RowList
        rows={rows}
        empty="No drawings need revision"
        onClick={(row) => nav(`/design/drawings/${row.id}`)}
      />
    </WidgetShell>
  );
};

/* ============================================================
   STAT WIDGETS
============================================================ */

export const DesignActiveProjects = () => {
  const nav = useNavigate();
  const d = useEndpoint("/design-studio/dashboard");
  return (
    <WidgetShell
      title="Active Projects"
      onClick={() => nav("/projects")}
    >
      <Stat
        value={d?.overview?.active_projects ?? "—"}
        sub="currently in design production"
      />
    </WidgetShell>
  );
};

export const DesignDesignTasks = () => {
  const nav = useNavigate();
  const d = useEndpoint("/design-studio/dashboard");
  return (
    <WidgetShell title="Design Tasks" onClick={() => nav("/tasks")}>
      <Stat value={d?.overview?.design_tasks ?? "—"} sub="open design tasks" />
    </WidgetShell>
  );
};

export const DesignPendingApprovals = () => {
  const nav = useNavigate();
  const d = useEndpoint("/design-studio/dashboard");
  return (
    <WidgetShell
      title="Pending Approvals"
      onClick={() => nav("/design/dock")}
    >
      <Stat
        value={d?.overview?.pending_approvals ?? "—"}
        sub="waiting for review"
      />
    </WidgetShell>
  );
};

export const DesignTeamUtilization = () => {
  const d = useEndpoint("/design-studio/dashboard");
  return (
    <WidgetShell title="Team Utilization">
      <Stat
        value={
          d?.overview?.team_utilization != null
            ? `${d.overview.team_utilization}%`
            : "—"
        }
        sub="average team workload"
      />
    </WidgetShell>
  );
};

export const DesignPipelineStages = () => {
  const nav = useNavigate();
  const d = useEndpoint("/design-studio/dashboard");
  const rows = [
    { id: "concept", title: "Concept", value: d?.project_stats?.concept },
    {
      id: "design_development",
      title: "Design Development",
      value: d?.project_stats?.design_development,
    },
    {
      id: "working_drawings",
      title: "Working Drawings",
      value: d?.project_stats?.working_drawings,
    },
    { id: "completed", title: "Completed", value: d?.project_stats?.completed },
  ].map((s) => ({ id: s.id, title: s.title, right: s.value ?? "—" }));
  return (
    <WidgetShell title="Design Pipeline">
      <RowList
        rows={rows}
        onClick={() => nav("/projects")}
        empty="No pipeline data yet"
      />
    </WidgetShell>
  );
};

/* ============================================================
   LIST / ROW WIDGETS
============================================================ */

export const DesignProjectsList = () => {
  const nav = useNavigate();
  const d = useEndpoint("/design-studio/dashboard");
  const rows = (d?.projects || []).slice(0, 6).map((p) => ({
    id: p.id,
    title: p.name,
    subtitle: `${p.client || "—"} · ${p.stage || "—"}`,
    right: p.progress != null ? `${p.progress}%` : undefined,
  }));
  return (
    <WidgetShell title="Design Projects">
      <RowList
        rows={rows}
        onClick={() => nav("/projects")}
        empty="No design projects yet"
      />
    </WidgetShell>
  );
};

export const DesignApprovalsList = () => {
  const nav = useNavigate();
  const d = useEndpoint("/design-studio/dashboard");
  const rows = (d?.approvals || []).slice(0, 6).map((a) => ({
    id: a.id,
    title: a.title,
    subtitle: `${a.project_name || "—"} · ${a.type || "—"}`,
    right: a.submitted_by,
  }));
  return (
    <WidgetShell title="Pending Approvals">
      <RowList
        rows={rows}
        onClick={() => nav("/design/dock")}
        empty="No approvals pending review"
      />
    </WidgetShell>
  );
};

export const DesignTasksList = () => {
  const nav = useNavigate();
  const d = useEndpoint("/design-studio/dashboard");
  const rows = (d?.tasks || []).slice(0, 6).map((t) => ({
    id: t.id,
    title: t.title,
    subtitle: `${t.project_name || "—"} · ${t.assignee || "—"}`,
    right: t.priority,
  }));
  return (
    <WidgetShell title="Design Tasks">
      <RowList
        rows={rows}
        onClick={() => nav("/tasks")}
        empty="No open design tasks"
      />
    </WidgetShell>
  );
};

export const DesignUpcomingDeadlines = () => {
  const nav = useNavigate();
  const d = useEndpoint("/design-studio/dashboard");
  const rows = (d?.upcoming || []).slice(0, 6).map((u) => ({
    id: u.id,
    title: u.title,
    subtitle: `${u.type || "—"} · ${formatDate(u.date)}`,
    right: u.priority,
  }));
  return (
    <WidgetShell title="Upcoming Deadlines">
      <RowList
        rows={rows}
        onClick={() => nav("/calendar")}
        empty="No upcoming deadlines"
      />
    </WidgetShell>
  );
};

export const DesignTeamWorkload = () => {
  const d = useEndpoint("/design-studio/dashboard");
  const rows = (d?.team || []).slice(0, 6).map((m) => ({
    id: m.id,
    title: m.name,
    subtitle: `${m.role || "—"} · ${m.active_tasks ?? "—"} active tasks`,
    right: m.utilization != null ? `${m.utilization}%` : undefined,
  }));
  return (
    <WidgetShell title="Studio Workload">
      <RowList rows={rows} empty="No team workload data yet" />
    </WidgetShell>
  );
};

export const DesignRecentActivity = () => {
  const d = useEndpoint("/design-studio/dashboard");
  const rows = (d?.activity || []).slice(0, 6).map((a) => ({
    id: a.id,
    title: `${a.user} ${a.action}`,
    subtitle: `${a.target || "—"} · ${a.project_name || "—"}`,
    right: a.time,
  }));
  return (
    <WidgetShell title="Recent Activity">
      <RowList rows={rows} empty="No recent studio activity" />
    </WidgetShell>
  );
};

/* ============================================================
   DESIGNER-FIRST WIDGETS
   What a designer acts on (sheets to review, dated tasks, where each
   project stands) instead of headline counts. Same feed, no new endpoint.
============================================================ */

const DAY_MS = 86400000;

const startOfDay = (value) => {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  d.setHours(0, 0, 0, 0);
  return d;
};

/** Whole days from today to the given date (negative = overdue). */
const daysUntil = (value) => {
  const due = startOfDay(value);
  if (!due) return null;
  return Math.round((due - startOfDay(new Date())) / DAY_MS);
};

const dueLabel = (value) => {
  const days = daysUntil(value);
  if (days === null) return "No due date";
  if (days < 0) return `Overdue ${-days}d`;
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  return `Due ${formatDate(value)}`;
};

const timeAgo = (value) => {
  if (!value) return "";
  const ms = Date.now() - new Date(value).getTime();
  if (Number.isNaN(ms)) return "";
  const mins = Math.max(1, Math.round(ms / 60000));
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  return `${Math.round(hrs / 24)} d ago`;
};

const ListBody = ({ empty, children, count }) =>
  count ? (
    <div className="flex flex-col h-full min-h-0 overflow-y-auto divide-y" style={{ borderColor: "var(--line)" }}>
      {children}
    </div>
  ) : (
    <div className="text-[12.5px] py-6 text-center" style={{ color: "var(--text-3)" }}>
      {empty}
    </div>
  );

const RowTitle = ({ children }) => (
  <div title={typeof children === "string" ? children : undefined} className="text-[13px] font-semibold truncate" style={{ color: "var(--text)" }}>
    {children}
  </div>
);

const RowMeta = ({ children, style }) => (
  <div title={typeof children === "string" ? children : undefined} className="text-[11.5px] truncate" style={{ color: "var(--text-3)", ...style }}>
    {children}
  </div>
);

/** Drawings waiting on a reviewer: sheet, where it sits, who sent it, how long it has waited. */
export const DesignReviewQueue = () => {
  const d = useEndpoint("/design-studio/dashboard");
  const items = (d?.approvals || []).slice(0, 8);
  return (
    <WidgetShell title="Drawings to Review" href="/design/dock">
      <ListBody count={items.length} empty="Nothing waiting for review">
        {items.map((a) => (
          <div key={a.id} className="py-2 min-w-0 flex items-center gap-3">
            <div className="flex-1 min-w-0">
              <RowTitle>{a.title || "Untitled Sheet"}</RowTitle>
              <RowMeta>
                {[a.project_name, a.type, a.submitted_by && `from ${a.submitted_by}`].filter(Boolean).join(" · ")}
              </RowMeta>
            </div>
            <RowMeta style={{ flexShrink: 0 }}>{timeAgo(a.submitted_at)}</RowMeta>
          </div>
        ))}
      </ListBody>
    </WidgetShell>
  );
};

/** Open design tasks in due-date order. Overdue and due-today are flagged, nothing else is. */
export const DesignNextTasks = () => {
  const d = useEndpoint("/design-studio/dashboard");
  const items = (d?.tasks || []).slice(0, 8);
  return (
    <WidgetShell title="Upcoming Design Tasks" href="/tasks">
      <ListBody count={items.length} empty="No open design tasks">
        {items.map((t) => {
          const days = daysUntil(t.due_date);
          const color =
            days === null
              ? "var(--text-3)"
              : days < 0
                ? "var(--bad-fg)"
                : days === 0
                  ? "var(--warn-fg)"
                  : "var(--text-3)";
          return (
            <div key={t.id} className="py-2 min-w-0 flex items-center gap-3">
              <div className="flex-1 min-w-0">
                <RowTitle>{t.title}</RowTitle>
                <RowMeta>{[t.project_name, t.assignee].filter(Boolean).join(" · ") || "Unassigned"}</RowMeta>
              </div>
              <RowMeta style={{ flexShrink: 0, color, fontWeight: days !== null && days <= 0 ? 600 : 400 }}>
                {dueLabel(t.due_date)}
              </RowMeta>
            </div>
          );
        })}
      </ListBody>
    </WidgetShell>
  );
};

/** Each active project as a desk: its design stage and how far through it is. */
export const DesignProjectDesks = () => {
  const d = useEndpoint("/design-studio/dashboard");
  const items = (d?.projects || []).slice(0, 8);
  return (
    <WidgetShell title="Project Desks" href="/projects">
      <ListBody count={items.length} empty="No design projects yet">
        {items.map((p) => (
          <div key={p.id} className="py-2.5 min-w-0">
            <div className="flex items-baseline justify-between gap-3 min-w-0">
              <RowTitle>{p.name}</RowTitle>
              <RowMeta style={{ flexShrink: 0 }}>{p.progress != null ? `${p.progress}%` : "—"}</RowMeta>
            </div>
            <RowMeta>{[p.stage, p.client].filter(Boolean).join(" · ") || "—"}</RowMeta>
            <div className="mt-1.5 h-1 w-full rounded-full overflow-hidden" style={{ background: "var(--surface-2, #EEF3F0)" }} aria-hidden>
              <div
                className="h-full rounded-full"
                style={{ width: `${Math.max(0, Math.min(100, p.progress ?? 0))}%`, background: "var(--brand)" }}
              />
            </div>
          </div>
        ))}
      </ListBody>
    </WidgetShell>
  );
};
