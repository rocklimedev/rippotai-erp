import AgendaLayout from '@/layouts/AgendaLayout';
import AgendaPage from '@/pages/workspace/AgendaPage';
import TasksPage from '@/pages/workspace/TasksPage';
import TaskForm from '@/pages/workspace/TaskForm';
import TaskDetail from '@/pages/workspace/TaskDetail';
import CrucialWorkPage from '@/pages/workspace/CrucialWorkPage';
import NotesPage from '@/pages/workspace/NotesPage';
import TasksBoard from '@/pages/phasef/TasksBoard';
import CalendarPage from '@/pages/phasef/CalendarPage';

const taskRoot = '/agenda/tasks';

export const agendaRoutes = [
  {
    type: 'layout',
    path: '/agenda',
    layout: AgendaLayout,
    children: [
      { index: true, element: <AgendaPage /> },
      { path: 'architect-site-visits', element: <AgendaPage visits /> },
      { path: 'kanban', element: <AgendaPage board /> },
      { path: 'tasks', element: <TasksPage taskRoot={taskRoot} /> },
      ...['mine', 'all', 'overdue', 'blocked', 'completed'].map((view) => ({
        path: 'tasks/' + view,
        element: <TasksPage key={view} view={view} taskRoot={taskRoot} />,
      })),
      { path: 'tasks/new', element: <TaskForm taskRoot={taskRoot} /> },
      { path: 'tasks/notes', element: <NotesPage taskRoot={taskRoot} /> },
      { path: 'tasks/crucial-work', element: <CrucialWorkPage taskRoot={taskRoot} /> },
      { path: 'tasks/zoho', element: <TasksBoard /> },
      { path: 'calendar/connected', element: <CalendarPage /> },
      { path: 'tasks/:id/edit', element: <TaskForm taskRoot={taskRoot} /> },
      { path: 'tasks/:id', element: <TaskDetail taskRoot={taskRoot} /> },
    ],
  },
];
