module Admin
  class SitesController < BaseController
    before_action :set_site, only: %i[edit update destroy]

    def index
      @sites = Site.order(:name)
      @staff = Employee.group(:site_id).count
    end

    def new
      @site = Site.new(radius_m: 150, timezone: "America/Guayaquil", **coordinates_from_map)
    end

    def create
      @site = Site.new(site_params)
      if @site.save
        redirect_to admin_sites_path, notice: "Sede creada."
      else
        render :new, status: :unprocessable_entity
      end
    end

    def edit; end

    def update
      if @site.update(site_params)
        redirect_to admin_sites_path, notice: "Sede actualizada."
      else
        render :edit, status: :unprocessable_entity
      end
    end

    def destroy
      if @site.destroy
        redirect_to admin_sites_path, notice: "Sede eliminada."
      else
        redirect_to admin_sites_path, alert: "No se puede eliminar: #{@site.errors.full_messages.to_sentence}"
      end
    end

    private

    def set_site
      @site = Site.find(params[:id])
    end

    def site_params
      params.require(:site).permit(:name, :latitude, :longitude, :radius_m, :timezone, :shape, :polygon)
    end

    # "Crear sede aquí" en el mapa de Sedes: ?lat=&lng=. Valores inválidos se ignoran.
    def coordinates_from_map
      lat = Float(params[:lat], exception: false)
      lng = Float(params[:lng], exception: false)
      return {} unless lat&.between?(-90, 90) && lng&.between?(-180, 180)

      { latitude: lat.round(7), longitude: lng.round(7) }
    end
  end
end
