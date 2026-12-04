module Api
  module V1
    class MeController < BaseController
      before_action :authenticate_employee!

      def show
        render json: EmployeePresenter.new(current_employee)
      end
    end
  end
end
