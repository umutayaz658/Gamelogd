import json
from urllib.parse import parse_qs
from channels.generic.websocket import AsyncJsonWebsocketConsumer
from channels.db import database_sync_to_async
from rest_framework.authtoken.models import Token

@database_sync_to_async
def get_user_from_token(token_key):
    try:
        token = Token.objects.select_related('user').get(key=token_key)
        return token.user
    except Token.DoesNotExist:
        return None

@database_sync_to_async
def is_conversation_participant(user, conversation_id):
    # Mirrors ConversationViewSet.get_queryset's own "active membership" definition —
    # a declined/left/blocked row means this user shouldn't see anything from this
    # conversation anymore, including its live events. Checked on every join so a
    # client can't listen in on a conversation it only used to belong to (or never did)
    # by guessing an id — the only authorization boundary this consumer has.
    from api.models import ConversationMember
    return ConversationMember.objects.filter(
        conversation_id=conversation_id, user=user
    ).exclude(status__in=['declined', 'left', 'blocked']).exists()

@database_sync_to_async
def get_unread_counts(user):
    from api.models import Message, Notification
    unread_messages = Message.objects.filter(
        conversation__participants=user,
        is_read=False
    ).exclude(sender=user).count()

    unread_notifications = Notification.objects.filter(
        recipient=user,
        is_read=False
    ).count()

    return {
        "messages": unread_messages,
        "notifications": unread_notifications
    }

class NotificationConsumer(AsyncJsonWebsocketConsumer):
    async def connect(self):
        # Extract token from query parameters
        query_string = self.scope.get('query_string', b'').decode('utf-8')
        query_params = parse_qs(query_string)
        token_list = query_params.get('token')

        if not token_list:
            await self.close(code=4003)
            return

        token_key = token_list[0]
        self.user = await get_user_from_token(token_key)

        if not self.user or not self.user.is_authenticated:
            await self.close(code=4003)
            return

        self.group_name = f"user_{self.user.id}"
        # Conversation rooms this connection has joined via `join_conversation` — tracked
        # here (not just relying on the channel layer) so disconnect() knows exactly which
        # groups to clean up; Channels doesn't expose "list my current groups" otherwise.
        self.joined_conversations = set()

        # Join room group
        await self.channel_layer.group_add(
            self.group_name,
            self.channel_name
        )

        await self.accept()

        # Send initial counts on connection
        counts = await get_unread_counts(self.user)
        await self.send_json({
            "type": "counts",
            "messages": counts["messages"],
            "notifications": counts["notifications"]
        })

    async def disconnect(self, close_code):
        if hasattr(self, 'group_name'):
            # Leave room group
            await self.channel_layer.group_discard(
                self.group_name,
                self.channel_name
            )
        # Also leave every conversation room this connection joined — without this, a
        # channel layer group would keep "remembering" a stale channel_name forever (Redis
        # has no TTL on group membership here), and a future group_send could error trying
        # to deliver to a channel that no longer exists.
        for conversation_id in getattr(self, 'joined_conversations', ()):
            await self.channel_layer.group_discard(
                f"conversation_{conversation_id}",
                self.channel_name
            )

    async def receive_json(self, content):
        action = content.get('action')
        if action == 'refresh_counts':
            counts = await get_unread_counts(self.user)
            await self.send_json({
                "type": "counts",
                "messages": counts["messages"],
                "notifications": counts["notifications"]
            })
        elif action == 'join_conversation':
            await self._join_conversation(content.get('conversation_id'))
        elif action == 'leave_conversation':
            await self._leave_conversation(content.get('conversation_id'))
        elif action == 'typing':
            await self._handle_typing(content.get('conversation_id'), bool(content.get('is_typing')))

    async def _join_conversation(self, conversation_id):
        if conversation_id is None:
            return
        # Authorization check — see is_conversation_participant's own comment. Silently
        # ignored (no error payload) rather than closing the socket: a stale conversation
        # id from a client that raced a leave/block shouldn't kill an otherwise-healthy
        # connection still used for notification counts.
        if not await is_conversation_participant(self.user, conversation_id):
            return
        group = f"conversation_{conversation_id}"
        await self.channel_layer.group_add(group, self.channel_name)
        self.joined_conversations.add(conversation_id)

    async def _leave_conversation(self, conversation_id):
        if conversation_id is None or conversation_id not in self.joined_conversations:
            return
        await self.channel_layer.group_discard(f"conversation_{conversation_id}", self.channel_name)
        self.joined_conversations.discard(conversation_id)

    async def _handle_typing(self, conversation_id, is_typing):
        # Only relayed to a room this connection has actually (authorized-ly) joined —
        # otherwise a client could announce "typing" into a conversation it was never
        # let into, bypassing the same check join_conversation enforces.
        if conversation_id is None or conversation_id not in self.joined_conversations:
            return
        await self.channel_layer.group_send(
            f"conversation_{conversation_id}",
            {
                "type": "typing_event",
                "conversation_id": conversation_id,
                "user_id": self.user.id,
                "is_typing": is_typing,
                "sender_channel_name": self.channel_name,
            },
        )

    async def update_counts(self, event):
        # Receive update_counts event from group (triggered by signals)
        # Fetch current counts from database and push them to WebSocket client
        counts = await get_unread_counts(self.user)
        await self.send_json({
            "type": "counts",
            "messages": counts["messages"],
            "notifications": counts["notifications"]
        })

    async def conversation_event(self, event):
        # Thin pass-through for every message.* event type (new/edited/deleted/reaction/
        # pinned/unpinned/read) — broadcast_conversation_event (below) builds the full
        # payload already, this just forwards it as-is to the client.
        await self.send_json(event["payload"])

    async def conversation_summary(self, event):
        # Inbox-level nudge sent to a participant's own user_{id} group (not the
        # conversation_{id} room) — lets the conversations LIST update live even for a
        # participant who doesn't currently have that thread open/joined.
        await self.send_json(event["payload"])

    async def typing_event(self, event):
        # Never echo a user's own typing event back to their own connection — web's (and
        # mobile's) UI only ever shows *other* participants typing.
        if event.get("sender_channel_name") == self.channel_name:
            return
        await self.send_json({
            "type": "typing",
            "conversation_id": event["conversation_id"],
            "user_id": event["user_id"],
            "is_typing": event["is_typing"],
        })

