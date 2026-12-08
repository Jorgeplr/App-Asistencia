class AttendanceRecordPresenter
  def initialize(record)
    @record = record
  end

  def as_json(*)
    tz = @record.time_zone

    {
      id: @record.id,
      client_uuid: @record.client_uuid,
      kind: @record.kind,
      verification_method: @record.verification_method,
      status: @record.status,
      rejection_reason: @record.rejection_reason,
      captured_at: @record.captured_at&.in_time_zone(tz)&.iso8601,
      received_at: @record.received_at&.in_time_zone(tz)&.iso8601,
      within_geofence: @record.within_geofence,
      distance_m: @record.distance_m&.round(1),
      match_score: @record.match_score&.round(3),
      spoof_score: @record.spoof_score&.round(3),
      offline: @record.offline,
      punctuality: @record.punctuality,
      punctuality_min: @record.punctuality_min,
      scheduled_at: @record.scheduled_at&.in_time_zone(tz)&.iso8601
    }
  end
end
