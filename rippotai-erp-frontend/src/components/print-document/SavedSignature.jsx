import { useGetSignatureQuery } from '@/api/users/user-signatures.api';
import PrivateImage from '@/components/PrivateImage';
import { useAuth } from '@/context/AuthContext';

export function useSavedSignature(signerId, enabled = true) {
  const { user } = useAuth();
  const allowed = enabled && !!user?.id && (signerId === undefined || signerId === user.id);
  const { currentData, isFetching } = useGetSignatureQuery(user?.id, { skip: !allowed });
  return {
    url: allowed ? currentData?.signature_url : undefined,
    name: user?.name,
    loading: allowed && isFetching,
  };
}

export default function SavedSignature({ signerId, src, style }) {
  const { url } = useSavedSignature(signerId, !src);
  return src || url ? (
    <PrivateImage
      src={src || url}
      alt="Signature"
      style={{
        width: '35mm',
        height: '9mm',
        objectFit: 'contain',
        objectPosition: 'left center',
        ...style,
      }}
    />
  ) : null;
}
