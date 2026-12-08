require "test_helper"

class AbsenceTest < ActiveSupport::TestCase
  setup { @employee = create_employee }

  def absence(**attrs)
    Absence.new({ employee: @employee, kind: "vacation", starts_on: Date.new(2026, 12, 7), ends_on: Date.new(2026, 12, 11) }.merge(attrs))
  end

  test "valid range, day count and label" do
    a = absence
    assert a.valid?
    assert_equal 5, a.days_count
    assert_equal "Vacaciones", a.kind_label
    assert a.covers?(Date.new(2026, 12, 11))
    refute a.covers?(Date.new(2026, 12, 12))
  end

  test "end before start, other without reason and overlaps are invalid" do
    refute absence(ends_on: Date.new(2026, 12, 6)).valid?

    other = absence(kind: "other")
    refute other.valid?
    assert other.errors[:reason].any?

    absence.save!
    overlap = absence(starts_on: Date.new(2026, 12, 11), ends_on: Date.new(2026, 12, 12))
    refute overlap.valid?
    assert_match "Se cruza con otra ausencia", overlap.errors[:base].first
    assert absence(starts_on: Date.new(2026, 12, 12), ends_on: Date.new(2026, 12, 12)).valid?
  end

  test "document must be a pdf or image" do
    a = absence
    a.document.attach(io: StringIO.new("hola"), filename: "nota.txt", content_type: "text/plain")
    refute a.valid?
    assert_includes a.errors[:document], "debe ser PDF, JPG o PNG"
  end
end
