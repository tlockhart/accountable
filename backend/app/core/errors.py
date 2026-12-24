from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse


class ApiError(Exception):
    def __init__(self, status: int, detail: str, fields: dict | None = None, **extra):
        self.status = status
        self.detail = detail
        self.fields = fields or {}
        self.extra = extra


def not_found(what: str) -> ApiError:
    return ApiError(404, f"{what} not found")


def invalid(
    fields: dict[str, str], detail: str = "Some fields need attention"
) -> ApiError:
    return ApiError(422, detail, fields)


def _clean(message: str) -> str:
    return message.removeprefix("Value error, ")


def install_handlers(app: FastAPI) -> None:
    @app.exception_handler(ApiError)
    async def api_error(_: Request, exc: ApiError):
        body = {"detail": exc.detail, "fields": exc.fields, **exc.extra}
        return JSONResponse(body, status_code=exc.status)

    @app.exception_handler(RequestValidationError)
    async def validation_error(_: Request, exc: RequestValidationError):
        fields: dict[str, str] = {}
        for err in exc.errors():
            loc = [part for part in err["loc"] if part not in ("body", "query", "path")]
            key = str(loc[-1]) if loc else "body"
            if err["type"] == "missing":
                message = "This field is required"
            else:
                message = _clean(err["msg"])
            fields.setdefault(key, message)
        return JSONResponse(
            {"detail": "Some fields need attention", "fields": fields}, status_code=422
        )
