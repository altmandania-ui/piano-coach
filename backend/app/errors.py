"""Errors raised by the service layer.

Services don't know about HTTP; main.py turns an AppError into the same {"detail": ...} response
that HTTPException gives, so the frontend sees no difference.
"""


class AppError(Exception):
    def __init__(self, detail: str, status_code: int = 400):
        super().__init__(detail)
        self.detail = detail
        self.status_code = status_code


class NotFound(AppError):
    def __init__(self, detail: str):
        super().__init__(detail, 404)
