"""The voice HoàiMy, the Vietnamese voice of Microsoft Edge (the assistant's default voice).

Unlike the ears, this one leaves the Mac: each sentence read aloud is sent to Microsoft. The T3
window sends one sentence as text over a local WebSocket and gets back its MP3. When Microsoft does
not answer, the connection closes and the window reads with its own voice.
"""

import asyncio
import os

import edge_tts
from websockets.asyncio.server import serve

PORT = int(os.environ.get("T3_SAY_PORT", "18992"))
VOICE = "vi-VN-HoaiMyNeural"
LONGEST = 1_000
# Most answers come within a second. A request that stalls rarely recovers, so another one is sent.
PATIENCE = (2.0, 3.5)


async def ask_once(text):
    stream = edge_tts.Communicate(text, VOICE, rate="+5%").stream()
    return b"".join([part["data"] async for part in stream if part["type"] == "audio"])


async def sound_of(text):
    for patience in PATIENCE[:-1]:
        try:
            return await asyncio.wait_for(ask_once(text), patience)
        except Exception:
            pass
    return await asyncio.wait_for(ask_once(text), PATIENCE[-1])


def serving(origins):
    async def answer(socket):
        # The same rule as the ears: a web page always sends its own Origin, so no site can use this.
        origin = socket.request.headers.get("Origin")
        if origin is not None and origin not in origins:
            await socket.close(code=1008, reason="origin")
            return
        async for text in socket:
            if not isinstance(text, str) or not text.strip() or len(text) > LONGEST:
                await socket.close(code=1008, reason="text")
                return
            await socket.send(await sound_of(text))

    return serve(answer, "127.0.0.1", PORT)
