ENV["RAILS_ENV"] = "test"
# Valores fijos para que los tests no dependan del .env del host.
ENV["JWT_SECRET"] = "test-jwt-secret"
ENV["INTERNAL_API_KEY"] = "test-internal-key"
ENV["FACE_SERVICE_URL"] = "http://face-service.test:8000"
ENV["FACE_MATCH_THRESHOLD"] = "0.363"
ENV["FACE_SPOOF_THRESHOLD"] = "0.5"
ENV["OFFLINE_MAX_HOURS"] = "12"
# La mayoría de tests cubren el flujo facial; los de huella usan `with_attendance_method`.
ENV["ATTENDANCE_METHOD"] = "face"

require_relative "../config/environment"
require "rails/test_help"
require "webmock/minitest"

module TestFactories
  FACE_URL = "http://face-service.test:8000/analyze".freeze
  PASSWORD = "Empleado123!".freeze
  DIMS = 128
  ORIGIN = [-2.170998, -79.922359].freeze
  M_PER_DEG = 6_371_008.8 * Math::PI / 180

  # [lat, lng] a `x` metros al este y `y` metros al norte de `origin`.
  def offset_m(x, y, origin: ORIGIN)
    [origin[0] + y / M_PER_DEG, origin[1] + x / (M_PER_DEG * Math.cos(origin[0] * Math::PI / 180))]
  end

  def square_polygon = [[0, 0], [200, 0], [200, 200], [0, 200]].map { |x, y| offset_m(x, y) }
  def l_polygon = [[0, 0], [200, 0], [200, 100], [100, 100], [100, 200], [0, 200]].map { |x, y| offset_m(x, y) }

  def create_site(**attrs)
    Site.create!({
      name: "Sede #{SecureRandom.hex(3)}", latitude: -2.170998, longitude: -79.922359,
      radius_m: 150, timezone: "America/Guayaquil"
    }.merge(attrs))
  end

  def create_employee(**attrs)
    n = SecureRandom.hex(3)
    Employee.create!({
      code: "T#{n}", first_name: "Ana", last_name: "Pérez", email: "ana-#{n}@empresa.com",
      password: PASSWORD, site: attrs[:site] || create_site, active: true
    }.merge(attrs))
  end

  # Horario "Oficina": L-V 08:00–17:00 con almuerzo 13:00–14:00, sábado 08:00–12:00, domingo libre.
  def create_schedule(name: "Oficina #{SecureRandom.hex(3)}", tolerance_min: 5)
    schedule = WorkSchedule.new(name: name, tolerance_min: tolerance_min)
    weekday = { "enabled" => "1", "start" => "08:00", "end" => "17:00", "lunch_start" => "13:00", "lunch_end" => "14:00" }
    schedule.assign_days((1..5).to_h { |wday| [wday.to_s, weekday] }
                               .merge("6" => { "enabled" => "1", "start" => "08:00", "end" => "12:00" }))
    schedule.save!
    schedule
  end

  # Hora local de Guayaquil (zona de las sedes de prueba). 2026-12-07 es lunes.
  def gye(str)
    ActiveSupport::TimeZone["America/Guayaquil"].parse(str)
  end

  # Vector unitario en el eje `axis` (normalizado L2, como los de SFace).
  def unit_vector(axis = 0)
    Array.new(DIMS, 0.0).tap { |v| v[axis] = 1.0 }
  end

  def approve_face!(employee, embedding: unit_vector(0))
    employee.face_templates.create!(pose: "front", status: "approved", embedding: embedding, det_score: 0.95)
    employee.update!(face_status: "approved", consent_at: 1.day.ago, consent_version: "2026-12")
    employee
  end

  def face_body(embedding: unit_vector(0), spoof_score: 0.05, faces: 1, quality: nil)
    {
      faces: faces, embedding: embedding, det_score: 0.97, spoof_score: spoof_score,
      box: { x: 120, y: 80, w: 210, h: 260 },
      quality: quality || { blur: 143.2, brightness: 121.5, face_ratio: 0.31, ok: true, issues: [] }
    }
  end

  def stub_face_ok(**opts)
    stub_request(:post, FACE_URL).to_return(status: 200, body: face_body(**opts).to_json,
                                            headers: { "Content-Type" => "application/json" })
  end

  def stub_face_error(code, status: 422)
    stub_request(:post, FACE_URL).to_return(status: status, body: { error: code, message: "x" }.to_json,
                                            headers: { "Content-Type" => "application/json" })
  end

  # Cambia el método de marcación del servidor durante el bloque.
  def with_attendance_method(method)
    previous = ENV["ATTENDANCE_METHOD"]
    ENV["ATTENDANCE_METHOD"] = method
    yield
  ensure
    ENV["ATTENDANCE_METHOD"] = previous
  end

  def build_fingerprint_record(employee, **attrs)
    employee.attendance_records.create!({
      site: employee.site, kind: "check_in", client_uuid: SecureRandom.uuid, verification_method: "fingerprint",
      captured_at: Time.current, received_at: Time.current,
      latitude: employee.site.latitude, longitude: employee.site.longitude, accuracy_m: 10,
      mocked_location: false, biometric: { "passed" => true, "type" => "fingerprint", "security_level" => "strong" },
      offline: false, status: "pending"
    }.merge(attrs))
  end

  def jpeg_bytes
    file_fixture("face.jpg").binread
  end

  def jpeg_upload(name = "face.jpg")
    Rack::Test::UploadedFile.new(file_fixture("face.jpg"), "image/jpeg", true, original_filename: name)
  end

  def build_record(employee, **attrs)
    record = employee.attendance_records.new({
      site: employee.site, kind: "check_in", client_uuid: SecureRandom.uuid,
      captured_at: Time.current, received_at: Time.current,
      latitude: employee.site.latitude, longitude: employee.site.longitude, accuracy_m: 10,
      mocked_location: false, liveness: { "passed" => true, "steps" => %w[blink turn_left] },
      offline: false, status: "pending"
    }.merge(attrs))
    record.photo.attach(io: StringIO.new(jpeg_bytes), filename: "att.jpg", content_type: "image/jpeg")
    record.save!
    record
  end
end

module ActiveSupport
  class TestCase
    parallelize(workers: 1)
    include TestFactories
    include ActiveJob::TestHelper
  end
end

module ApiHelpers
  DEVICE = "11111111-1111-4111-8111-111111111111".freeze

  def login!(employee, device_uuid: DEVICE, identifier: employee.code, password: TestFactories::PASSWORD)
    post "/api/v1/auth/login", params: {
      identifier: identifier, password: password, device_uuid: device_uuid, platform: "android", model: "Pixel 8"
    }, as: :json
    JSON.parse(response.body)
  end

  def auth_headers(tokens, device_uuid: DEVICE)
    { "Authorization" => "Bearer #{tokens.fetch('access_token')}", "X-Device-Id" => device_uuid }
  end

  def json
    JSON.parse(response.body)
  end
end

class ActionDispatch::IntegrationTest
  include ApiHelpers

  setup { Rack::Attack.reset! }
end
