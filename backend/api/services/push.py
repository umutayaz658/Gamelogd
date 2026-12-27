import requests

EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send'


def send_push_notification(recipient, title, body, data=None):
    """
    Best-effort push to every device `recipient` has registered (expo-notifications on
    the mobile app — there's no web push integration to parallel here). Fire-and-forget:
    any failure must never break the notification-creation flow that calls this, so
    every exception is swallowed after a log line.
    """
    from api.models import PushToken

    tokens = list(PushToken.objects.filter(user=recipient).values_list('token', flat=True))
    if not tokens:
        return

    messages = [{'to': token, 'title': title, 'body': body, 'data': data or {}} for token in tokens]

    try:
        response = requests.post(
            EXPO_PUSH_URL,
            json=messages,
            headers={'Accept': 'application/json', 'Content-Type': 'application/json'},
            timeout=10,
        )
        response.raise_for_status()
        _prune_invalid_tokens(response.json(), tokens)
    except Exception as e:
        print(f"Push notification send failed: {e}")


def _prune_invalid_tokens(response_data, tokens):
    """
    Expo's response has one receipt per message, in the same order as the request — a
    DeviceNotRegistered error means the app was uninstalled or the token expired, so
    that row is deleted instead of retried on every future notification forever.
    """
    from api.models import PushToken

    tickets = response_data.get('data', [])
    for token, ticket in zip(tokens, tickets):
        if ticket.get('status') == 'error' and ticket.get('details', {}).get('error') == 'DeviceNotRegistered':
            PushToken.objects.filter(token=token).delete()
