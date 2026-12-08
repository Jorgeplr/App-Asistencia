require "csv"

module Admin
  class TimesheetsController < BaseController
    def index
      @filters = params.permit(:from, :to, :site_id, :employee_id).to_h.symbolize_keys
      @from, @to, @range_note = date_range
      @timesheet = Timesheet.new(from: @from, to: @to, site_id: @filters[:site_id], employee_id: @filters[:employee_id])

      respond_to do |format|
        format.html
        format.csv do
          send_data csv, filename: export_filename("csv"), type: "text/csv; charset=utf-8"
        end
        format.xlsx do
          response.headers["Content-Disposition"] = %(attachment; filename="#{export_filename('xlsx')}")
          render xlsx: "index", filename: export_filename("xlsx")
        end
      end
    end

    private

    # Por defecto la semana actual (lunes → hoy). Máximo Timesheet::MAX_DAYS días y nunca después de hoy.
    def date_range
      today = Date.current
      from = safe_date(@filters[:from]) || today.beginning_of_week
      to = [safe_date(@filters[:to]) || today, today].min
      from, to = to, from if from > to
      note = nil
      if (to - from).to_i + 1 > Timesheet::MAX_DAYS
        from = to - (Timesheet::MAX_DAYS - 1)
        note = "El reporte abarca como máximo #{Timesheet::MAX_DAYS} días: se muestra desde el #{I18n.l(from, format: '%d/%m/%Y')}."
      end
      [from, to, note]
    end

    def safe_date(value)
      Date.iso8601(value.to_s) if value.present?
    rescue ArgumentError
      nil
    end

    def export_filename(ext)
      "horas-#{@from.strftime('%Y%m%d')}-#{@to.strftime('%Y%m%d')}.#{ext}"
    end

    def csv
      "﻿" + CSV.generate do |rows|
        rows << TimesheetExport::HEADERS
        @timesheet.days.each { |day| rows << TimesheetExport.row(day) }
      end
    end
  end
end
