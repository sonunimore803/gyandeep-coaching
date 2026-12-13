# Import all SQLAlchemy models here so Base.metadata and Alembic discover them.
from app.core.database import Base  # noqa: F401
from app.modules.announcements.models import Announcement  # noqa: F401
from app.modules.auth.models import RefreshToken  # noqa: F401
from app.modules.doubts.models import Doubt  # noqa: F401
from app.modules.fees.models import FeePayment, StudentFeePlan  # noqa: F401
from app.modules.notes.models import Note  # noqa: F401
from app.modules.settings.models import CoachingSetting  # noqa: F401
from app.modules.students.models import Student  # noqa: F401
from app.modules.tests.models import Test, TestAttempt, TestQuestion  # noqa: F401
from app.modules.users.models import TeacherClassAssignment, User  # noqa: F401
from app.modules.whatsapp.models import WhatsAppLog, WhatsAppTemplate  # noqa: F401
