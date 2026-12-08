require "test_helper"

class ManualAttendanceTest < ActiveSupport::TestCase
  setup do
    @admin = AdminUser.create!(email: "rrhh@empresa.com", password: "supersecreta")
    @employee = create_employee(work_schedule: create_schedule(tolerance_min: 5))
  end

  def manual(**attrs)
    ManualAttendance.new({ employee_id: @employee.id, kind: "check_in", date: "2026-12-07", time: "08:20",
                           reason: "Olvidó marcar" }.merge(attrs))
  end

  test "creates a verified manual mark in the site zone with punctuality and author" do
    form = manual
    assert form.save(@admin), form.errors.full_messages.to_sentence
    record = form.record
    assert record.manual?
    assert_equal "verified", record.status
    assert_equal gye("2026-12-07 08:20"), record.captured_at
    assert_equal ["late", 20], [record.punctuality, record.punctuality_min]
    assert_equal @admin, record.created_by
    assert_equal @admin, record.reviewed_by
    assert_equal "Olvidó marcar", record.manual_reason
    assert_nil record.latitude
  end

  test "requires reason, a valid time and not the future" do
    refute manual(reason: " ").save(@admin)
    refute manual(time: "25:00").save(@admin)
    travel_to gye("2026-12-07 08:00") do
      form = manual(time: "09:00")
      refute form.save(@admin)
      assert_includes form.errors[:time], "no puede ser posterior a la hora actual"
    end
  end

  test "re-evaluates the lunch return after adding the missing lunch exit" do
    lunch_in = build_record(@employee, kind: "lunch_in", captured_at: gye("2026-12-07 14:10"), status: "verified")
    PunctualityEvaluator.new(lunch_in).call
    lunch_in.save!
    assert_equal ["lunch_exceeded", 10], [lunch_in.punctuality, lunch_in.punctuality_min] # contra las 14:00

    assert manual(kind: "lunch_out", time: "13:30").save(@admin)
    lunch_in.reload
    assert_equal "on_time", lunch_in.punctuality # 13:30 + 60 min = 14:30
    assert_equal gye("2026-12-07 14:30"), lunch_in.scheduled_at
  end
end
