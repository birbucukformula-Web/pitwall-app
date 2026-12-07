from rest_framework.settings import api_settings
from rest_framework.throttling import AnonRateThrottle, ScopedRateThrottle, UserRateThrottle


class DynamicRateMixin:
    """DRF hız sınırlarının testlerde override_settings ile dinamik okunmasını sağlar."""

    def get_rate(self):
        rates = api_settings.DEFAULT_THROTTLE_RATES or {}
        scope = getattr(self, 'scope', None)
        if scope and scope in rates:
            return rates[scope]
        return super().get_rate()


class PitwallScopedRateThrottle(DynamicRateMixin, ScopedRateThrottle):
    pass


class PitwallAnonRateThrottle(DynamicRateMixin, AnonRateThrottle):
    pass


class PitwallUserRateThrottle(DynamicRateMixin, UserRateThrottle):
    pass
