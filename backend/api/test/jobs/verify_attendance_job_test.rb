require "test_helper"

class VerifyAttendanceJobTest < ActiveJob::TestCase
  setup { @employee = approve_face!(create_employee) }

  test "verifies a pending record using the stored photo" do
    stub_face_ok
    record = build_record(@employee, offline: true)
    VerifyAttendanceJob.perform_now(record.id)
    assert record.reload.verified?
  end

  test "ignores records that are no longer pending" do
    stub = stub_face_ok
    record = build_record(@employee, status: "verified")
    VerifyAttendanceJob.perform_now(record.id)
    assert_not_requested stub
  end

  test "re-enqueues itself when face-service is unavailable" do
    stub_request(:post, FACE_URL).to_timeout
    record = build_record(@employee, offline: true)
    assert_enqueued_with(job: VerifyAttendanceJob, args: [record.id]) do
      VerifyAttendanceJob.perform_now(record.id)
    end
    assert record.reload.pending?
  end
end
