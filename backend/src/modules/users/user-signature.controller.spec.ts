import type { CurrentUserPayload } from '@/common/interfaces/current-user-payload.interface';
import { UserSignatureController } from './user-signature.controller';
import type { UserSignaturesService } from './user-signature.service';

jest.mock('./user-signature.service', () => ({
  UserSignaturesService: jest.fn(),
}));

describe('saved signature access', () => {
  const user: CurrentUserPayload = {
    id: 'signer',
    name: 'Signer',
    email: 'signer@example.com',
    roleId: null,
    roleName: null,
    permissions: ['user-signatures:read'],
  };
  const signature = { signature_url: 'saved-signature' };
  const findByUserId = jest.fn().mockResolvedValue(signature);
  const controller = new UserSignatureController({
    findByUserId,
  } as unknown as UserSignaturesService);

  beforeEach(() => {
    findByUserId.mockClear();
  });

  it('reads the authenticated user’s signature', async () => {
    await expect(controller.getSignature(user.id, user)).resolves.toBe(
      signature,
    );
    expect(findByUserId).toHaveBeenCalledWith(user.id);
  });

  it('rejects a request for a different user’s signature', async () => {
    await expect(
      controller.getSignature('another-user', user),
    ).rejects.toMatchObject({ status: 403 });
    expect(findByUserId).not.toHaveBeenCalled();
  });
});
