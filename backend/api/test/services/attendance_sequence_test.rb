require "test_helper"

class AttendanceSequenceTest < ActiveSupport::TestCase
  test "follows entry, lunch and exit" do
    assert_equal "check_in", AttendanceSequence.next_kind(nil, lunch_pending: true)
    assert_equal "lunch_out", AttendanceSequence.next_kind("check_in", lunch_pending: true)
    assert_equal "check_out", AttendanceSequence.next_kind("check_in", lunch_pending: false)
    assert_equal "lunch_in", AttendanceSequence.next_kind("lunch_out", lunch_pending: false)
    assert_equal "check_out", AttendanceSequence.next_kind("lunch_in", lunch_pending: false)
    assert_equal "check_in", AttendanceSequence.next_kind("check_out", lunch_pending: true)
  end
end
