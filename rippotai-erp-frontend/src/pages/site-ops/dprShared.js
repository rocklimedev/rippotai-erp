export const STATUSES = ["Pending", "In Progress", "Completed", "Blocked"];
export const COLOR = {
  Pending: "#d9af61",
  "In Progress": "#7ea6c9",
  Completed: "#5fa77f",
  Blocked: "#d9867a",
};
export const today = () =>
  new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
export const fmt = (d) =>
  d
    ? new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "No due date";
export const overdue = (r) =>
  !!(r.follow_up && r.follow_up_due_date && r.follow_up_due_date < today());
