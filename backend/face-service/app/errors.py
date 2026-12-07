"""Errores con formato del contrato: { "error": "<codigo>", "message": "<texto en español>" }."""
from __future__ import annotations

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException


class ServiceError(Exception):
    def __init__(self, status: int, code: str, message: str) -> None:
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message


def unauthorized() -> ServiceError:
    return ServiceError(401, "unauthorized", "Clave interna ausente o inválida.")


def server_misconfigured() -> ServiceError:
    return ServiceError(503, "server_misconfigured", "INTERNAL_API_KEY no está configurada en el servicio.")


def invalid_request(message: str) -> ServiceError:
    return ServiceError(400, "invalid_request", message)


def image_too_large(limit_bytes: int) -> ServiceError:
    mb = limit_bytes / (1024 * 1024)
    return ServiceError(413, "image_too_large", f"La imagen supera el máximo permitido ({mb:g} MB).")


def unsupported_image() -> ServiceError:
    return ServiceError(415, "unsupported_image", "La imagen no es un JPEG/PNG válido.")


def no_face() -> ServiceError:
    return ServiceError(422, "no_face", "No se detectó ningún rostro en la imagen.")


def multiple_faces() -> ServiceError:
    return ServiceError(422, "multiple_faces", "Se detectó más de un rostro; debe aparecer una sola persona.")


def _body(code: str, message: str) -> dict:
    return {"error": code, "message": message}


_HTTP_CODES = {
    404: ("not_found", "Recurso no encontrado."),
    405: ("method_not_allowed", "Método no permitido."),
}


def register_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(ServiceError)
    async def _service_error(_: Request, exc: ServiceError) -> JSONResponse:
        return JSONResponse(status_code=exc.status, content=_body(exc.code, exc.message))

    @app.exception_handler(StarletteHTTPException)
    async def _http_error(_: Request, exc: StarletteHTTPException) -> JSONResponse:
        code, message = _HTTP_CODES.get(exc.status_code, ("http_error", str(exc.detail)))
        return JSONResponse(status_code=exc.status_code, content=_body(code, message), headers=exc.headers)

    @app.exception_handler(RequestValidationError)
    async def _validation_error(_: Request, exc: RequestValidationError) -> JSONResponse:
        return JSONResponse(status_code=400, content=_body("invalid_request", "Solicitud inválida."))

    @app.exception_handler(Exception)
    async def _unexpected(_: Request, exc: Exception) -> JSONResponse:
        return JSONResponse(status_code=500, content=_body("internal_error", "Error interno del servicio."))
