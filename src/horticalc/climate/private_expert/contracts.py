from dataclasses import dataclass
from typing import Optional
@dataclass(frozen=True)
class Fact:
    key: str
    state: Optional[bool]
    evidence: tuple[str, ...] = ()
@dataclass(frozen=True)
class Rule:
    key: str
    requires: tuple[str, ...]
    conclusion: str
    source: str