from concurrent.futures import ThreadPoolExecutor

# These broadcast functions are called synchronously from plain (non-async) DRF views on
# nearly every messaging action (send/read/react/edit/delete). async_to_sync() there is
# unsafe: if the calling thread is one of Django's own thread-sensitive request-handling
# threads, async_to_sync must hand the coroutine to the main event loop thread and block
# waiting for it — and if that main thread happens to be synchronously tearing down a
# request's thread-sensitive context at the same moment (joining that same worker
# thread), the two threads wait on each other forever. Dispatching through this
# independent pool (same reasoning as push.py's _PUSH_EXECUTOR) means async_to_sync runs
# on a thread with no thread-sensitive affinity to the main loop, so it spins up its own
# loop instead of waiting on it — no shared thread to deadlock over.
_BROADCAST_EXECUTOR = ThreadPoolExecutor(max_workers=10, thread_name_prefix='ws-broadcast')


def _dispatch_broadcast(run):
    """
    Normally offloads `run` (which calls async_to_sync(channel_layer.group_send)) to
    _BROADCAST_EXECUTOR — see that executor's comment above for why. The one exception:
    channels.layers.InMemoryChannelLayer (used in tests and local dev without
    REDIS_URL/Redis configured) keeps its per-channel queues as plain asyncio.Queue
    objects, bound to whichever event loop was running when each queue was created.
    Running `run()` on the executor's own separate loop means a send can never reach a
    receiver (e.g. a test's WebsocketCommunicator) listening on a different loop — not a
    timing race, it structurally never arrives. That backend only ever runs
    single-process/single-loop anyway, so the deadlock this executor exists to avoid
    (real concurrent request traffic contending with the main loop) isn't a risk there
    either, making the direct, synchronous call just as safe as it was before this
    executor existed.
    """
    from channels.layers import get_channel_layer
    channel_layer = get_channel_layer()
    if channel_layer is None:
        return
    if type(channel_layer).__name__ == 'InMemoryChannelLayer':
        run(channel_layer)
    else:
        _BROADCAST_EXECUTOR.submit(run, channel_layer)


def send_user_update(user_id):
    def run(channel_layer):
        from asgiref.sync import async_to_sync
        async_to_sync(channel_layer.group_send)(
            f"user_{user_id}",
            {
                "type": "update_counts"
            }
        )
    _dispatch_broadcast(run)

def broadcast_conversation_event(conversation_id, event_type, payload):
    """Push a live event (message.new/edited/deleted/reaction/pinned/unpinned/read) to
    every connection currently joined to this conversation's room. `payload` should
    already be the full JSON-serializable dict to send to the client (views.py builds
    this from the same serializers REST responses use, so the shape matches exactly)."""
    def run(channel_layer):
        from asgiref.sync import async_to_sync
        async_to_sync(channel_layer.group_send)(
            f"conversation_{conversation_id}",
            {
                "type": "conversation_event",
                "payload": {"type": event_type, "conversation_id": conversation_id, **payload},
            },
        )
    _dispatch_broadcast(run)

def broadcast_conversation_summary(user_ids, payload):
    """Lightweight "your conversation list changed" nudge, sent to each listed user's own
    user_{id} group (not the conversation room) — reaches a participant even if they
    don't currently have this conversation open/joined, which is what lets the inbox
    screen reorder/update live instead of only the open thread."""
    def run(channel_layer):
        from asgiref.sync import async_to_sync
        for user_id in user_ids:
            async_to_sync(channel_layer.group_send)(
                f"user_{user_id}",
                {
                    "type": "conversation_summary",
                    "payload": {"type": "conversation.updated", **payload},
                },
            )
    _dispatch_broadcast(run)

