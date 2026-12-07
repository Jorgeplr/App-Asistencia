class CreateEmployees < ActiveRecord::Migration[8.0]
  def change
    create_table :employees do |t|
      t.string :code, null: false
      t.string :document_id
      t.string :first_name, null: false
      t.string :last_name, null: false
      t.string :email, null: false
      t.string :password_digest, null: false
      t.references :site, null: false, foreign_key: true
      t.boolean :active, null: false, default: true
      t.string :face_status, null: false, default: "none"
      t.datetime :consent_at
      t.string :consent_version
      t.timestamps
    end
    add_index :employees, :code, unique: true
    add_index :employees, :email, unique: true
    add_index :employees, :document_id
    add_index :employees, :face_status
  end
end
