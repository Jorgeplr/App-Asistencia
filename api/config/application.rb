require_relative "boot"

require "rails"
require "active_model/railtie"
require "active_job/railtie"
require "active_record/railtie"
require "active_storage/engine"
require "action_controller/railtie"
require "action_view/railtie"
require "rails/test_unit/railtie"

Bundler.require(*Rails.groups)

module Asistencia
  class Application < Rails::Application
    config.load_defaults 8.0

    config.autoload_lib(ignore: %w[tasks])

    # Se guarda todo en UTC; la presentación usa la zona de la sede.
    config.time_zone = "America/Guayaquil"
    config.active_record.default_timezone = :utc

    config.i18n.default_locale = :es
    config.i18n.available_locales = %i[es en]

    # Las fotos (rostros) nunca se exponen por las rutas públicas de
    # ActiveStorage: se sirven sólo desde Admin::PhotosController.
    config.active_storage.draw_routes = false
    config.active_storage.service = :local
    # Sin libvips/imagemagick en la imagen: no analizamos ni generamos variantes.
    config.active_storage.analyzers = []
    config.active_storage.previewers = []

    config.middleware.use Rack::Attack

    config.generators do |g|
      g.system_tests = nil
      g.helper false
    end
  end
end
