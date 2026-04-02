from datetime import datetime

from sqlalchemy import BIGINT, DateTime, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column

try:
    from backend.database import Base
except ModuleNotFoundError:
    from database import Base


class BrowserHistoryLog(Base):
    __tablename__ = "browser_history_logs"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    endpoint_id: Mapped[str | None] = mapped_column(String(255), nullable=True, index=True)
    endpoint_name: Mapped[str | None] = mapped_column(String(255), nullable=True, index=True)
    ip_address: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    browser: Mapped[str | None] = mapped_column(String(100), nullable=True, index=True)
    profile: Mapped[str | None] = mapped_column(String(255), nullable=True)
    url: Mapped[str | None] = mapped_column(Text, nullable=True)
    title: Mapped[str | None] = mapped_column(Text, nullable=True)
    visit_time: Mapped[datetime | None] = mapped_column(DateTime, nullable=True, index=True)
    visit_time_unix_us: Mapped[int | None] = mapped_column(BIGINT, nullable=True, index=True)
    raw_data: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)
