"""JS-24 (Python side): owner IMMUTABLE_READS declarations are validated strictly at registration."""
import pytest

from api import science_modules as sm


def test_real_owner_declarations_are_the_audited_three_paths():
    assert sorted(sm.immutable_reads) == ["/schema/fertilizer-comp-keys", "/schema/preferences", "/schema/solver-config"]


@pytest.mark.parametrize("path", ["relative", "/a b", "/q?x=1", "/f#x", "/a//b", "/a/../b", "/trail/", "/{id}", "", "/é"])
def test_invalid_path_is_rejected(path):
    with pytest.raises(RuntimeError):
        sm.validate_immutable_reads("x", (path,), ("/",), set())


def test_duplicate_within_owner_and_across_owners_are_rejected():
    with pytest.raises(RuntimeError, match="Duplicate"):
        sm.validate_immutable_reads("x", ("/schema/a", "/schema/a"), ("/schema",), set())
    with pytest.raises(RuntimeError, match="two owners"):
        sm.validate_immutable_reads("y", ("/schema/a",), ("/schema",), {"/schema/a"})


def test_unowned_path_and_wrong_container_type_are_rejected():
    with pytest.raises(RuntimeError, match="Unowned"):
        sm.validate_immutable_reads("x", ("/other/a",), ("/schema",), set())
    with pytest.raises(RuntimeError, match="type"):
        sm.validate_immutable_reads("x", "/schema/a", ("/schema",), set())
    assert sm.validate_immutable_reads("x", ("/schema/a",), ("/schema",), set()) == ["/schema/a"]
