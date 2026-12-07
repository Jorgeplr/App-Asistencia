require "digest"

class RefreshToken < ApplicationRecord
  TTL = 30.days

  belongs_to :employee
  belongs_to :device

  scope :usable, -> { where(revoked_at: nil).where("expires_at > ?", Time.current) }

  def self.digest(raw)
    Digest::SHA256.hexdigest(raw.to_s)
  end

  def self.find_by_raw(raw)
    return nil if raw.blank?

    find_by(token_digest: digest(raw))
  end

  # Devuelve [registro, token_en_claro]. El token en claro nunca se guarda.
  def self.generate!(employee:, device:)
    raw = SecureRandom.urlsafe_base64(48)
    record = create!(employee: employee, device: device, token_digest: digest(raw), expires_at: TTL.from_now)
    [record, raw]
  end

  def usable?
    revoked_at.nil? && expires_at.future?
  end

  def revoke!
    update!(revoked_at: Time.current) if revoked_at.nil?
  end
end
