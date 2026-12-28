"""Isolate test storage from the developer's saved experiments."""

import os
import tempfile
from pathlib import Path

_test_store = tempfile.TemporaryDirectory(prefix="butterfly-test-")
os.environ["DATABASE_URL"] = f"sqlite:///{Path(_test_store.name) / 'test.db'}"
