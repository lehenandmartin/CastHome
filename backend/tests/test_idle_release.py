"""Letting go of the device after a while without playing, so the next Play
starts on the device in hand. Fake device and clock, no network."""

from __future__ import annotations

import pytest

from casthome.playback.persistence import LoadedQueue
from casthome.playback.state import Status
from casthome.queue.logic import QueueModel
from casthome.subsonic.models import Song
from tests.test_coordinator import FakeStore, Harness, songs

DELAY = 30 * 60


class Clock:
    def __init__(self) -> None:
        self.now = 1_000_000.0

    def __call__(self) -> float:
        return self.now


@pytest.fixture
async def started():
    """Harnesses whose device events are handled; stopped at the end."""
    made: list[Harness] = []
    yield made
    for h in made:
        for task in h.c._tasks:
            task.cancel()


@pytest.fixture
def harness(started):
    async def make(delay: float = DELAY) -> tuple[Harness, Clock]:
        h = Harness()
        clock = Clock()
        h.c._clock = clock
        h.c.last_active = clock.now
        h.c.release_idle_after_s = delay
        await h.c.start()
        started.append(h)
        await h.c.select_device("dev1")
        return h, clock

    return make


async def paused_after_playing(h: Harness) -> None:
    await h.c.play_songs(songs(), 0)
    h.target.media("PLAYING", t=40.0)
    await h.settle()
    assert await h.c.release_if_idle() is False  # playing: counts as activity
    h.target.media("PAUSED", t=42.0)
    await h.settle()


async def test_paused_device_is_let_go_after_the_delay_keeping_queue_and_position(harness):
    h, clock = await harness()
    await paused_after_playing(h)
    device = h.target

    clock.now += DELAY - 1
    assert await h.c.release_if_idle() is False
    assert h.c.device_uuid == "dev1"

    clock.now += 1
    assert await h.c.release_if_idle() is True
    assert h.c.device_uuid is None and h.c.target is None and not h.c.connected
    assert device.calls[-2:] == ["quit", "disconnect"]
    assert h.c.status == Status.STOPPED and h.c.position == 42.0
    assert h.c.queue.current is not None and h.c.queue.current.item.id == "s0"


async def test_playing_keeps_the_device_however_long(harness):
    h, clock = await harness()
    await h.c.play_songs(songs(), 0)
    h.target.media("PLAYING")
    await h.settle()
    for _ in range(5):
        clock.now += DELAY
        assert await h.c.release_if_idle() is False
    assert h.c.device_uuid == "dev1"


async def test_never_when_the_delay_is_zero(harness):
    h, clock = await harness(delay=0)
    await paused_after_playing(h)
    clock.now += 365 * 24 * 3600
    assert await h.c.release_if_idle() is False
    assert h.c.device_uuid == "dev1"


async def test_choosing_a_device_counts_as_activity(harness):
    h, clock = await harness()
    clock.now += DELAY + 1
    await h.c.select_device("dev2")
    assert await h.c.release_if_idle() is False
    assert h.c.device_uuid == "dev2"


async def test_the_next_device_chosen_plays_from_where_it_was(harness):
    h, clock = await harness()
    await paused_after_playing(h)
    clock.now += DELAY
    await h.c.release_if_idle()
    await h.c.select_device("browser:phone")
    await h.c.play()
    assert h.target.info  # a new connection
    assert len(h.targets) == 2 and h.target.loads[-1][1] == 42.0


async def test_the_release_is_saved(harness):
    h, clock = await harness()
    await paused_after_playing(h)
    clock.now += DELAY
    await h.c.release_if_idle()
    await h.c.flush()
    assert h.store.devices[-1] is None


def stored(device: str, last_active: float | None) -> LoadedQueue:
    model: QueueModel[Song] = QueueModel()
    model.play_context(songs(), 0, None)
    return LoadedQueue(model=model, position=10.0, device_uuid=device, changed=None, last_active=last_active)


async def test_restart_does_not_reconnect_a_device_idle_for_too_long():
    clock = Clock()
    for last_active, expected in (
        (clock.now - DELAY - 1, None),  # idle too long: let go
        (clock.now - 60, "dev1"),  # paused a minute before the restart: kept
        (None, "dev1"),  # saved before CastHome kept the time: kept
    ):
        h = Harness(FakeStore(stored("dev1", last_active)))
        h.c._clock = clock
        h.c.release_idle_after_s = DELAY
        await h.c.restore()
        assert h.c.device_uuid == expected, last_active
