from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.core.config import settings
from app.modules.announcements.router import router as announcements_router
from app.modules.auth.router import router as auth_router
from app.modules.dashboard.router import router as dashboard_router
from app.modules.doubts.router import router as doubts_router
from app.modules.fees.router import router as fees_router
from app.modules.notes.router import router as notes_router
from app.modules.settings.router import router as settings_router
from app.modules.students.router import router as students_router
from app.modules.tests.router import router as tests_router
from app.modules.users.router import router as users_router
from app.modules.whatsapp.router import router as whatsapp_router


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings.upload_path
    yield


from sqlalchemy import text
from app.core.database import engine
try:
    with engine.begin() as conn:
        conn.execute(text("ALTER TABLE notes ALTER COLUMN file_url TYPE TEXT;"))
        conn.execute(text("ALTER TABLE students ALTER COLUMN photo_url TYPE TEXT;"))
except Exception:
    pass

app = FastAPI(
    title=settings.APP_NAME,
    version="2.1.0",
    description="Modular Coaching Management System for Gyandeep Coaching Classes.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Serve uploaded student photos and study notes locally
app.mount("/uploads", StaticFiles(directory=str(settings.upload_path)), name="uploads")

# Modular API v1 routers
API_PREFIX = "/api/v1"
app.include_router(auth_router, prefix=API_PREFIX)
app.include_router(users_router, prefix=API_PREFIX)
app.include_router(students_router, prefix=API_PREFIX)
app.include_router(fees_router, prefix=API_PREFIX)
app.include_router(whatsapp_router, prefix=API_PREFIX)
app.include_router(dashboard_router, prefix=API_PREFIX)
app.include_router(settings_router, prefix=API_PREFIX)
app.include_router(notes_router, prefix=API_PREFIX)
app.include_router(tests_router, prefix=API_PREFIX)
app.include_router(announcements_router, prefix=API_PREFIX)
app.include_router(doubts_router, prefix=API_PREFIX)

# Convenience /api aliases for doubts & test report card endpoints
app.include_router(doubts_router, prefix="/api", include_in_schema=False)
app.include_router(tests_router, prefix="/api", include_in_schema=False)


@app.get("/health", tags=["Health"])
def health_check():
    return {"status": "ok", "service": settings.APP_NAME, "phase": 2}
