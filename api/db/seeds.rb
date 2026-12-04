# Idempotente: se puede ejecutar varias veces. Las contraseñas sólo se fijan al crear.

# Admin desde el entorno: ninguna credencial queda en el repositorio.
email = ENV.fetch("ADMIN_EMAIL", "admin@asistencia.local")
password = ENV["ADMIN_PASSWORD"]
if password.blank?
  warn "[seeds] ADMIN_PASSWORD no está definido; no se creó ningún admin."
elsif AdminUser.exists?(email: email.strip.downcase)
  puts "[seeds] El admin #{email} ya existe."
else
  AdminUser.create!(email: email, password: password)
  puts "[seeds] Admin creado: #{email}"
end

site = Site.find_or_create_by!(name: "Matriz") do |s|
  s.latitude = -2.170998
  s.longitude = -79.922359
  s.radius_m = 150
  s.timezone = "America/Guayaquil"
end
puts "[seeds] Sede: #{site.name}"

[
  { code: "EMP001", first_name: "Ana", last_name: "Pérez", email: "ana@empresa.com", document_id: "0912345678" },
  { code: "EMP002", first_name: "Luis", last_name: "Mendoza", email: "luis@empresa.com", document_id: "0923456789" }
].each do |attrs|
  employee = Employee.find_or_create_by!(code: attrs[:code]) do |e|
    e.assign_attributes(attrs.except(:code))
    e.site = site
    e.password = "Empleado123!"
    e.active = true
  end
  puts "[seeds] Empleado: #{employee.code} #{employee.email}"
end
