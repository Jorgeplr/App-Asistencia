require "test_helper"

class Admin::PanelTest < ActionDispatch::IntegrationTest
  setup do
    @admin = AdminUser.create!(email: "rrhh@empresa.com", password: "supersecreta")
    @employee = create_employee(code: "EMP001", first_name: "Ana")
  end

  def sign_in
    post admin_session_path, params: { email: @admin.email, password: "supersecreta" }
  end

  def pending_enrollment!
    @employee.update!(consent_at: Time.current, consent_version: "2026-12", face_status: "pending")
    FaceTemplate::POSES.each do |pose|
      t = @employee.face_templates.new(pose: pose, status: "pending", embedding: unit_vector(0))
      t.photo.attach(io: StringIO.new(jpeg_bytes), filename: "#{pose}.jpg", content_type: "image/jpeg")
      t.save!
    end
  end

  test "anonymous visitors are redirected to login" do
    get admin_root_path
    assert_redirected_to new_admin_session_path

    get admin_attendance_records_path(format: :csv)
    assert_redirected_to new_admin_session_path
  end

  test "rejects wrong credentials" do
    post admin_session_path, params: { email: @admin.email, password: "incorrecta" }
    assert_response :unprocessable_entity
    assert_includes response.body, "incorrectos"
  end

  test "renders every section" do
    pending_enrollment!
    record = build_record(@employee, status: "flagged", rejection_reason: "accuracy_low")
    sign_in

    [
      admin_root_path, admin_employees_path, admin_employees_path(q: "ana"), admin_employee_path(@employee),
      new_admin_employee_path, edit_admin_employee_path(@employee), admin_enrollments_path,
      admin_enrollment_path(@employee), admin_sites_path, new_admin_site_path, edit_admin_site_path(@employee.site),
      admin_attendance_records_path, admin_attendance_records_path(status: "flagged", from: "2026-01-01", to: "2030-01-01"),
      admin_attendance_record_path(record)
    ].each do |path|
      get path
      assert_response :success, "#{path} respondió #{response.status}"
    end
  end

  test "approve enrollment" do
    pending_enrollment!
    sign_in
    post approve_admin_enrollment_path(@employee)

    assert_redirected_to admin_enrollments_path
    assert @employee.reload.face_approved?
    assert @employee.face_templates.all?(&:approved?)
    assert_equal [@admin.id], @employee.face_templates.pluck(:reviewed_by_id).uniq
  end

  test "reject enrollment" do
    pending_enrollment!
    sign_in
    post reject_admin_enrollment_path(@employee)
    assert @employee.reload.face_rejected?
  end

  test "photos require an admin session" do
    pending_enrollment!
    template = @employee.face_templates.first
    record = build_record(@employee)

    get admin_face_template_photo_path(template)
    assert_redirected_to new_admin_session_path
    get admin_attendance_record_photo_path(record)
    assert_redirected_to new_admin_session_path

    sign_in
    get admin_attendance_record_photo_path(record)
    assert_response :success
    assert_equal "image/jpeg", response.media_type
    assert_equal jpeg_bytes, response.body.b
  end

  test "public ActiveStorage routes are not mounted" do
    assert_not Rails.application.routes.routes.any? { |r| r.path.spec.to_s.start_with?("/rails/active_storage") }
  end

  test "manual approval stores the reviewer" do
    record = build_record(@employee, status: "rejected", rejection_reason: "face_mismatch")
    sign_in
    post approve_admin_attendance_record_path(record)

    record.reload
    assert record.verified?
    assert_equal @admin, record.reviewed_by
    assert record.reviewed_at.present?
  end

  test "CSV export respects filters" do
    build_record(@employee, status: "verified")
    build_record(@employee, status: "rejected", rejection_reason: "spoof_detected")
    sign_in

    get admin_attendance_records_path(format: :csv, status: "rejected")
    assert_response :success
    assert_equal "text/csv", response.media_type
    lines = response.body.delete_prefix("﻿").lines
    assert_equal 2, lines.size
    assert_includes lines.first, "Empleado"
    assert_includes lines.last, "spoof_detected"
  end

  test "XLSX export" do
    build_record(@employee, status: "verified")
    sign_in
    get admin_attendance_records_path(format: :xlsx)
    assert_response :success
    assert_equal "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", response.media_type
    assert response.body.start_with?("PK")
  end

  test "employee management: create, reset password, device and face" do
    sign_in
    post admin_employees_path, params: { employee: {
      code: "emp050", first_name: "Luis", last_name: "Mendoza", email: "luis50@empresa.com",
      password: "Empleado123!", site_id: @employee.site_id, active: "1"
    } }
    created = Employee.find_by!(code: "EMP050")
    assert_redirected_to admin_employee_path(created)

    created.devices.create!(device_uuid: "a", bound_at: Time.current)
    post reset_device_admin_employee_path(created)
    assert_nil created.reload.active_device

    post reset_password_admin_employee_path(created), params: { password: "NuevaClave1!" }
    assert created.reload.authenticate("NuevaClave1!")

    approve_face!(created)
    post reset_face_admin_employee_path(created)
    assert created.reload.face_none?
  end

  test "sites CRUD" do
    sign_in
    post admin_sites_path, params: { site: { name: "Norte", latitude: "-2.1", longitude: "-79.9", radius_m: "200", timezone: "America/Guayaquil" } }
    assert_redirected_to admin_sites_path
    site = Site.find_by!(name: "Norte")

    patch admin_site_path(site), params: { site: { radius_m: "300" } }
    assert_equal 300, site.reload.radius_m

    delete admin_site_path(site)
    assert_not Site.exists?(site.id)
  end

  test "employee page shows the approval callout with approve/reject when face is pending" do
    pending_enrollment!
    sign_in
    get admin_employee_path(@employee)
    assert_response :success
    assert_select ".review h3", /falta tu aprobación/
    assert_select "form[action=?]", approve_admin_enrollment_path(@employee, from: "employee")
    assert_select "form[action=?]", reject_admin_enrollment_path(@employee, from: "employee")
    assert_select ".tag.face-pending", "Por aprobar"
    assert_select ".photos figure", 3
    assert_select ".photos figcaption", /Detección del rostro/
  end

  test "approving from the employee page returns to the employee page" do
    pending_enrollment!
    sign_in
    post approve_admin_enrollment_path(@employee, from: "employee")
    assert_redirected_to admin_employee_path(@employee)
    assert @employee.reload.face_approved?
    follow_redirect!
    assert_select ".review", count: 0
    assert_select ".tag.face-approved", "Aprobado"
  end

  test "approving from the queue returns to the queue" do
    pending_enrollment!
    sign_in
    post approve_admin_enrollment_path(@employee)
    assert_redirected_to admin_enrollments_path
  end

  test "nav shows a badge with pending approvals and the queue lists thumbnails" do
    pending_enrollment!
    sign_in
    get admin_enrollments_path
    assert_select ".nav-link.active[aria-current=page]", /Aprobaciones/
    assert_select ".nav-badge", "1"
    assert_select ".queue-item .thumbs img", 3
  end

  test "site form keeps America/Guayaquil selected (Rails does not list it)" do
    site = @employee.site
    site.update!(timezone: "America/Guayaquil")
    sign_in
    get edit_admin_site_path(site)
    assert_response :success
    assert_select "select#site_timezone option[selected][value='America/Guayaquil']"
  end
end
