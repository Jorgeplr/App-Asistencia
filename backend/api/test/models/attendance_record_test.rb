require "test_helper"

class AttendanceRecordTest < ActiveSupport::TestCase
  test "client_uuid is unique per employee" do
    employee = create_employee
    record = build_record(employee)
    dup = employee.attendance_records.new(record.attributes.except("id", "created_at", "updated_at"))
    dup.photo.attach(io: StringIO.new("x"), filename: "a.jpg", content_type: "image/jpeg")
    assert_not dup.valid?
    assert dup.errors.of_kind?(:client_uuid, :taken)

    other = create_employee
    assert build_record(other, client_uuid: record.client_uuid).persisted?
  end

  test "requires photo, valid kind and status" do
    record = AttendanceRecord.new(kind: "lunch", status: "weird")
    assert_not record.valid?
    assert record.errors[:photo].any?
    assert record.errors[:kind].any?
    assert record.errors[:status].any?
  end
end
