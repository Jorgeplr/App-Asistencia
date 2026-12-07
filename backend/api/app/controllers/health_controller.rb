class HealthController < ActionController::API
  def show
    ActiveRecord::Base.connection.verify!
    render json: { status: "ok", time: Time.current.iso8601 }
  rescue StandardError => e
    render json: { status: "error", error: e.message }, status: :service_unavailable
  end
end
