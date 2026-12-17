export function getProjectStatus(project, rollup) {
  const status = String(project?.status || 'active').toLowerCase();
  if (status !== 'lead' || project.archived_at) return status;

  // The portfolio loads after the project list. Use the saved phase until then.
  const code = project?.current_phase ?? project?.currentPhase;
  const phase = rollup?.currentPhaseSeq ?? Number(/^0([1-9])_/.exec(code)?.[1]);
  const laterWork = rollup?.hasLaterWork ?? rollup?.phases?.some(
    (p) => p.phaseNumber >= 2 && p.phaseNumber <= 9 && (p.docsDone > 0 || p.tasksDone > 0),
  );
  return (phase >= 2 && phase <= 9) || laterWork ? 'active' : 'lead';
}
