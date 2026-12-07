require "test_helper"

class FaceMatcherTest < ActiveSupport::TestCase
  setup do
    @employee = create_employee
    @employee.face_templates.create!(pose: "front", status: "approved", embedding: unit_vector(0))
    mixed = Array.new(128, 0.0).tap { |v| v[0] = 0.6; v[1] = 0.8 }
    @employee.face_templates.create!(pose: "left", status: "approved", embedding: mixed)
    @employee.face_templates.create!(pose: "right", status: "pending", embedding: unit_vector(1))
    @matcher = FaceMatcher.new(@employee)
  end

  test "dot product similarity" do
    assert_in_delta 1.0, FaceMatcher.similarity(unit_vector(0), unit_vector(0)), 1e-9
    assert_in_delta 0.0, FaceMatcher.similarity(unit_vector(0), unit_vector(1)), 1e-9
    assert_nil FaceMatcher.similarity([1.0], [1.0, 0.0])
  end

  test "best score is the max over approved templates only" do
    # contra eje 1: front=0, left=0.8, right(pending)=1 ignorado
    assert_in_delta 0.8, @matcher.best_score(unit_vector(1)), 1e-6
  end

  test "threshold from env (default 0.363)" do
    assert_in_delta 0.363, FaceMatcher.threshold, 1e-9
    assert @matcher.match?(0.363)
    assert_not @matcher.match?(0.36)
    assert_not @matcher.match?(nil)
  end

  test "nil when no approved templates" do
    assert_nil FaceMatcher.new(create_employee).best_score(unit_vector(0))
  end
end
