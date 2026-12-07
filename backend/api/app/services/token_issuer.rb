# Emite el par access + refresh. El refresh es opaco, se guarda como SHA256 y rota
# en cada uso (el anterior queda revocado). Si se presenta un refresh ya revocado
# se asume robo y se revocan todos los refresh activos de ese dispositivo.
class TokenIssuer
  class InvalidRefreshToken < StandardError; end
  class EmployeeInactive < StandardError; end

  class << self
    def issue(employee, device)
      _record, raw = RefreshToken.generate!(employee: employee, device: device)
      {
        access_token: JwtService.encode(employee_id: employee.id, device_id: device.id),
        refresh_token: raw,
        expires_in: JwtService::TTL.to_i,
        employee: EmployeePresenter.new(employee).as_json
      }
    end

    def rotate(raw_token, device_uuid:)
      token = RefreshToken.find_by_raw(raw_token)
      raise InvalidRefreshToken if token.nil?

      if token.revoked_at.present?
        # Fuera de la transacción: la revocación debe persistir aunque se levante el error.
        token.device.refresh_tokens.where(revoked_at: nil).update_all(revoked_at: Time.current)
        raise InvalidRefreshToken
      end

      RefreshToken.transaction do
        token.lock!
        raise InvalidRefreshToken if token.revoked_at.present?

        device = token.device
        raise InvalidRefreshToken unless token.usable?
        raise InvalidRefreshToken if device.revoked? || device.device_uuid != device_uuid.to_s

        employee = token.employee
        raise EmployeeInactive unless employee.active?

        token.revoke!
        issue(employee, device)
      end
    end
  end
end
