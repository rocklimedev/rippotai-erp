import { Global, Module } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/sequelize';

const connection = {
  provide: getConnectionToken(),
  useValue: {
    modelManager: { models: [] },
    query: async () => [],
  },
};

@Global()
@Module({ providers: [connection], exports: [connection.provide] })
export class EmptySequelizeTestModule {}
