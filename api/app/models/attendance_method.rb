# Método con el que el empleado prueba su identidad al marcar. Se configura por servidor:
#
#   ATTENDANCE_METHOD=fingerprint  (por defecto) huella/biometría del celular vinculado.
#                                  El celular solo informa "biometría superada": la huella
#                                  nunca sale del teléfono. No usa face-service.
#   ATTENDANCE_METHOD=face         reconocimiento facial en servidor (face-service) con
#                                  enrolamiento y aprobación de RRHH.
#
# Cada marcación guarda el método con que se creó (`verification_method`), así las
# marcaciones offline creadas antes de un cambio se verifican con su propio método.
module AttendanceMethod
  METHODS = %w[fingerprint face].freeze
  DEFAULT = "fingerprint".freeze

  module_function

  def current
    value = ENV.fetch("ATTENDANCE_METHOD", DEFAULT).to_s.strip.downcase
    METHODS.include?(value) ? value : DEFAULT
  end

  def face?
    current == "face"
  end

  def fingerprint?
    current == "fingerprint"
  end
end
