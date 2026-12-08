class CreateWorkSchedules < ActiveRecord::Migration[8.0]
  def change
    create_table :work_schedules do |t|
      t.string :name, null: false
      t.integer :tolerance_min, null: false, default: 5
      t.timestamps
    end
    add_index :work_schedules, :name, unique: true

    # Un día sin fila es libre. Horas en minutos desde medianoche (zona de la sede del empleado).
    create_table :work_schedule_days do |t|
      t.references :work_schedule, null: false, foreign_key: { on_delete: :cascade }
      t.integer :wday, null: false
      t.integer :start_min, null: false
      t.integer :end_min, null: false
      t.integer :lunch_start_min
      t.integer :lunch_end_min
      t.timestamps
    end
    add_index :work_schedule_days, %i[work_schedule_id wday], unique: true

    add_reference :employees, :work_schedule, foreign_key: true

    # Instantánea de puntualidad al recibir la marcación (nula si el empleado no tenía horario).
    add_column :attendance_records, :punctuality, :string
    add_column :attendance_records, :punctuality_min, :integer
    add_column :attendance_records, :scheduled_at, :datetime
  end
end
