require "faraday"
require "faraday/multipart"

# Cliente del microservicio interno de rostros (docs/api/CONTRATO-API.md §1).
class FaceServiceClient
  class Error < StandardError; end

  # Problema con la imagen (422 no_face / multiple_faces, 413, 415). No se reintenta.
  class FaceError < Error
    attr_reader :code

    def initialize(code, message = nil)
      @code = code.to_s
      super(message || @code)
    end
  end

  # Timeout, conexión rechazada, 5xx o configuración inválida. Se reintenta con backoff.
  class Unavailable < Error; end

  Result = Data.define(:faces, :embedding, :det_score, :spoof_score, :box, :quality) do
    def quality_ok?
      !(quality.is_a?(Hash) && quality["ok"] == false)
    end

    def quality_issues
      quality.is_a?(Hash) ? Array(quality["issues"]) : []
    end
  end

  DEFAULT_TIMEOUT = 5
  STATUS_CODES = { 413 => "image_too_large", 415 => "unsupported_image", 422 => "no_face" }.freeze

  def initialize(base_url: ENV["FACE_SERVICE_URL"], api_key: ENV["INTERNAL_API_KEY"], timeout: DEFAULT_TIMEOUT)
    @base_url = base_url.to_s
    @api_key = api_key.to_s
    @timeout = timeout
  end

  def analyze(io, filename: "image.jpg", content_type: "image/jpeg")
    raise Unavailable, "FACE_SERVICE_URL no está configurado" if @base_url.empty?

    io.rewind if io.respond_to?(:rewind)
    part = Faraday::Multipart::FilePart.new(io, content_type.presence || "image/jpeg", filename.presence || "image.jpg")
    response = connection.post("analyze", { image: part })
    handle(response)
  rescue Faraday::TimeoutError, Faraday::ConnectionFailed, Faraday::SSLError => e
    raise Unavailable, "face-service no responde: #{e.class}"
  end

  private

  def handle(response)
    body = parse(response.body)

    case response.status
    when 200
      build_result(body)
    when 413, 415, 422
      raise FaceError.new(body["error"].presence || STATUS_CODES.fetch(response.status), body["message"])
    when 401
      raise Unavailable, "face-service rechazó la clave interna (revisar INTERNAL_API_KEY)"
    else
      raise Unavailable, "face-service respondió #{response.status}"
    end
  end

  def build_result(body)
    faces = body["faces"].to_i
    raise FaceError, "no_face" if faces.zero?
    raise FaceError, "multiple_faces" if faces > 1

    embedding = Array(body["embedding"]).map(&:to_f)
    raise Unavailable, "face-service devolvió un embedding vacío" if embedding.empty?

    Result.new(
      faces: faces,
      embedding: embedding,
      det_score: body["det_score"]&.to_f,
      spoof_score: body["spoof_score"]&.to_f,
      box: body["box"],
      quality: body["quality"].is_a?(Hash) ? body["quality"] : {}
    )
  end

  def parse(raw)
    raw.present? ? JSON.parse(raw) : {}
  rescue JSON::ParserError
    raise Unavailable, "face-service devolvió una respuesta inválida"
  end

  def connection
    @connection ||= Faraday.new(url: @base_url.end_with?("/") ? @base_url : "#{@base_url}/") do |f|
      f.request :multipart
      f.headers["X-Internal-Key"] = @api_key
      f.headers["Accept"] = "application/json"
      f.options.timeout = @timeout
      f.options.open_timeout = [@timeout, 3].min
    end
  end
end
