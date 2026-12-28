import {
  Table,
  Column,
  Model,
  DataType,
  PrimaryKey,
  Default,
} from 'sequelize-typescript';

/**
 * Immutable snapshot of a document (header plus line items) taken each time
 * it is approved, so the approved wording and figures survive later edits.
 */
@Table({
  tableName: 'document_workspace_revisions',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: false,
})
export class DocumentWorkspaceRevision extends Model<DocumentWorkspaceRevision> {
  @PrimaryKey
  @Default(DataType.UUIDV4)
  @Column({ type: DataType.CHAR(36) })
  declare id: string;

  @Column({ type: DataType.STRING(40), allowNull: false })
  declare doc_type: string;

  @Column({ type: DataType.CHAR(36), allowNull: false })
  declare doc_id: string;

  @Column({ type: DataType.INTEGER, allowNull: false })
  declare revision_no: number;

  @Column({ type: DataType.STRING(60), allowNull: false })
  declare status: string;

  @Column({ type: DataType.JSON, allowNull: false })
  declare snapshot: Record<string, unknown>;

  @Column({ type: DataType.CHAR(36), allowNull: true })
  declare created_by: string | null;

  @Column(DataType.DATE)
  declare created_at: Date;
}
