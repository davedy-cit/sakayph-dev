"""
JWT authentication middleware for WebSocket connections.

Extracts the JWT access token from the query string (?token=<jwt>)
and authenticates the user, setting scope['user'] so that
RideTrackingConsumer.is_participant() works for JWT-authenticated users.

Note: AllowedHostsOriginValidator is not used in the WebSocket stack because
it was blocking legitimate WebSocket connections from the frontend. JWT token
authentication (passed as ?token= query param) provides application-level
security - only authenticated users who are ride participants can connect.
"""
from urllib.parse import parse_qs, unquote
from channels.db import database_sync_to_async
from rest_framework_simplejwt.tokens import AccessToken
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError
from django.contrib.auth import get_user_model
from django.contrib.auth.models import AnonymousUser

User = get_user_model()


@database_sync_to_async
def get_user(token_key):
    try:
        token = AccessToken(token_key)
        user_id = token.payload['user_id']
        return User.objects.get(id=user_id)
    except (InvalidToken, TokenError, User.DoesNotExist):
        return AnonymousUser()


class JWTAuthMiddleware:
    """WebSocket middleware that authenticates users via JWT token in query string."""

    def __init__(self, inner):
        self.inner = inner

    async def __call__(self, scope, receive, send):
        query_string = scope.get('query_string', b'').decode()
        query_params = parse_qs(query_string)
        token = query_params.get('token', [None])[0]
        if token:
            token = unquote(token)

        if token:
            scope['user'] = await get_user(token)
        else:
            scope['user'] = AnonymousUser()

        return await self.inner(scope, receive, send)


def JWTAuthMiddlewareStack(inner):
    """Convenience wrapper that applies JWTAuthMiddleware around an inner app."""
    return JWTAuthMiddleware(inner)
