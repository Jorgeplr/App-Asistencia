Rails.application.configure do
  config.enable_reloading = false
  config.eager_load = true
  config.consider_all_requests_local = false
  config.action_controller.perform_caching = true

  # En la LAN se usa HTTP plano (los teléfonos llaman a http://192.168.x.x:3010).
  # Detrás de un proxy con TLS: ASSUME_SSL=true y, si se desea, FORCE_SSL=true.
  config.assume_ssl = ENV.fetch("ASSUME_SSL", "false") == "true"
  config.force_ssl = ENV.fetch("FORCE_SSL", "false") == "true"
  config.ssl_options = { redirect: { exclude: ->(request) { request.path == "/up" } } }

  # Sin lista = se acepta cualquier Host (IP de la LAN). Para restringir:
  # ALLOWED_HOSTS="asistencia.empresa.com,192.168.1.50"
  allowed_hosts = ENV.fetch("ALLOWED_HOSTS", "").split(",").map(&:strip).reject(&:empty?)
  if allowed_hosts.any?
    config.hosts.concat(allowed_hosts)
    config.host_authorization = { exclude: ->(request) { request.path == "/up" } }
  end

  config.log_level = ENV.fetch("RAILS_LOG_LEVEL", "info")
  config.logger = ActiveSupport::Logger.new($stdout)
    .tap { |logger| logger.formatter = ::Logger::Formatter.new }
    .then { |logger| ActiveSupport::TaggedLogging.new(logger) }
  config.log_tags = [:request_id]
  config.silence_healthcheck_path = "/up"

  # Solid Queue sobre la base principal (tablas solid_queue_* en db/schema.rb).
  # El supervisor corre dentro de Puma con SOLID_QUEUE_IN_PUMA=true.
  config.active_job.queue_adapter = :solid_queue

  config.active_support.report_deprecations = false
  config.active_record.dump_schema_after_migration = false
  config.i18n.fallbacks = true

  config.action_dispatch.show_exceptions = :all
end
