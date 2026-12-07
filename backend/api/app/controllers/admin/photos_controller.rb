module Admin
  # Único punto por el que salen las fotos de rostros: requiere sesión de admin.
  class PhotosController < BaseController
    def attendance_record
      send_photo AttendanceRecord.find(params[:id]).photo
    end

    def face_template
      send_photo FaceTemplate.find(params[:id]).photo
    end

    private

    def send_photo(attachment)
      return head(:not_found) unless attachment.attached?

      response.headers["Cache-Control"] = "private, no-store"
      send_data attachment.download,
                type: attachment.content_type.presence || "image/jpeg",
                disposition: "inline",
                filename: attachment.filename.to_s
    end
  end
end
