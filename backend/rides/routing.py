"""
WebSocket routing for rides app.
"""
from django.urls import re_path
from rides.consumers import RideTrackingConsumer

websocket_urlpatterns = [
    re_path(r'ws/ride/(?P<ride_id>[^/]+)/$', RideTrackingConsumer.as_asgi()),
]
