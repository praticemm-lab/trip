import time
from collections import defaultdict, deque
from fastapi import HTTPException, Request, status


class SlidingWindowRateLimiter:
    """In-memory rate limiter + temporary lockout for OTP verification attempts."""

    def __init__(self, max_attempts: int = 5, window_seconds: int = 300, lockout_seconds: int = 300):
        self.max_attempts = max_attempts
        self.window_seconds = window_seconds
        self.lockout_seconds = lockout_seconds
        self._attempts: dict[str, deque[float]] = defaultdict(deque)
        self._lockouts: dict[str, float] = {}

    def check_allowed(self, key: str) -> None:
        now = time.time()
        locked_until = self._lockouts.get(key)
        if locked_until and now < locked_until:
            remaining = int(locked_until - now) + 1
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Too many failed verification attempts. Try again in {remaining} seconds.",
            )
        if locked_until and now >= locked_until:
            del self._lockouts[key]

        queue = self._attempts[key]
        while queue and now - queue[0] > self.window_seconds:
            queue.popleft()

    def record_failure(self, key: str) -> None:
        now = time.time()
        queue = self._attempts[key]
        queue.append(now)
        if len(queue) >= self.max_attempts:
            self._lockouts[key] = now + self.lockout_seconds
            queue.clear()

    def reset(self, key: str) -> None:
        self._attempts.pop(key, None)
        self._lockouts.pop(key, None)


otp_rate_limiter = SlidingWindowRateLimiter(max_attempts=5, window_seconds=900, lockout_seconds=900)
login_rate_limiter = SlidingWindowRateLimiter(max_attempts=5, window_seconds=900, lockout_seconds=900)
contact_rate_limiter = SlidingWindowRateLimiter(max_attempts=10, window_seconds=3600, lockout_seconds=3600)


def get_client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
    if forwarded:
        return forwarded
    return request.client.host if request.client else "unknown"
