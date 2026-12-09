export function getBoqAccess(boq, user) {
  const has = (action) =>
    Boolean(
      boq &&
      user?.id &&
      Array.isArray(user.permissions) &&
      user.permissions.includes(`boq:${action}`),
    );
  return {
    canEdit: has('update'),
    canCreate: has('create'),
    canDelete: has('delete'),
    canSubmit: has('submit') && ['draft', 'in_progress'].includes(boq.status),
    canApprove: has('approve') && boq.status === 'awaiting_approval',
  };
}
