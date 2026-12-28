import json
from pathlib import Path

from packages.simulation.engine import Configuration

Path("packages/shared/schemas/configuration.json").write_text(
    json.dumps(Configuration.model_json_schema(), indent=2) + "\n"
)
