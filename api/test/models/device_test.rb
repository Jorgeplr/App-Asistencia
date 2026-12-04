require "test_helper"

class DeviceTest < ActiveSupport::TestCase
  setup { @employee = create_employee }

  def new_device(uuid, **attrs)
    @employee.devices.new({ device_uuid: uuid, bound_at: Time.current }.merge(attrs))
  end

  test "only one active device per employee (validation)" do
    new_device("a").save!
    second = new_device("b")
    assert_not second.valid?
    assert_includes second.errors[:employee_id], "ya tiene un dispositivo activo"
  end

  test "partial unique index enforces one active device in the database" do
    new_device("a").save!
    assert_raises(ActiveRecord::RecordNotUnique) do
      Device.insert_all!([{ employee_id: @employee.id, device_uuid: "b", bound_at: Time.current,
                            created_at: Time.current, updated_at: Time.current }])
    end
  end

  test "a new device can be bound after revoking the previous one" do
    first = new_device("a")
    first.save!
    @employee.reset_device!
    assert first.reload.revoked?
    assert new_device("b").save
    assert_equal "b", @employee.active_device.device_uuid
  end

  test "validates platform" do
    assert_not new_device("a", platform: "symbian").valid?
    assert new_device("a", platform: "ios").valid?
  end
end
