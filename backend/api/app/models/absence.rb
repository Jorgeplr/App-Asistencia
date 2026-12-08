# Ausencia justificada de un empleado por días completos (inclusive): vacaciones, permisos…
# En el reporte de horas, un día laborable cubierto por una ausencia y sin marcas cuenta como "Justificada".
class Absence < ApplicationRecord
  KINDS = %w[vacation medical personal other].freeze
  KIND_LABELS = {
    "vacation" => "Vacaciones", "medical" => "Permiso médico", "personal" => "Permiso personal", "other" => "Otro"
  }.freeze
  DOCUMENT_TYPES = %w[application/pdf image/jpeg image/png].freeze
  DOCUMENT_MAX_BYTES = 5.megabytes
  MAX_DAYS = 366

  belongs_to :employee
  belongs_to :created_by, class_name: "AdminUser", optional: true
  has_one_attached :document

  normalizes :reason, with: ->(reason) { reason.to_s.strip.presence }

  validates :kind, inclusion: { in: KINDS }
  validates :starts_on, :ends_on, presence: true
  validates :reason, presence: { message: "es obligatorio cuando el tipo es «Otro»" }, if: -> { kind == "other" }
  validates :reason, length: { maximum: 500 }
  validate :range_valid, :no_overlap, :document_valid

  scope :overlapping, ->(from, to) { where("starts_on <= ? AND ends_on >= ?", to, from) }
  scope :recent_first, -> { order(starts_on: :desc, id: :desc) }

  def kind_label
    KIND_LABELS.fetch(kind.to_s, kind.to_s)
  end

  def covers?(date)
    starts_on <= date && date <= ends_on
  end

  def days_count
    (ends_on - starts_on).to_i + 1
  end

  private

  def range_valid
    return if starts_on.nil? || ends_on.nil?

    if ends_on < starts_on
      errors.add(:ends_on, "debe ser igual o posterior a la fecha de inicio")
    elsif days_count > MAX_DAYS
      errors.add(:ends_on, "no puede estar a más de #{MAX_DAYS} días del inicio")
    end
  end

  def no_overlap
    return if employee_id.nil? || starts_on.nil? || ends_on.nil? || ends_on < starts_on

    other = Absence.where(employee_id: employee_id).where.not(id: id).overlapping(starts_on, ends_on).order(:starts_on).first
    return unless other

    errors.add(:base, "Se cruza con otra ausencia del empleado (#{other.kind_label}, " \
                      "#{I18n.l(other.starts_on, format: '%d/%m/%Y')} al #{I18n.l(other.ends_on, format: '%d/%m/%Y')}).")
  end

  def document_valid
    return unless document.attached?

    errors.add(:document, "debe ser PDF, JPG o PNG") unless DOCUMENT_TYPES.include?(document.blob.content_type)
    errors.add(:document, "no puede pesar más de 5 MB") if document.blob.byte_size > DOCUMENT_MAX_BYTES
  end
end
