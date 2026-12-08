require "csv"

module Admin
  class AttendanceRecordsController < BaseController
    EXPORT_LIMIT = 50_000

    def index
      @filters = filter_params
      scope = filtered_scope

      respond_to do |format|
        format.html { @pagy, @records = pagy(scope) }
        format.csv do
          send_data csv_for(scope.limit(EXPORT_LIMIT)), filename: export_filename("csv"), type: "text/csv; charset=utf-8"
        end
        format.xlsx do
          @records = scope.limit(EXPORT_LIMIT)
          response.headers["Content-Disposition"] = %(attachment; filename="#{export_filename('xlsx')}")
          render xlsx: "index", filename: export_filename("xlsx")
        end
      end
    end

    def show
      @record = AttendanceRecord.includes(:employee, :site, :device, :reviewed_by, :created_by).find(params[:id])
    end

    # Marcación manual: RRHH la registra cuando el empleado olvidó marcar o el teléfono falló.
    def new
      @manual = ManualAttendance.new(employee_id: params[:employee_id], kind: params[:kind].presence || "check_in",
                                     date: params[:date].presence || Date.current)
    end

    def create
      @manual = ManualAttendance.new(params.require(:manual_attendance).permit(:employee_id, :kind, :date, :time, :reason))
      if @manual.save(current_admin)
        redirect_to return_to_param || admin_attendance_record_path(@manual.record), notice: "Marcación manual registrada."
      else
        render :new, status: :unprocessable_entity
      end
    end

    # Solo las manuales se pueden eliminar (las de la app son la evidencia de lo que pasó).
    def destroy
      record = AttendanceRecord.find(params[:id])
      unless record.manual?
        return redirect_to admin_attendance_record_path(record), alert: "Solo se pueden eliminar las marcaciones manuales."
      end

      employee = record.employee
      AttendanceRecord.transaction do
        record.destroy!
        ManualAttendance.reevaluate_after(record)
      end
      redirect_to admin_employee_path(employee), notice: "Marcación manual eliminada."
    end

    def approve
      record = AttendanceRecord.find(params[:id])
      if record.verified?
        redirect_to admin_attendance_record_path(record), alert: "La marcación ya está verificada."
      else
        record.approve_manually!(current_admin)
        redirect_to admin_attendance_record_path(record), notice: "Marcación aprobada manualmente."
      end
    end

    private

    def filter_params
      params.permit(:from, :to, :site_id, :employee_id, :status, :kind, :method).to_h.symbolize_keys
    end

    def filtered_scope
      scope = AttendanceRecord.includes(:employee, :site, :reviewed_by, :created_by).recent_first
      from = safe_date(@filters[:from])
      to = safe_date(@filters[:to])
      scope = scope.where(captured_at: from.in_time_zone.beginning_of_day..) if from
      scope = scope.where(captured_at: ..to.in_time_zone.end_of_day) if to
      scope = scope.where(site_id: @filters[:site_id]) if @filters[:site_id].present?
      scope = scope.where(employee_id: @filters[:employee_id]) if @filters[:employee_id].present?
      scope = scope.where(status: @filters[:status]) if AttendanceRecord::STATUSES.include?(@filters[:status])
      scope = scope.where(kind: @filters[:kind]) if AttendanceRecord::KINDS.include?(@filters[:kind])
      scope = scope.where(verification_method: AttendanceRecord::MANUAL) if @filters[:method] == AttendanceRecord::MANUAL
      scope
    end

    def safe_date(value)
      Date.iso8601(value.to_s) if value.present?
    rescue ArgumentError
      nil
    end

    def export_filename(ext)
      "marcaciones-#{Time.zone.now.strftime('%Y%m%d-%H%M')}.#{ext}"
    end

    def csv_for(records)
      # BOM para que Excel abra bien las tildes.
      "﻿" + CSV.generate do |csv|
        csv << AttendanceExport::HEADERS
        records.each { |record| csv << AttendanceExport.row(record) }
      end
    end
  end
end
