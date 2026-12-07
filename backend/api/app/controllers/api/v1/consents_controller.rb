module Api
  module V1
    class ConsentsController < BaseController
      before_action :authenticate_employee!

      def create
        details = {}
        details[:accepted] = "must_be_true" unless boolean_param(params[:accepted])
        details[:version] = "missing" if params[:version].blank?
        return render_validation_failed(details) if details.any?

        current_employee.update!(consent_at: Time.current, consent_version: params[:version].to_s.first(50))
        render json: EmployeePresenter.new(current_employee)
      end
    end
  end
end
