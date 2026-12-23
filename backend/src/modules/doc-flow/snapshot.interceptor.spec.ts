import type { ExecutionContext } from '@nestjs/common';
import { PATH_METADATA } from '@nestjs/common/constants';
import { firstValueFrom, of } from 'rxjs';
import type { DocFlowService } from './doc-flow.service';
import { DocumentSnapshotInterceptor } from './snapshot.interceptor';

describe('procurement update snapshots', () => {
  it.each(['plain', 'model'])(
    'preserves the %s response and records the saved items',
    async (shape) => {
      const handler = () => undefined;
      Reflect.defineMetadata(PATH_METADATA, ':id', handler);
      const request = {
        method: 'PATCH',
        params: { id: 'abc' },
        user: { id: 'user' },
      };
      const context = {
        getType: () => 'http',
        getClass: () => class MaterialProcurementController {},
        getHandler: () => handler,
        switchToHttp: () => ({ getRequest: () => request }),
      } as unknown as ExecutionContext;
      const captured = { data: {} };
      const flow = {
        captureBefore: jest.fn().mockResolvedValue(captured),
        commitSnapshot: jest.fn().mockResolvedValue(undefined),
      };
      const interceptor = new DocumentSnapshotInterceptor(
        flow as unknown as DocFlowService,
      );
      const saved = {
        sheets: [{ name: 'Civil' }],
        items: [
          { quantity: 2, materialMaster: { name: 'Brick', extra: true } },
        ],
      };
      const result =
        shape === 'plain' ? saved : { items: saved.items, toJSON: () => saved };
      const response = await firstValueFrom(
        interceptor.intercept(context, { handle: () => of(result) }),
      );
      expect(response).toBe(result);
      expect(flow.commitSnapshot).toHaveBeenCalledTimes(1);
      expect(captured.data).toEqual({
        procurement_after: {
          sheets: saved.sheets,
          items: [{ quantity: 2, materialMaster: { name: 'Brick' } }],
        },
      });
    },
  );
});
