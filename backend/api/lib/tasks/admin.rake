namespace :admin do
  desc "Crea el admin de ADMIN_EMAIL/ADMIN_PASSWORD si todavía no existe (no cambia contraseñas)"
  task ensure: :environment do
    email = ENV["ADMIN_EMAIL"].to_s.strip.downcase
    password = ENV["ADMIN_PASSWORD"].to_s
    next if email.empty? || password.empty?
    next if AdminUser.exists?(email: email)

    AdminUser.create!(email: email, password: password)
    puts "[admin:ensure] Admin creado: #{email}"
  end
end
