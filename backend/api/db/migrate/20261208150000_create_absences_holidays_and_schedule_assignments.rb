class CreateAbsencesHolidaysAndScheduleAssignments < ActiveRecord::Migration[8.0]
  def change
    # Ausencias justificadas por días completos (inclusive).
    create_table :absences do |t|
      t.references :employee, null: false, foreign_key: { on_delete: :cascade }
      t.string :kind, null: false
      t.date :starts_on, null: false
      t.date :ends_on, null: false
      t.text :reason
      t.references :created_by, foreign_key: { to_table: :admin_users, on_delete: :nullify }
      t.timestamps
    end
    add_index :absences, %i[employee_id starts_on ends_on]

    # Feriados: site_id nulo = todas las sedes.
    create_table :holidays do |t|
      t.date :date, null: false
      t.string :name, null: false
      t.references :site, foreign_key: { on_delete: :cascade }
      t.timestamps
    end
    add_index :holidays, :date, unique: true, where: "site_id IS NULL", name: "index_holidays_on_date_national"
    add_index :holidays, %i[site_id date], unique: true, where: "site_id IS NOT NULL", name: "index_holidays_on_site_and_date"

    # Historial de horarios: effective_from nulo = desde siempre; work_schedule_id nulo = sin horario.
    create_table :schedule_assignments do |t|
      t.references :employee, null: false, foreign_key: { on_delete: :cascade }
      t.references :work_schedule, foreign_key: true
      t.date :effective_from
      t.timestamps
    end
    add_index :schedule_assignments, %i[employee_id effective_from], unique: true

    # Marcación manual registrada por RRHH (verification_method = "manual").
    add_column :attendance_records, :manual_reason, :text
    add_reference :attendance_records, :created_by, foreign_key: { to_table: :admin_users }

    reversible do |dir|
      dir.up do
        execute <<~SQL.squish
          INSERT INTO schedule_assignments (employee_id, work_schedule_id, effective_from, created_at, updated_at)
          SELECT id, work_schedule_id, NULL, NOW(), NOW() FROM employees WHERE work_schedule_id IS NOT NULL
        SQL
      end
    end
  end
end
