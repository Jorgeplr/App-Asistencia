class CreateFaceTemplates < ActiveRecord::Migration[8.0]
  def change
    create_table :face_templates do |t|
      t.references :employee, null: false, foreign_key: true
      t.float :embedding, array: true, null: false, default: []
      t.float :det_score
      t.float :spoof_score
      t.jsonb :quality, null: false, default: {}
      t.string :pose, null: false
      t.string :status, null: false, default: "pending"
      t.references :reviewed_by, foreign_key: { to_table: :admin_users }
      t.datetime :reviewed_at
      t.timestamps
    end
    add_index :face_templates, [:employee_id, :status]
  end
end
