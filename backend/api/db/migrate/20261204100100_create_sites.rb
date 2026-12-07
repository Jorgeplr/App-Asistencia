class CreateSites < ActiveRecord::Migration[8.0]
  def change
    create_table :sites do |t|
      t.string :name, null: false
      t.decimal :latitude, precision: 10, scale: 7, null: false
      t.decimal :longitude, precision: 10, scale: 7, null: false
      t.integer :radius_m, null: false, default: 150
      t.string :timezone, null: false, default: "America/Guayaquil"
      t.timestamps
    end
    add_index :sites, :name, unique: true
  end
end
