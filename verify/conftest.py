def pytest_terminal_summary(terminalreporter) -> None:
    failures = terminalreporter.stats.get("failed", []) + terminalreporter.stats.get("error", [])
    if failures:
        print("[FUZZED_VIOLATIONS] live TypeScript production modules")
    else:
        print("[FUZZED_ZERO_VIOLATIONS] live TypeScript production modules")
