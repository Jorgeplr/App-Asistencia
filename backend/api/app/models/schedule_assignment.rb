# Horario de un empleado desde una fecha. effective_from nulo = desde siempre; work_schedule nulo = sin horario.
# Lo escribe Employee al cambiar su horario (ver Employee#record_schedule_assignment).
class ScheduleAssignment < ApplicationRecord
  belongs_to :employee
  belongs_to :work_schedule, optional: true

  def applies_on?(date)
    effective_from.nil? || effective_from <= date
  end
end
