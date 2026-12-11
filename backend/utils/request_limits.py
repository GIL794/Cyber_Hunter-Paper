"""Limit request bodies before application parsing, including chunked requests."""
from starlette.responses import JSONResponse


class RequestBodyLimit:
    def __init__(self, app, limit: int):
        self.app = app
        self.limit = limit

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["method"] in {"GET", "HEAD", "OPTIONS"}:
            await self.app(scope, receive, send)
            return

        buffered = bytearray()
        while True:
            chunk = await receive()
            if chunk["type"] == "http.disconnect":
                return
            body = chunk.get("body", b"")
            if len(buffered) + len(body) > self.limit:
                await JSONResponse({"detail": "Request body too large"}, status_code=413)(scope, receive, send)
                return
            buffered.extend(body)
            if not chunk.get("more_body", False):
                break

        replay = {"type": "http.request", "body": bytes(buffered), "more_body": False}

        async def read_body():
            nonlocal replay
            if replay is not None:
                message, replay = replay, None
                return message
            return await receive()

        await self.app(scope, read_body, send)
