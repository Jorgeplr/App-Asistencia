from __future__ import annotations

import os

import pytest

TEST_KEY = "test-internal-key"
os.environ["INTERNAL_API_KEY"] = TEST_KEY

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as c:
        yield c


@pytest.fixture
def auth():
    return {"X-Internal-Key": TEST_KEY}
