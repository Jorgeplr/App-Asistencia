class EmployeePresenter
  def initialize(employee)
    @employee = employee
  end

  def as_json(*)
    site = @employee.site
    tz = site.time_zone
    last = @employee.last_attendance

    {
      id: @employee.id,
      code: @employee.code,
      first_name: @employee.first_name,
      last_name: @employee.last_name,
      email: @employee.email,
      attendance_method: AttendanceMethod.current,
      face_status: @employee.face_status,
      consent_at: @employee.consent_at&.in_time_zone(tz)&.iso8601,
      site: {
        id: site.id,
        name: site.name,
        latitude: site.latitude.to_f,
        longitude: site.longitude.to_f,
        radius_m: site.radius_m,
        shape: site.shape,
        polygon: site.polygon&.map { |lat, lng| [lat.to_f, lng.to_f] },
        timezone: site.timezone
      },
      last_attendance: last && AttendanceRecordPresenter.new(last).as_json,
      next_kind: @employee.next_kind
    }
  end
end
