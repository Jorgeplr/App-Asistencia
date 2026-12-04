class CreateDevices < ActiveRecord::Migration[8.0]
  def change
    create_table :devices do |t|
      t.references :employee, null: false, foreign_key: true
      t.string :device_uuid, null: false
      t.string :platform
      t.string :model
      t.datetime :bound_at, null: false
      t.datetime :revoked_at
      t.timestamps
    end
    add_index :devices, :device_uuid
    # Un solo dispositivo activo por empleado.
    add_index :devices, :employee_id, unique: true, where: "revoked_at IS NULL",
                                      name: "index_devices_one_active_per_employee"
  end
end
