import {
  Table,
  Column,
  Model,
  DataType,
  ForeignKey,
  BelongsTo,
  PrimaryKey,
  Default,
  CreatedAt,
  UpdatedAt,
  AutoIncrement,
} from 'sequelize-typescript';
import { Optional } from 'sequelize';

import { Project } from '@/modules/projects/models/projects.model';
import { User } from '@/modules/users/models/user.model';

export type TaskStatusValue =
  | 'todo'
  | 'in_progress'
  | 'review'
  | 'blocked'
  | 'completed';

export interface TaskAttributes {
  id: string;
  title: string;
  crucial_ref: number;
  is_architect_site_visit: boolean;
  is_crucial: boolean;
  crucial_reason: string | null;
  project_id: string | null;
  created_by: string | null;
  priority: 'low' | 'medium' | 'high' | 'critical';
  status: TaskStatusValue;
  description: string | null;
  assigned_to: string | null;
  start_date: Date | null;
  due_date: Date | null;
  due_bucket: string | null;
  order_index: number;
  workload_estimate_hours: number;
  created_at: Date;
  updated_at: Date;
}

export interface TaskCreationAttributes extends Optional<
  TaskAttributes,
  | 'id'
  | 'crucial_ref'
  | 'is_architect_site_visit'
  | 'is_crucial'
  | 'crucial_reason'
  | 'project_id'
  | 'created_by'
  | 'priority'
  | 'status'
  | 'due_date'
  | 'description'
  | 'assigned_to'
  | 'start_date'
  | 'due_bucket'
  | 'order_index'
  | 'workload_estimate_hours'
  | 'created_at'
  | 'updated_at'
> {}

@Table({
  tableName: 'tasks',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at',
})
export class Task extends Model<TaskAttributes, TaskCreationAttributes> {
  @PrimaryKey
  @Default(DataType.UUIDV4)
  @Column(DataType.UUID)
  declare id: string;

  @Column({
    type: DataType.STRING(255),
    allowNull: false,
  })
  declare title: string;

  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: false })
  declare is_architect_site_visit: boolean;

  @AutoIncrement
  @Column({ type: DataType.INTEGER.UNSIGNED, allowNull: false, unique: true })
  declare crucial_ref: number;

  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: false })
  declare is_crucial: boolean;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare crucial_reason: string | null;

  @ForeignKey(() => Project)
  @Column({
    type: DataType.UUID,
    allowNull: true,
  })
  declare project_id: string | null;

  @BelongsTo(() => Project, {
    foreignKey: 'project_id',
    targetKey: 'id',
  })
  declare project?: Project;

  // Created By
  @ForeignKey(() => User)
  @Column({
    type: DataType.CHAR(36),
    allowNull: true,
  })
  declare created_by: string | null;

  @BelongsTo(() => User, {
    foreignKey: 'created_by',
    as: 'creator',
  })
  declare creator?: User;

  @Column({
    type: DataType.ENUM('low', 'medium', 'high', 'critical'),
    allowNull: false,
    defaultValue: 'medium',
  })
  declare priority: 'low' | 'medium' | 'high' | 'critical';

  @Column({
    type: DataType.ENUM(
      'todo',
      'in_progress',
      'review',
      'blocked',
      'completed',
    ),
    allowNull: false,
    defaultValue: 'todo',
  })
  declare status: TaskStatusValue;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare description: string | null;

  // Assignee
  @ForeignKey(() => User)
  @Column({ type: DataType.CHAR(36), allowNull: true })
  declare assigned_to: string | null;

  @BelongsTo(() => User, { foreignKey: 'assigned_to', as: 'assignee' })
  declare assignee?: User;

  @Column({ type: DataType.DATE, allowNull: true })
  declare start_date: Date | null;

  @Column({
    type: DataType.DATE,
    allowNull: true,
  })
  declare due_date: Date | null;

  @Column({
    type: DataType.STRING,
    allowNull: true,
  })
  declare due_bucket: string | null;

  @Column({
    type: DataType.INTEGER,
    allowNull: false,
    defaultValue: 0,
  })
  declare order_index: number;

  @Column({
    type: DataType.INTEGER,
    allowNull: false,
    defaultValue: 0,
  })
  declare workload_estimate_hours: number;

  @CreatedAt
  @Column(DataType.DATE)
  declare created_at: Date;

  @UpdatedAt
  @Column(DataType.DATE)
  declare updated_at: Date;
}
