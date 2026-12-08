require "test_helper"

class Api::V1::AttendanceScheduleTest < ActionDispatch::IntegrationTest
  BIOMETRIC_OK = { passed: true, type: "fingerprint", security_level: "strong" }.to_json

  setup do
    @previous_method = ENV["ATTENDANCE_METHOD"]
    ENV["ATTENDANCE_METHOD"] = "fingerprint"
    @schedule = create_schedule(name: "Oficina", tolerance_min: 5)
    @employee = create_employee(work_schedule: @schedule)
    @tokens = login!(@employee)
  end

  teardown { ENV["ATTENDANCE_METHOD"] = @previous_method }

  def mark(kind)
    post "/api/v1/attendance", params: {
      kind: kind, client_uuid: SecureRandom.uuid, captured_at: Time.current.iso8601,
      latitude: "-2.170998", longitude: "-79.922359", accuracy_m: "12", mocked_location: "false",
      biometric: BIOMETRIC_OK, offline: "false"
    }, headers: auth_headers(@tokens)
  end

  test "/me exposes today's schedule and walks through lunch" do
    travel_to gye("2026-12-07 07:55") do
      get "/api/v1/me", headers: auth_headers(@tokens)
      assert_equal({ "name" => "Oficina", "tolerance_min" => 5,
                     "today" => { "start" => "08:00", "end" => "17:00", "lunch_start" => "13:00", "lunch_end" => "14:00" } },
                   json["schedule"])
      assert_equal false, json["lunch_done_today"]
      assert_equal "check_in", json["next_kind"]
    end

    steps = [["2026-12-07 08:12", "check_in", "lunch_out"], ["2026-12-07 13:00", "lunch_out", "lunch_in"],
             ["2026-12-07 14:20", "lunch_in", "check_out"], ["2026-12-07 16:50", "check_out", "check_in"]]
    steps.each do |at, kind, expected_next|
      travel_to(gye(at)) do
        mark(kind)
        assert_response :created
        get "/api/v1/me", headers: auth_headers(@tokens)
        assert_equal expected_next, json["next_kind"], "después de #{kind}"
      end
    end
    travel_to(gye("2026-12-07 16:51")) do
      get "/api/v1/me", headers: auth_headers(@tokens)
      assert json["lunch_done_today"]
    end
  end

  test "marks carry their punctuality" do
    travel_to gye("2026-12-07 08:12") do
      mark("check_in")
      assert_response :created
      assert_equal "late", json["punctuality"]
      assert_equal 12, json["punctuality_min"]
      assert_equal "2026-12-07T08:00:00-05:00", json["scheduled_at"]
    end
  end

  test "lunch kinds are accepted and saturday has no lunch" do
    travel_to gye("2026-12-12 08:00") do
      @tokens = login!(@employee) # el token del setup ya venció en esta fecha
      get "/api/v1/me", headers: auth_headers(@tokens)
      assert_nil json.dig("schedule", "today", "lunch_start")
      mark("check_in")
      get "/api/v1/me", headers: auth_headers(@tokens)
      assert_equal "check_out", json["next_kind"]
      mark("lunch_out")
      assert_response :created
      assert_equal "unscheduled", json["punctuality"]
    end
  end

  test "sunday is a day off" do
    travel_to gye("2026-12-13 10:00") do
      @tokens = login!(@employee)
      get "/api/v1/me", headers: auth_headers(@tokens)
      assert_equal "Oficina", json.dig("schedule", "name")
      assert_nil json.dig("schedule", "today")
    end
  end

  test "employees without schedule keep the old behavior" do
    other = create_employee
    tokens = login!(other, device_uuid: "22222222-2222-4222-8222-222222222222")
    get "/api/v1/me", headers: auth_headers(tokens, device_uuid: "22222222-2222-4222-8222-222222222222")
    assert_nil json["schedule"]
    assert_equal "check_in", json["next_kind"]
  end

  test "/me tells why today is off: holiday or absence" do
    Holiday.create!(date: Date.new(2026, 12, 25), name: "Navidad")
    Absence.create!(employee: @employee, kind: "vacation", starts_on: Date.new(2026, 12, 28), ends_on: Date.new(2026, 12, 31))

    travel_to gye("2026-12-25 09:00") do
      @tokens = login!(@employee)
      get "/api/v1/me", headers: auth_headers(@tokens)
      assert_equal({ "reason" => "holiday", "label" => "Feriado: Navidad" }, json["today_off"])
      assert_nil json.dig("schedule", "today")
      assert_equal "check_in", json["next_kind"]
    end

    travel_to gye("2026-12-28 09:00") do
      @tokens = login!(@employee)
      get "/api/v1/me", headers: auth_headers(@tokens)
      assert_equal({ "reason" => "absence", "label" => "Vacaciones" }, json["today_off"])
    end

    travel_to gye("2026-12-23 09:00") do
      @tokens = login!(@employee)
      get "/api/v1/me", headers: auth_headers(@tokens)
      assert_nil json["today_off"]
    end
  end
end
