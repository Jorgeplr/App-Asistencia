class AdminUser < ApplicationRecord
  has_secure_password

  normalizes :email, with: ->(email) { email.to_s.strip.downcase }

  validates :email, presence: true, uniqueness: true,
                    format: { with: URI::MailTo::EMAIL_REGEXP, message: "no es un correo válido" }
  validates :password, length: { minimum: 8 }, allow_nil: true
end
