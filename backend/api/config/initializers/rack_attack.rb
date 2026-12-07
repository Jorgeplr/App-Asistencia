# Límites de peticiones. Contador en memoria del proceso (un solo contenedor).
class Rack::Attack
  self.cache.store = ActiveSupport::Cache::MemoryStore.new

  LOGIN_PATH = "/api/v1/auth/login".freeze
  ATTENDANCE_PATH = "/api/v1/attendance".freeze

  def self.login_identifier(req)
    identifier = req.params["identifier"]
    if identifier.blank? && req.media_type == "application/json"
      body = req.body.read
      req.body.rewind
      identifier = (JSON.parse(body)["identifier"] rescue nil)
    end
    identifier.to_s.strip.downcase.presence
  end

  def self.employee_key(req)
    token = req.get_header("HTTP_AUTHORIZATION").to_s[/\ABearer (.+)\z/, 1]
    payload = token && (JwtService.decode(token) rescue nil)
    payload ? "employee:#{payload['sub']}" : "ip:#{req.ip}"
  end

  throttle("login/ip", limit: 10, period: 60) do |req|
    req.ip if req.post? && req.path == LOGIN_PATH
  end

  throttle("login/identifier", limit: 10, period: 60) do |req|
    login_identifier(req) if req.post? && req.path == LOGIN_PATH
  end

  throttle("attendance/employee", limit: 20, period: 60) do |req|
    employee_key(req) if req.post? && req.path == ATTENDANCE_PATH
  end

  self.throttled_responder = lambda do |_request|
    body = { error: "rate_limited", message: "Demasiadas solicitudes. Intenta de nuevo en un minuto." }.to_json
    [429, { "content-type" => "application/json", "retry-after" => "60" }, [body]]
  end
end
