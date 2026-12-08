class AddShapeToSites < ActiveRecord::Migration[8.0]
  def change
    add_column :sites, :shape, :string, null: false, default: "circle"
    add_column :sites, :polygon, :jsonb
  end
end
