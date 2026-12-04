Rails.application.configure do
  config.enable_reloading = true
  config.eager_load = false
  config.consider_all_requests_local = true
  config.server_timing = true

  config.action_controller.perform_caching = false
  config.active_record.migration_error = :page_load
  config.active_record.verbose_query_logs = true

  config.active_support.deprecation = :log
  config.active_support.disallowed_deprecation = :raise

  # En desarrollo los jobs corren en memoria (no requiere el supervisor de Solid Queue).
  config.active_job.queue_adapter = :async

  # Teléfonos en la LAN entran por IP; desarrollo ya acepta cualquier IP.
  config.hosts << /.*/ if ENV["DISABLE_HOST_CHECK"] == "true"
end
