"""The ears of the voice assistant: Pipecat listens to the microphone and says when he speaks.

The T3 window sends 16 kHz 16-bit mono sound over a local WebSocket and gets back:

  {"type": "ready"}            the models are loaded
  {"type": "voice"}            Silero VAD hears a voice
  {"type": "quiet"}            the voice stopped a moment ago
  {"type": "end", "p": 0.93}   Smart Turn: the sentence is finished, he is not only pausing

Nothing the ears hear leaves this Mac or is written to disk. Speech to text and the assistant stay in
T3. The one thing sent out is what `hoaimy.py`, run by this same process, reads aloud.
"""

import asyncio
import json
import os
import sys
from contextlib import nullcontext

from loguru import logger
from pipecat.audio.turn.smart_turn.base_smart_turn import SmartTurnParams
from pipecat.audio.turn.smart_turn.local_smart_turn_v3 import LocalSmartTurnAnalyzerV3
from pipecat.audio.vad.silero import SileroVADAnalyzer
from pipecat.audio.vad.vad_analyzer import VADParams
from pipecat.frames.frames import (
    Frame,
    InputAudioRawFrame,
    MetricsFrame,
    OutputTransportMessageUrgentFrame,
    UserStoppedSpeakingFrame,
    VADUserStartedSpeakingFrame,
    VADUserStoppedSpeakingFrame,
)
from pipecat.metrics.metrics import TurnMetricsData
from pipecat.pipeline.pipeline import Pipeline
from pipecat.pipeline.worker import PipelineParams, PipelineWorker
from pipecat.processors.audio.vad_processor import VADProcessor
from pipecat.processors.frame_processor import FrameDirection, FrameProcessor
from pipecat.serializers.base_serializer import FrameSerializer
from pipecat.transports.websocket.server import (
    SingleClientWebsocketServerParams,
    SingleClientWebsocketServerTransport,
)
from pipecat.turns.user_start.vad_user_turn_start_strategy import VADUserTurnStartStrategy
from pipecat.turns.user_stop.turn_analyzer_user_turn_stop_strategy import (
    TurnAnalyzerUserTurnStopStrategy,
)
from pipecat.turns.user_turn_processor import UserTurnProcessor
from pipecat.turns.user_turn_strategies import UserTurnStrategies
from pipecat.workers.runner import WorkerRunner

try:
    import hoaimy
except ImportError:  # not part of the shared build
    hoaimy = None

RATE = 16_000
PORT = int(os.environ.get("T3_EARS_PORT", "18991"))
# The T3 desktop app removes its Origin header on the way here, so only a wrong one is refused.
# A web page always sends its own, so no site can listen through this port.
ORIGINS = {"t3code://app", *filter(None, os.environ.get("T3_EARS_TEST_ORIGINS", "").split(","))}
# He is done at the latest after this much silence, whatever Smart Turn thinks.
LONGEST_PAUSE_SECS = 1.6


class Wire(FrameSerializer):
    """Binary messages are sound, text messages are events."""

    async def deserialize(self, data):
        if isinstance(data, (bytes, bytearray)) and len(data) % 2 == 0:
            return [InputAudioRawFrame(audio=bytes(data), sample_rate=RATE, num_channels=1)]
        return []

    async def serialize(self, frame):
        if isinstance(frame, OutputTransportMessageUrgentFrame):
            return [json.dumps(frame.message)]
        return []


class Events(FrameProcessor):
    """Turns Pipecat's frames into the few events the window needs."""

    def __init__(self):
        super().__init__()
        self._probability = None

    async def process_frame(self, frame: Frame, direction: FrameDirection):
        await super().process_frame(frame, direction)
        await self.push_frame(frame, direction)
        if direction is not FrameDirection.DOWNSTREAM:
            return
        if isinstance(frame, VADUserStartedSpeakingFrame):
            self._probability = None
            await self._send({"type": "voice"})
        elif isinstance(frame, VADUserStoppedSpeakingFrame):
            await self._send({"type": "quiet"})
        elif isinstance(frame, MetricsFrame):
            for item in frame.data:
                if isinstance(item, TurnMetricsData):
                    self._probability = round(item.probability, 3)
        elif isinstance(frame, UserStoppedSpeakingFrame):
            await self._send({"type": "end", "p": self._probability})

    async def _send(self, message):
        await self.push_frame(OutputTransportMessageUrgentFrame(message=message))


async def main():
    logger.remove()
    logger.add(sys.stderr, level=os.environ.get("T3_EARS_LOG", "WARNING"))

    transport = SingleClientWebsocketServerTransport(
        params=SingleClientWebsocketServerParams(
            audio_in_enabled=True,
            audio_out_enabled=False,
            serializer=Wire(),
            allowed_origins=[],  # checked below, where a missing one can pass
        ),
        host="127.0.0.1",
        port=PORT,
    )
    vad = VADProcessor(
        vad_analyzer=SileroVADAnalyzer(
            # The window cancels its own echo and evens the loudness, so volume decides little.
            params=VADParams(confidence=0.7, start_secs=0.2, stop_secs=0.2, min_volume=0.4)
        )
    )
    turns = UserTurnProcessor(
        user_turn_strategies=UserTurnStrategies(
            start=[VADUserTurnStartStrategy()],
            stop=[
                TurnAnalyzerUserTurnStopStrategy(
                    turn_analyzer=LocalSmartTurnAnalyzerV3(
                        params=SmartTurnParams(stop_secs=LONGEST_PAUSE_SECS)
                    ),
                    wait_for_transcript=False,
                )
            ],
        )
    )
    worker = PipelineWorker(
        Pipeline([transport.input(), vad, turns, Events(), transport.output()]),
        params=PipelineParams(audio_in_sample_rate=RATE),
        enable_rtvi=False,
        enable_turn_tracking=False,
        idle_timeout_secs=None,
    )

    @transport.event_handler("on_client_connected")
    async def connected(_transport, client):
        origin = client.request.headers.get("Origin")
        if origin is not None and origin not in ORIGINS:
            await client.close(code=1008, reason="origin")
            return
        await client.send(json.dumps({"type": "ready"}))

    runner = WorkerRunner(handle_sigint=True, handle_sigterm=True)
    await runner.add_workers(worker)
    async with hoaimy.serving(ORIGINS) if hoaimy else nullcontext():
        await runner.run()


if __name__ == "__main__":
    asyncio.run(main())
