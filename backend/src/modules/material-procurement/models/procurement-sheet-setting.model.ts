import { Column, DataType, Model, Table } from 'sequelize-typescript';

@Table({ tableName: 'procurement_sheet_settings', timestamps: false, underscored: true })
export class ProcurementSheetSetting extends Model {
  @Column({ type: DataType.UUID, primaryKey: true })
  declare procurementId: string;

  @Column({ type: DataType.STRING(120), primaryKey: true })
  declare sheetName: string;

  @Column({ type: DataType.JSON, allowNull: false })
  declare hiddenFields: string[];
}
