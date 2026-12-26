"""Async Gemini REST helpers (embeddings, generation, SSE streaming, model router).

Always authenticates with the ``x-goog-api-key`` HTTP header (never query params).
"""

from __future__ import annotations

import asyncio
from collections.abc import AsyncIterator
import json
import logging
import math
from typing import Any

import httpx

from shackles.config import settings

logger = logging.getLogger(__name__)

EMBEDDING_DIMENSIONS = 768
_EMBED_BATCH_SIZE = 20
_MAX_RETRIES = 3
_GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta"


def normalize_vector(values: list[float]) -> list[float]:
    norm = math.sqrt(sum(v * v for v in values))
    if not norm:
        return values
    return [v / norm for v in values]


def to_vector_literal(values: list[float]) -> str:
    return "[" + ",".join(f"{v:.8f}" for v in values) + "]"


def _headers() -> dict[str, str]:
    if not settings.gemini_api_key:
        raise RuntimeError("Missing GEMINI_API_KEY")
    return {
        "Content-Type": "application/json",
        "x-goog-api-key": settings.gemini_api_key,
    }


async def _embed_batch(texts: list[str], task_type: str) -> list[list[float]]:
    model = settings.gemini_embed_model
    url = f"{_GEMINI_BASE}/models/{model}:batchEmbedContents"
    requests_body = [
        {
            "model": f"models/{model}",
            "content": {"parts": [{"text": text}]},
            "taskType": task_type,
            "outputDimensionality": EMBEDDING_DIMENSIONS,
        }
        for text in texts
    ]

    last_err: Exception | None = None
    for attempt in range(_MAX_RETRIES):
        try:
            async with httpx.AsyncClient(timeout=45.0) as client:
                resp = await client.post(url, headers=_headers(), json={"requests": requests_body})
                resp.raise_for_status()
                data = resp.json()
            embeddings = data.get("embeddings") or []
            if len(embeddings) != len(texts):
                raise RuntimeError(f"Expected {len(texts)} embeddings, received {len(embeddings)}")
            out: list[list[float]] = []
            for idx, item in enumerate(embeddings):
                values = item.get("values") or []
                if len(values) != EMBEDDING_DIMENSIONS:
                    raise RuntimeError(
                        f"Expected {EMBEDDING_DIMENSIONS}-dim embedding at index {idx}, got {len(values)}"
                    )
                if not all(isinstance(v, (int, float)) and math.isfinite(v) for v in values):
                    raise RuntimeError(f"Non-finite embedding value at index {idx}")
                out.append(normalize_vector([float(v) for v in values]))
            return out
        except Exception as exc:
            last_err = exc
            if attempt < _MAX_RETRIES - 1:
                await asyncio.sleep(0.5 * (2**attempt))

    raise last_err if last_err is not None else RuntimeError("Embedding request failed")


async def embed_query(text: str) -> list[float]:
    vectors = await _embed_batch([text], "RETRIEVAL_QUERY")
    return vectors[0]


async def embed_documents(texts: list[str]) -> list[list[float]]:
    out: list[list[float]] = []
    for start in range(0, len(texts), _EMBED_BATCH_SIZE):
        batch = texts[start : start + _EMBED_BATCH_SIZE]
        if not batch:
            continue
        out.extend(await _embed_batch(batch, "RETRIEVAL_DOCUMENT"))
    return out


async def generate_json(
    *,
    model: str,
    system_instruction: str,
    contents: list[dict[str, Any]],
    temperature: float = 0.1,
) -> dict[str, Any] | None:
    url = f"{_GEMINI_BASE}/models/{model}:generateContent"
    body = {
        "systemInstruction": {"parts": [{"text": system_instruction}]},
        "contents": contents,
        "generationConfig": {
            "temperature": temperature,
            "responseMimeType": "application/json",
        },
    }
    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.post(url, headers=_headers(), json=body)
        resp.raise_for_status()
        data = resp.json()
    text = (
        data.get("candidates", [{}])[0]
        .get("content", {})
        .get("parts", [{}])[0]
        .get("text", "")
        .strip()
    )
    if not text:
        return None
    return json.loads(text)


async def stream_generate_text(
    *,
    model: str,
    system_instruction: str,
    contents: list[dict[str, Any]],
    temperature: float = 0.2,
) -> AsyncIterator[str]:
    """Stream text deltas from Gemini streamGenerateContent?alt=sse."""
    url = f"{_GEMINI_BASE}/models/{model}:streamGenerateContent?alt=sse"
    body = {
        "systemInstruction": {"parts": [{"text": system_instruction}]},
        "contents": contents,
        "generationConfig": {"temperature": temperature},
    }
    async with httpx.AsyncClient(timeout=60.0) as client:
        async with client.stream("POST", url, headers=_headers(), json=body) as resp:
            resp.raise_for_status()
            async for line in resp.aiter_lines():
                if not line.startswith("data: "):
                    continue
                payload_str = line[6:].strip()
                if not payload_str or payload_str == "[DONE]":
                    continue
                try:
                    payload = json.loads(payload_str)
                except json.JSONDecodeError:
                    continue
                parts = (
                    payload.get("candidates", [{}])[0]
                    .get("content", {})
                    .get("parts", [])
                )
                for part in parts:
                    text = part.get("text")
                    if text:
                        yield text


async def route_question_model(question: str) -> tuple[str, str]:
    """Route question between lite and flash models via optional Decisions API."""
    fallback_model = settings.gemini_lite_model or settings.gemini_chat_model
    if not settings.gemini_api_key:
        return fallback_model, "normal"

    url = f"{_GEMINI_BASE}/decisions"
    body = {
        "model": settings.gemini_decision_model,
        "input": question,
        "questions": {
            "complexity": {
                "type": "choice",
                "instructions": (
                    "Classify the symposium participant's question as normal or complex to route it to the right LLM."
                ),
                "criteria": {
                    "normal": (
                        "Direct, single-event rule lookup, schedule check, team size, eligibility, or basic registration question."
                    ),
                    "complex": (
                        "Multi-event comparison, edge-case disqualification scenario, conflicting constraints, or multi-step reasoning across rules."
                    ),
                },
            }
        },
    }
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(url, headers=_headers(), json=body)
            if not resp.is_success:
                return fallback_model, "normal"
            decision = resp.json()
        choice = decision.get("answers", {}).get("complexity", {}).get("choice")
        if choice == "complex":
            return settings.gemini_flash_model or settings.gemini_chat_model, "complex"
        return fallback_model, "normal"
    except Exception:
        logger.debug("[rag.router] fallback to lite/chat model")
        return fallback_model, "normal"
