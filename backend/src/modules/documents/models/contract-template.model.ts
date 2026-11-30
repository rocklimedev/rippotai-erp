import { Column, DataType, Default, Model, PrimaryKey, Table } from 'sequelize-typescript';
import type { CreationOptional, InferAttributes, InferCreationAttributes } from 'sequelize';

export enum ContractTemplateKind {
  Contract = 'contract',
  Agreement = 'agreement',
}

@Table({ tableName: 'contract_templates', timestamps: false })
export class ContractTemplate extends Model<
  InferAttributes<ContractTemplate>,
  InferCreationAttributes<ContractTemplate>
> {
  @PrimaryKey
  @Default(DataType.UUIDV4)
  @Column(DataType.UUID)
  declare id: CreationOptional<string>;

  @Column(DataType.ENUM(...Object.values(ContractTemplateKind)))
  declare kind: ContractTemplateKind;

  @Column(DataType.STRING(160))
  declare name: string;

  @Column(DataType.BLOB('long'))
  declare pdf: Buffer;
}
