import json
import logging
import sys
from contextvars import ContextVar
from datetime import datetime, timezone

request_id_ctx: ContextVar[str] = ContextVar("request_id", default="-")


class JSONFormatter(logging.Formatter):
    """Single-line JSON log record; emits formatted exception info on errors."""

    _STRUCTURED_KEYS = ("method", "path", "status_code", "duration_ms")

    def format(self, record: logging.LogRecord) -> str:
        payload = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
            "request_id": request_id_ctx.get(),
        }
        for key in self._STRUCTURED_KEYS:
            value = getattr(record, key, None)
            if value is not None:
                payload[key] = value
        if record.exc_info:
            payload["exc_info"] = self.formatException(record.exc_info)
        return json.dumps(payload, default=str)


_TEXT_FORMAT = "%(asctime)s %(levelname)s %(name)s [%(request_id)s] %(message)s"


class _RequestIDFilter(logging.Filter):
    def filter(self, record: logging.LogRecord) -> bool:
        record.request_id = request_id_ctx.get()
        return True


class _AccessStreamHandler(logging.StreamHandler):
    """Stream handler that stamps the current request id on every record."""


def configure_logging(log_level: str = "INFO", log_format: str = "json") -> None:
    """Configure the root logger, re-using our handler on repeated calls.

    Calling this more than once must never duplicate handlers; it only updates
    the formatter (json vs text) and the level.
    """
    root = logging.getLogger()
    handler = next((h for h in root.handlers if isinstance(h, _AccessStreamHandler)), None)
    if handler is None:
        handler = _AccessStreamHandler(sys.stdout)
        handler.addFilter(_RequestIDFilter())
        root.addHandler(handler)
    handler.setFormatter(
        JSONFormatter() if log_format == "json" else logging.Formatter(_TEXT_FORMAT)
    )
    root.setLevel(getattr(logging, log_level.upper(), logging.INFO))
    logging.getLogger("httpx").setLevel(logging.WARNING)
