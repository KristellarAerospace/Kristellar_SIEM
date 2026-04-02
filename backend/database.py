import os
from collections.abc import Generator

from sqlalchemy import BIGINT, JSON, DateTime, Integer, String, Text, create_engine, inspect, text
from sqlalchemy.engine import URL
from sqlalchemy.orm import declarative_base, sessionmaker

try:
    from backend.env import load_backend_env
except ModuleNotFoundError:
    from env import load_backend_env


load_backend_env()


MYSQL_USER = os.getenv("MYSQL_USER", "root")
MYSQL_PASSWORD = os.getenv("MYSQL_PASSWORD", "Java@123")
MYSQL_HOST = os.getenv("MYSQL_HOST", "127.0.0.1")
MYSQL_PORT = os.getenv("MYSQL_PORT", "3306")
MYSQL_DB = os.getenv("MYSQL_DB", "log_management")

DATABASE_URL = URL.create(
    drivername="mysql+pymysql",
    username=MYSQL_USER,
    password=MYSQL_PASSWORD,
    host=MYSQL_HOST,
    port=int(MYSQL_PORT),
    database=MYSQL_DB,
)

engine = create_engine(DATABASE_URL)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def _load_models() -> None:
    try:
        import backend.model.applicationModel  # noqa: F401
        import backend.model.browserModel  # noqa: F401
        import backend.model.defenderModel  # noqa: F401
        import backend.model.systemModel  # noqa: F401
    except ModuleNotFoundError:
        import model.applicationModel  # noqa: F401
        import model.browserModel  # noqa: F401
        import model.defenderModel  # noqa: F401
        import model.systemModel  # noqa: F401


def _compile_mysql_type(column) -> str:
    column_type = column.type

    if isinstance(column_type, Integer):
        return "INT"
    if isinstance(column_type, BIGINT):
        return "BIGINT"
    if isinstance(column_type, String):
        length = column_type.length or 255
        return f"VARCHAR({length})"
    if isinstance(column_type, Text):
        return "TEXT"
    if isinstance(column_type, DateTime):
        return "DATETIME"
    if isinstance(column_type, JSON):
        return "JSON"

    raise TypeError(f"Unsupported column type for migration: {column_type!r}")


def sync_schema() -> None:
    _load_models()
    Base.metadata.create_all(bind=engine)

    inspector = inspect(engine)

    with engine.begin() as connection:
        for table in Base.metadata.sorted_tables:
            existing_tables = set(inspector.get_table_names())
            if table.name not in existing_tables:
                continue

            existing_columns = {
                column["name"] for column in inspector.get_columns(table.name)
            }

            for column in table.columns:
                if column.name in existing_columns:
                    continue

                ddl_type = _compile_mysql_type(column)
                nullable = "NULL" if column.nullable else "NOT NULL"
                connection.execute(
                    text(
                        f"ALTER TABLE {table.name} "
                        f"ADD COLUMN {column.name} {ddl_type} {nullable}"
                    )
                )


def get_db() -> Generator:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
