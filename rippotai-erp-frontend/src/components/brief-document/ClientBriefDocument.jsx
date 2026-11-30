import { forwardRef } from 'react';
import ClientBriefLayout from './ClientBriefLayout';
import { useProjectPeople } from '../print-document/project-people';

export default forwardRef(function ClientBriefDocument({ brief, ...props }, ref) {
  const people = useProjectPeople(brief.project?.id || brief.projectId);
  return <ClientBriefLayout {...props} brief={brief} people={people} ref={ref} />;
});
