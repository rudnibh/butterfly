import json
import platform
import time

from packages.simulation.engine import Configuration, simulate

config = Configuration()
start = time.perf_counter()
simulate(config)
print(
    json.dumps(
        {
            "seconds": time.perf_counter() - start,
            "config": config.model_dump(),
            "python": platform.python_version(),
            "machine": platform.machine(),
            "processor": platform.processor(),
        },
        indent=2,
    )
)
