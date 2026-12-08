# Feriado: día no laborable. Sin sede = todas las sedes (nacional); con sede = solo esa (local).
class Holiday < ApplicationRecord
  belongs_to :site, optional: true

  normalizes :name, with: ->(name) { name.to_s.strip }

  validates :date, presence: true
  validates :name, presence: true, length: { maximum: 80 }
  validates :date, uniqueness: { scope: :site_id, message: "ya tiene un feriado con ese alcance" }

  scope :for_site, ->(site_id) { where(site_id: [nil, site_id]) }

  # Feriado que aplica a la sede en esa fecha (el local tiene prioridad sobre el nacional).
  def self.on(date, site_id)
    for_site(site_id).where(date: date).min_by { |h| h.site_id ? 0 : 1 }
  end

  def scope_label
    site ? site.name : "Todas las sedes"
  end
end
