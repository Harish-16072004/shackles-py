"""AI / RAG Chat endpoint ("Mickey") — full grounded pgvector pipeline."""

from fastapi import APIRouter, Depends, Request, Response
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from shackles.api.deps import OptionalUser
from shackles.config import settings
from shackles.db.session import get_session
from shackles.services.ai.conversation_token import read_conversation_token
from shackles.services.ai.pipeline import run_rag_chat_stream
from shackles.services.ai.retrieval import get_rag_index_stats
from shackles.services.rate_limit import limiter

router = APIRouter(tags=["ai-chat"])


class ChatRequest(BaseModel):
    question: str = Field(min_length=1, max_length=2000)
    history_token: str | None = Field(default=None, alias="historyToken", max_length=16000)


@router.get("/chat/status")
async def chat_status(
    session: AsyncSession = Depends(get_session),
) -> dict:
    """Return RAG readiness (no secrets exposed)."""
    stats = await get_rag_index_stats(session)
    return {
        "gemini_configured": bool(settings.gemini_api_key),
        "embedding_model": settings.gemini_embed_model,
        **stats,
    }


@router.post("/chat")
@limiter.limit("20/minute")
async def chat(
    request: Request,
    response: Response,
    payload: ChatRequest,
    user: OptionalUser,
    session: AsyncSession = Depends(get_session),
) -> StreamingResponse:
    """Handle Mickey RAG chat questions with signed history token & citations."""
    user_id = str(user.id) if user else "anonymous"
    history = read_conversation_token(payload.history_token, user_id)

    return StreamingResponse(
        run_rag_chat_stream(
            session,
            question=payload.question.strip(),
            history=history,
            user_id=user_id,
        ),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-store"},
    )
