def f(timeout):
    ms = timeout * 1000
    return int(min(ms, 2_000_000_000))
