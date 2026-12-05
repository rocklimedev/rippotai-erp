import { useGetDocCapabilitiesQuery } from '@/api/doc-flow/doc-flow.api';
import { usePermission } from './use-permission';

// The direct upload approval endpoints require both the permission and assignment.
export function useCanApproveUpload(type, id) {
  const hasPermission = usePermission('documents', 'approve');
  const { currentData, isError, isFetching } = useGetDocCapabilitiesQuery(
    { type, id },
    { skip: !id || !hasPermission, refetchOnMountOrArgChange: true },
  );
  return hasPermission && !isError && !isFetching && currentData?.canReview === true;
}
