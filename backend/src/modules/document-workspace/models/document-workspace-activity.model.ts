import {
  Table,
  Column,
  Model,
  DataType,
  PrimaryKey,
  Default,
} from 'sequelize-typescript';

@Table({
  tableName: 'document_workspace_activities',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: false,
})
export class DocumentWorkspaceActivity extends Model<DocumentWorkspaceActivity> {
  @PrimaryKey
  @Default(DataType.UUIDV4)
  @Column({ type: DataType.CHAR(36) })
  declare id: string;

  @Column({ type: DataType.STRING(40), allowNull: false })
  declare doc_type: string;

  @Column({ type: DataType.CHAR(36), allowNull: false })
  declare doc_id: string;

  @Column({ type: DataType.CHAR(36), allowNull: true })
  declare user_id: string | null;

  @Column({ type: DataType.STRING(40), allowNull: false })
  declare action: string;

  @Column({ type: DataType.STRING(60), allowNull: true })
  declare from_status: string | null;

  @Column({ type: DataType.STRING(60), allowNull: true })
  declare to_status: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare note: string | null;

  @Column(DataType.DATE)
  declare created_at: Date;
}
