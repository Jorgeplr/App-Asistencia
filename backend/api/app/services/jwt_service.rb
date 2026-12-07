# Access tokens JWT HS256 de 15 minutos. Claims: sub = employee_id, did = device_id, exp.
class JwtService
  class Error < StandardError; end
  class Expired < Error; end
  class Invalid < Error; end

  ALGORITHM = "HS256".freeze
  TTL = 15.minutes

  class << self
    def encode(employee_id:, device_id:, now: Time.current)
      payload = { sub: employee_id, did: device_id, iat: now.to_i, exp: (now + TTL).to_i }
      JWT.encode(payload, secret, ALGORITHM)
    end

    def decode(token)
      payload, = JWT.decode(token.to_s, secret, true, algorithm: ALGORITHM, required_claims: %w[sub did exp])
      payload
    rescue JWT::ExpiredSignature
      raise Expired, "token expirado"
    rescue JWT::DecodeError => e
      raise Invalid, e.message
    end

    private

    def secret
      ENV["JWT_SECRET"].presence || Rails.application.secret_key_base
    end
  end
end
