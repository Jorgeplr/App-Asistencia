# Compara un embedding contra las plantillas aprobadas del empleado. Los vectores
# de SFace vienen normalizados L2, así que la similitud coseno es el producto punto.
class FaceMatcher
  def self.threshold
    ENV.fetch("FACE_MATCH_THRESHOLD", 0.363).to_f
  end

  def self.similarity(a, b)
    return nil if a.blank? || b.blank? || a.size != b.size

    a.each_with_index.sum { |value, i| value.to_f * b[i].to_f }
  end

  def initialize(employee)
    @employee = employee
  end

  # Mayor similitud contra las plantillas aprobadas, o nil si no hay ninguna comparable.
  def best_score(embedding)
    scores = @employee.face_templates.approved.pluck(:embedding).filter_map { |t| self.class.similarity(embedding, t) }
    scores.max
  end

  def match?(score)
    !score.nil? && score >= self.class.threshold
  end
end
