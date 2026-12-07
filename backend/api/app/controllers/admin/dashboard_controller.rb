module Admin
  class DashboardController < BaseController
    def show
      today = Time.zone.now.all_day
      todays = AttendanceRecord.where(captured_at: today)

      checkins = todays.check_in.where.not(status: "rejected").group(:site_id).distinct.count(:employee_id)
      staff = Employee.active.group(:site_id).count
      @sites = Site.order(:name).map do |site|
        { site: site, checked_in: checkins.fetch(site.id, 0), staff: staff.fetch(site.id, 0) }
      end

      @map_records = todays.where.not(latitude: nil).where.not(longitude: nil)
                           .includes(:employee, :site).recent_first.limit(MapsHelper::OVERVIEW_LIMIT)

      @status_counts =AttendanceRecord::STATUSES.index_with(0).merge(todays.group(:status).count)
      @awaiting_review = AttendanceRecord.awaiting_review.includes(:employee, :site).recent_first.limit(20)
      @pending_enrollments = Employee.face_pending.count
    end
  end
end
