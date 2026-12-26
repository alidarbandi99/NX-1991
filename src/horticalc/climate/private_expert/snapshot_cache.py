"""Small, process-local cache of deterministic analyses, never chat sessions."""
from collections import OrderedDict
from copy import deepcopy
from hashlib import sha256
import json
from threading import Lock
from time import monotonic

_entries = OrderedDict()
_lock = Lock()
_stripes = [Lock() for _ in range(16)]


def analyze(owner, reading, history, solve):
    raw = json.dumps([str(owner),reading.model_dump(mode="json"),history],
                     ensure_ascii=False,allow_nan=False,separators=(",",":"))
    key = sha256(raw.encode()).digest()
    # Coalesce simultaneous opens of the same snapshot. No lock during I/O.
    with _stripes[key[0]%len(_stripes)]:
        with _lock:
            now = monotonic()
            for old in [k for k,(deadline,_) in _entries.items() if deadline <= now]:
                del _entries[old]
            entry = _entries.get(key)
            if entry:
                _entries.move_to_end(key)
        if entry:
            return deepcopy(entry[1])
        result = solve(reading,history=history)
        if len(raw)<500000 and len(json.dumps(result,default=str))<2000000:
            private = deepcopy(result)
            with _lock:
                _entries[key] = (monotonic()+180,private)
                while len(_entries)>12:
                    _entries.popitem(last=False)
        return result
