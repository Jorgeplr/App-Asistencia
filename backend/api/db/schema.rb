# This file is auto-generated from the current state of the database. Instead
# of editing this file, please use the migrations feature of Active Record to
# incrementally modify your database, and then regenerate this schema definition.
#
# This file is the source Rails uses to define your schema when running `bin/rails
# db:schema:load`. When creating a new database, `bin/rails db:schema:load` tends to
# be faster and is potentially less error prone than running all of your
# migrations from scratch. Old migrations may fail to apply correctly if those
# migrations use external dependencies or application code.
#
# It's strongly recommended that you check this file into your version control system.

ActiveRecord::Schema[8.0].define(version: 2026_12_08_150000) do
  # These are extensions that must be enabled in order to support this database
  enable_extension "pg_catalog.plpgsql"

  create_table "absences", force: :cascade do |t|
    t.bigint "employee_id", null: false
    t.string "kind", null: false
    t.date "starts_on", null: false
    t.date "ends_on", null: false
    t.text "reason"
    t.bigint "created_by_id"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["created_by_id"], name: "index_absences_on_created_by_id"
    t.index ["employee_id", "starts_on", "ends_on"], name: "index_absences_on_employee_id_and_starts_on_and_ends_on"
    t.index ["employee_id"], name: "index_absences_on_employee_id"
  end

  create_table "active_storage_attachments", force: :cascade do |t|
    t.string "name", null: false
    t.string "record_type", null: false
    t.bigint "record_id", null: false
    t.bigint "blob_id", null: false
    t.datetime "created_at", null: false
    t.index ["blob_id"], name: "index_active_storage_attachments_on_blob_id"
    t.index ["record_type", "record_id", "name", "blob_id"], name: "index_active_storage_attachments_uniqueness", unique: true
  end

  create_table "active_storage_blobs", force: :cascade do |t|
    t.string "key", null: false
    t.string "filename", null: false
    t.string "content_type"
    t.text "metadata"
    t.string "service_name", null: false
    t.bigint "byte_size", null: false
    t.string "checksum"
    t.datetime "created_at", null: false
    t.index ["key"], name: "index_active_storage_blobs_on_key", unique: true
  end

  create_table "active_storage_variant_records", force: :cascade do |t|
    t.bigint "blob_id", null: false
    t.string "variation_digest", null: false
    t.index ["blob_id", "variation_digest"], name: "index_active_storage_variant_records_uniqueness", unique: true
  end

  create_table "admin_users", force: :cascade do |t|
    t.string "email", null: false
    t.string "password_digest", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["email"], name: "index_admin_users_on_email", unique: true
  end

  create_table "attendance_records", force: :cascade do |t|
    t.bigint "employee_id", null: false
    t.bigint "site_id", null: false
    t.bigint "device_id"
    t.string "kind", null: false
    t.string "client_uuid", null: false
    t.datetime "captured_at", null: false
    t.datetime "received_at", null: false
    t.decimal "latitude", precision: 10, scale: 7
    t.decimal "longitude", precision: 10, scale: 7
    t.float "accuracy_m"
    t.boolean "mocked_location", default: false, null: false
    t.float "distance_m"
    t.boolean "within_geofence"
    t.jsonb "liveness", default: {}, null: false
    t.float "spoof_score"
    t.float "match_score"
    t.string "status", default: "pending", null: false
    t.string "rejection_reason"
    t.boolean "offline", default: false, null: false
    t.bigint "reviewed_by_id"
    t.datetime "reviewed_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "verification_method", default: "face", null: false
    t.jsonb "biometric", default: {}, null: false
    t.string "punctuality"
    t.integer "punctuality_min"
    t.datetime "scheduled_at"
    t.text "manual_reason"
    t.bigint "created_by_id"
    t.index ["created_by_id"], name: "index_attendance_records_on_created_by_id"
    t.index ["device_id"], name: "index_attendance_records_on_device_id"
    t.index ["employee_id", "captured_at"], name: "index_attendance_records_on_employee_id_and_captured_at"
    t.index ["employee_id", "client_uuid"], name: "index_attendance_records_on_employee_id_and_client_uuid", unique: true
    t.index ["employee_id"], name: "index_attendance_records_on_employee_id"
    t.index ["reviewed_by_id"], name: "index_attendance_records_on_reviewed_by_id"
    t.index ["site_id", "captured_at"], name: "index_attendance_records_on_site_id_and_captured_at"
    t.index ["site_id"], name: "index_attendance_records_on_site_id"
    t.index ["status", "captured_at"], name: "index_attendance_records_on_status_and_captured_at"
  end

  create_table "devices", force: :cascade do |t|
    t.bigint "employee_id", null: false
    t.string "device_uuid", null: false
    t.string "platform"
    t.string "model"
    t.datetime "bound_at", null: false
    t.datetime "revoked_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["device_uuid"], name: "index_devices_on_device_uuid"
    t.index ["employee_id"], name: "index_devices_on_employee_id"
    t.index ["employee_id"], name: "index_devices_one_active_per_employee", unique: true, where: "(revoked_at IS NULL)"
  end

  create_table "employees", force: :cascade do |t|
    t.string "code", null: false
    t.string "document_id"
    t.string "first_name", null: false
    t.string "last_name", null: false
    t.string "email", null: false
    t.string "password_digest", null: false
    t.bigint "site_id", null: false
    t.boolean "active", default: true, null: false
    t.string "face_status", default: "none", null: false
    t.datetime "consent_at"
    t.string "consent_version"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.bigint "work_schedule_id"
    t.index ["code"], name: "index_employees_on_code", unique: true
    t.index ["document_id"], name: "index_employees_on_document_id"
    t.index ["email"], name: "index_employees_on_email", unique: true
    t.index ["face_status"], name: "index_employees_on_face_status"
    t.index ["site_id"], name: "index_employees_on_site_id"
    t.index ["work_schedule_id"], name: "index_employees_on_work_schedule_id"
  end

  create_table "face_templates", force: :cascade do |t|
    t.bigint "employee_id", null: false
    t.float "embedding", default: [], null: false, array: true
    t.float "det_score"
    t.float "spoof_score"
    t.jsonb "quality", default: {}, null: false
    t.string "pose", null: false
    t.string "status", default: "pending", null: false
    t.bigint "reviewed_by_id"
    t.datetime "reviewed_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["employee_id", "status"], name: "index_face_templates_on_employee_id_and_status"
    t.index ["employee_id"], name: "index_face_templates_on_employee_id"
    t.index ["reviewed_by_id"], name: "index_face_templates_on_reviewed_by_id"
  end

  create_table "holidays", force: :cascade do |t|
    t.date "date", null: false
    t.string "name", null: false
    t.bigint "site_id"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["date"], name: "index_holidays_on_date_national", unique: true, where: "(site_id IS NULL)"
    t.index ["site_id", "date"], name: "index_holidays_on_site_and_date", unique: true, where: "(site_id IS NOT NULL)"
    t.index ["site_id"], name: "index_holidays_on_site_id"
  end

  create_table "refresh_tokens", force: :cascade do |t|
    t.bigint "employee_id", null: false
    t.bigint "device_id", null: false
    t.string "token_digest", null: false
    t.datetime "expires_at", null: false
    t.datetime "revoked_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["device_id"], name: "index_refresh_tokens_on_device_id"
    t.index ["employee_id"], name: "index_refresh_tokens_on_employee_id"
    t.index ["token_digest"], name: "index_refresh_tokens_on_token_digest", unique: true
  end

  create_table "schedule_assignments", force: :cascade do |t|
    t.bigint "employee_id", null: false
    t.bigint "work_schedule_id"
    t.date "effective_from"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["employee_id", "effective_from"], name: "index_schedule_assignments_on_employee_id_and_effective_from", unique: true
    t.index ["employee_id"], name: "index_schedule_assignments_on_employee_id"
    t.index ["work_schedule_id"], name: "index_schedule_assignments_on_work_schedule_id"
  end

  create_table "sites", force: :cascade do |t|
    t.string "name", null: false
    t.decimal "latitude", precision: 10, scale: 7, null: false
    t.decimal "longitude", precision: 10, scale: 7, null: false
    t.integer "radius_m", default: 150, null: false
    t.string "timezone", default: "America/Guayaquil", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "shape", default: "circle", null: false
    t.jsonb "polygon"
    t.index ["name"], name: "index_sites_on_name", unique: true
  end

  create_table "solid_queue_batch_executions", force: :cascade do |t|
    t.bigint "job_id", null: false
    t.bigint "batch_id", null: false
    t.datetime "created_at", null: false
    t.index ["batch_id"], name: "index_solid_queue_batch_executions_on_batch_id"
    t.index ["job_id"], name: "index_solid_queue_batch_executions_on_job_id", unique: true
  end

  create_table "solid_queue_batches", force: :cascade do |t|
    t.string "active_job_batch_id"
    t.string "description"
    t.text "on_finish"
    t.text "on_success"
    t.text "on_failure"
    t.text "metadata"
    t.integer "total_jobs", default: 0, null: false
    t.integer "completed_jobs", default: 0, null: false
    t.integer "failed_jobs", default: 0, null: false
    t.datetime "enqueued_at"
    t.datetime "finished_at"
    t.datetime "failed_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["active_job_batch_id"], name: "index_solid_queue_batches_on_active_job_batch_id", unique: true
    t.index ["finished_at"], name: "index_solid_queue_batches_on_finished_at"
  end

  create_table "solid_queue_blocked_executions", force: :cascade do |t|
    t.bigint "job_id", null: false
    t.string "queue_name", null: false
    t.integer "priority", default: 0, null: false
    t.string "concurrency_key", null: false
    t.datetime "expires_at", null: false
    t.datetime "created_at", null: false
    t.index ["concurrency_key", "priority", "job_id"], name: "index_solid_queue_blocked_executions_for_release"
    t.index ["expires_at", "concurrency_key"], name: "index_solid_queue_blocked_executions_for_maintenance"
    t.index ["job_id"], name: "index_solid_queue_blocked_executions_on_job_id", unique: true
  end

  create_table "solid_queue_claimed_executions", force: :cascade do |t|
    t.bigint "job_id", null: false
    t.bigint "process_id"
    t.datetime "created_at", null: false
    t.index ["job_id"], name: "index_solid_queue_claimed_executions_on_job_id", unique: true
    t.index ["process_id", "job_id"], name: "index_solid_queue_claimed_executions_on_process_id_and_job_id"
  end

  create_table "solid_queue_failed_executions", force: :cascade do |t|
    t.bigint "job_id", null: false
    t.text "error"
    t.datetime "created_at", null: false
    t.index ["job_id"], name: "index_solid_queue_failed_executions_on_job_id", unique: true
  end

  create_table "solid_queue_jobs", force: :cascade do |t|
    t.string "queue_name", null: false
    t.string "class_name", null: false
    t.text "arguments"
    t.integer "priority", default: 0, null: false
    t.string "active_job_id"
    t.datetime "scheduled_at"
    t.datetime "finished_at"
    t.string "concurrency_key"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.bigint "batch_id"
    t.index ["active_job_id"], name: "index_solid_queue_jobs_on_active_job_id"
    t.index ["batch_id"], name: "index_solid_queue_jobs_on_batch_id"
    t.index ["class_name"], name: "index_solid_queue_jobs_on_class_name"
    t.index ["finished_at"], name: "index_solid_queue_jobs_on_finished_at"
    t.index ["queue_name", "finished_at"], name: "index_solid_queue_jobs_for_filtering"
    t.index ["scheduled_at", "finished_at"], name: "index_solid_queue_jobs_for_alerting"
  end

  create_table "solid_queue_pauses", force: :cascade do |t|
    t.string "queue_name", null: false
    t.datetime "created_at", null: false
    t.index ["queue_name"], name: "index_solid_queue_pauses_on_queue_name", unique: true
  end

  create_table "solid_queue_processes", force: :cascade do |t|
    t.string "kind", null: false
    t.datetime "last_heartbeat_at", null: false
    t.bigint "supervisor_id"
    t.integer "pid", null: false
    t.string "hostname"
    t.text "metadata"
    t.datetime "created_at", null: false
    t.string "name", null: false
    t.index ["last_heartbeat_at"], name: "index_solid_queue_processes_on_last_heartbeat_at"
    t.index ["name", "supervisor_id"], name: "index_solid_queue_processes_on_name_and_supervisor_id", unique: true
    t.index ["supervisor_id"], name: "index_solid_queue_processes_on_supervisor_id"
  end

  create_table "solid_queue_ready_executions", force: :cascade do |t|
    t.bigint "job_id", null: false
    t.string "queue_name", null: false
    t.integer "priority", default: 0, null: false
    t.datetime "created_at", null: false
    t.index ["job_id"], name: "index_solid_queue_ready_executions_on_job_id", unique: true
    t.index ["priority", "job_id"], name: "index_solid_queue_poll_all"
    t.index ["queue_name", "priority", "job_id"], name: "index_solid_queue_poll_by_queue"
  end

  create_table "solid_queue_recurring_executions", force: :cascade do |t|
    t.bigint "job_id", null: false
    t.string "task_key", null: false
    t.datetime "run_at", null: false
    t.datetime "created_at", null: false
    t.index ["job_id"], name: "index_solid_queue_recurring_executions_on_job_id", unique: true
    t.index ["task_key", "run_at"], name: "index_solid_queue_recurring_executions_on_task_key_and_run_at", unique: true
  end

  create_table "solid_queue_recurring_tasks", force: :cascade do |t|
    t.string "key", null: false
    t.string "schedule", null: false
    t.string "command", limit: 2048
    t.string "class_name"
    t.text "arguments"
    t.string "queue_name"
    t.integer "priority", default: 0
    t.boolean "static", default: true, null: false
    t.text "description"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["key"], name: "index_solid_queue_recurring_tasks_on_key", unique: true
    t.index ["static"], name: "index_solid_queue_recurring_tasks_on_static"
  end

  create_table "solid_queue_scheduled_executions", force: :cascade do |t|
    t.bigint "job_id", null: false
    t.string "queue_name", null: false
    t.integer "priority", default: 0, null: false
    t.datetime "scheduled_at", null: false
    t.datetime "created_at", null: false
    t.index ["job_id"], name: "index_solid_queue_scheduled_executions_on_job_id", unique: true
    t.index ["scheduled_at", "priority", "job_id"], name: "index_solid_queue_dispatch_all"
  end

  create_table "solid_queue_semaphores", force: :cascade do |t|
    t.string "key", null: false
    t.integer "value", default: 1, null: false
    t.datetime "expires_at", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["expires_at"], name: "index_solid_queue_semaphores_on_expires_at"
    t.index ["key", "value"], name: "index_solid_queue_semaphores_on_key_and_value"
    t.index ["key"], name: "index_solid_queue_semaphores_on_key", unique: true
  end

  create_table "work_schedule_days", force: :cascade do |t|
    t.bigint "work_schedule_id", null: false
    t.integer "wday", null: false
    t.integer "start_min", null: false
    t.integer "end_min", null: false
    t.integer "lunch_start_min"
    t.integer "lunch_end_min"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["work_schedule_id", "wday"], name: "index_work_schedule_days_on_work_schedule_id_and_wday", unique: true
    t.index ["work_schedule_id"], name: "index_work_schedule_days_on_work_schedule_id"
  end

  create_table "work_schedules", force: :cascade do |t|
    t.string "name", null: false
    t.integer "tolerance_min", default: 5, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["name"], name: "index_work_schedules_on_name", unique: true
  end

  add_foreign_key "absences", "admin_users", column: "created_by_id", on_delete: :nullify
  add_foreign_key "absences", "employees", on_delete: :cascade
  add_foreign_key "active_storage_attachments", "active_storage_blobs", column: "blob_id"
  add_foreign_key "active_storage_variant_records", "active_storage_blobs", column: "blob_id"
  add_foreign_key "attendance_records", "admin_users", column: "created_by_id"
  add_foreign_key "attendance_records", "admin_users", column: "reviewed_by_id"
  add_foreign_key "attendance_records", "devices"
  add_foreign_key "attendance_records", "employees"
  add_foreign_key "attendance_records", "sites"
  add_foreign_key "devices", "employees"
  add_foreign_key "employees", "sites"
  add_foreign_key "employees", "work_schedules"
  add_foreign_key "face_templates", "admin_users", column: "reviewed_by_id"
  add_foreign_key "face_templates", "employees"
  add_foreign_key "holidays", "sites", on_delete: :cascade
  add_foreign_key "refresh_tokens", "devices"
  add_foreign_key "refresh_tokens", "employees"
  add_foreign_key "schedule_assignments", "employees", on_delete: :cascade
  add_foreign_key "schedule_assignments", "work_schedules"
  add_foreign_key "solid_queue_batch_executions", "solid_queue_batches", column: "batch_id", on_delete: :cascade
  add_foreign_key "solid_queue_batch_executions", "solid_queue_jobs", column: "job_id", on_delete: :cascade
  add_foreign_key "solid_queue_blocked_executions", "solid_queue_jobs", column: "job_id", on_delete: :cascade
  add_foreign_key "solid_queue_claimed_executions", "solid_queue_jobs", column: "job_id", on_delete: :cascade
  add_foreign_key "solid_queue_failed_executions", "solid_queue_jobs", column: "job_id", on_delete: :cascade
  add_foreign_key "solid_queue_ready_executions", "solid_queue_jobs", column: "job_id", on_delete: :cascade
  add_foreign_key "solid_queue_recurring_executions", "solid_queue_jobs", column: "job_id", on_delete: :cascade
  add_foreign_key "solid_queue_scheduled_executions", "solid_queue_jobs", column: "job_id", on_delete: :cascade
  add_foreign_key "work_schedule_days", "work_schedules", on_delete: :cascade
end
