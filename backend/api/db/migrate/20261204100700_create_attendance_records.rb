class CreateAttendanceRecords < ActiveRecord::Migration[8.0]
  def change
    create_table :attendance_records do |t|
      t.references :employee, null: false, foreign_key: true
      t.references :site, null: false, foreign_key: true
      t.references :device, foreign_key: true
      t.string :kind, null: false
      t.string :client_uuid, null: false
      t.datetime :captured_at, null: false
      t.datetime :received_at, null: false
      t.decimal :latitude, precision: 10, scale: 7
      t.decimal :longitude, precision: 10, scale: 7
      t.float :accuracy_m
      t.boolean :mocked_location, null: false, default: false
      t.float :distance_m
      t.boolean :within_geofence
      t.jsonb :liveness, null: false, default: {}
      t.float :spoof_score
      t.float :match_score
      t.string :status, null: false, default: "pending"
      t.string :rejection_reason
      t.boolean :offline, null: false, default: false
      t.references :reviewed_by, foreign_key: { to_table: :admin_users }
      t.datetime :reviewed_at
      t.timestamps
    end
    add_index :attendance_records, [:employee_id, :client_uuid], unique: true
    add_index :attendance_records, [:employee_id, :captured_at]
    add_index :attendance_records, [:site_id, :captured_at]
    add_index :attendance_records, [:status, :captured_at]
  end
end
