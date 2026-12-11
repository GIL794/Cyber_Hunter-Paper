"""Remove common credential forms and email addresses from application logs."""
import logging
import re
import traceback

_RULES = (
    (re.compile(r"(?im)\b(authorization|cookie|set-cookie)\s*:\s*[^\r\n]+"), r"\1: [REDACTED]"),
    (re.compile(r'''(?ix)\b(password|(?:access|refresh)[_-]?token|token|[a-z0-9_]*api[_-]?key)
        ["']?\s*[:=]\s*(?:"[^"]*"|'[^']*'|[^\s,;\]}]+)'''), r"\1=[REDACTED]"),
    (re.compile(r"\bBearer\s+[^\s,;]+", re.I), "Bearer [REDACTED]"),
    (re.compile(r"\b(?:sk-or-v1-|sk-proj-|sk-|gsk_)[A-Za-z0-9_-]{12,}\b"), "[REDACTED KEY]"),
    (re.compile(r"\beyJ[\w-]+\.[\w-]+\.[\w-]+\b"), "[REDACTED TOKEN]"),
    (re.compile(r"(?<=://)[^/\s@]+@"), "[REDACTED]@"),
    (re.compile(r"[\w.+-]+@[a-z0-9.-]+\.[a-z]{2,}", re.I), "[REDACTED EMAIL]"),
)


def redact_text(text: str) -> str:
    for pattern, replacement in _RULES:
        text = pattern.sub(replacement, text)
    return text


def install_redaction() -> None:
    previous = logging.getLogRecordFactory()
    if getattr(previous, "_cyber_hunter_redacts", False):
        return

    def factory(*args, **kwargs):
        record = previous(*args, **kwargs)
        record.msg, record.args = redact_text(record.getMessage()), ()
        if record.exc_info:
            record.exc_text = redact_text("".join(traceback.format_exception(*record.exc_info)).rstrip())
            record.exc_info = None
        if record.stack_info:
            record.stack_info = redact_text(record.stack_info)
        return record

    factory._cyber_hunter_redacts = True
    logging.setLogRecordFactory(factory)
