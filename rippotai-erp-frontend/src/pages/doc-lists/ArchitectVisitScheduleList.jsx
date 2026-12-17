import { CalendarCheck } from "lucide-react";
import ProjectRegisterList from "./ProjectRegisterList";
import { siteVisitPath } from "@/lib/site-visit-path";

export default function ArchitectVisitScheduleList() {
  return (
    <ProjectRegisterList
      type="architect-visit-schedule"
      title="Architect Site Visit Schedule"
      icon={CalendarCheck}
      viewTo={(r) => siteVisitPath(r.id)}
      editTo={(r) => siteVisitPath(r.id)}
      createTo="/site-operations/visit-assignments?new=1"
      createLabel="New Schedule"
    />
  );
}
