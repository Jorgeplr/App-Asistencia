require "test_helper"

class Admin::TimesheetsTest < ActionDispatch::IntegrationTest
  setup do
    AdminUser.create!(email: "rrhh@empresa.com", password: "supersecreta")
    post admin_session_path, params: { email: "rrhh@empresa.com", password: "supersecreta" }
    @employee = create_employee(first_name: "Luis", last_name: "Mendoza", work_schedule: create_schedule)
    [["check_in", "2026-12-07 08:12"], ["lunch_out", "2026-12-07 13:00"], ["lunch_in", "2026-12-07 14:00"],
     ["check_out", "2026-12-07 17:00"]].each do |kind, at|
      record = build_record(@employee, kind: kind, captured_at: gye(at), status: "verified")
      PunctualityEvaluator.new(record).call
      record.save!
    end
  end

  test "shows the summary and the daily detail" do
    travel_to gye("2026-12-09 20:00") do
      get admin_timesheets_path(from: "2026-12-07", to: "2026-12-08")
    end
    assert_response :success
    assert_select "table.timesheet-summary td", text: /Luis Mendoza/
    assert_select "table.timesheet-summary td.num", text: "7 h 48 min"
    assert_select "td .tag.late", text: /Atraso 12 min/
    assert_select "td .tag.complete", text: "Completo"
    assert_select "td .tag.absent", text: "Falta"
  end

  test "ranges are capped and never go past today" do
    travel_to gye("2026-12-09 12:00") do
      get admin_timesheets_path(from: "2026-01-01", to: "2027-01-01")
    end
    assert_response :success
    assert_select "#to[value='2026-12-09']"
    assert_select ".flash", text: /como máximo 62 días/
  end

  test "exports csv and excel" do
    travel_to gye("2026-12-09 20:00") do
      get admin_timesheets_path(from: "2026-12-07", to: "2026-12-07", format: :csv)
      assert_response :success
      rows = CSV.parse(response.body.delete_prefix("﻿"))
      assert_equal TimesheetExport::HEADERS, rows.first
      assert_equal ["2026-12-07", "Lunes", @employee.code], rows[1].first(3)
      assert_equal "7:48", rows[1][10]

      get admin_timesheets_path(from: "2026-12-07", to: "2026-12-07", format: :xlsx)
      assert_response :success
      assert_match(/horas-20261207-20261207\.xlsx/, response.headers["Content-Disposition"])
    end
  end

  test "records list shows punctuality and the new kinds" do
    get admin_attendance_records_path
    assert_select "td .tag.late", text: /Atraso 12 min/
    assert_select "td", text: "Salida a almuerzo"
    assert_select "#kind option", text: "Regreso de almuerzo"
  end
end
