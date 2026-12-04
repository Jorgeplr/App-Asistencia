class AddVerificationMethodToAttendanceRecords < ActiveRecord::Migration[8.0]
  def change
    # Las marcaciones existentes se hicieron con reconocimiento facial.
    add_column :attendance_records, :verification_method, :string, null: false, default: "face"
    # Resultado de la biometría del celular: { "passed": true, "type": "fingerprint", ... }.
    add_column :attendance_records, :biometric, :jsonb, null: false, default: {}
  end
end
