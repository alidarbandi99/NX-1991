import pytest

from horticalc.workspace_sync import (
    AccessDenied,
    Action,
    PreferenceRevision,
    Principal,
    RevisionConflict,
    Role,
    WorkspaceMembership,
    prepare_preference_write,
    read_preferences,
    require_access,
    update_membership,
)


def member(role=Role.OWNER, subject="alice", workspace="farm-a"):
    return WorkspaceMembership(workspace, subject, role)


@pytest.mark.parametrize(
    "role,action,allowed",
    [
        (Role.OWNER, Action.MANAGE_MEMBERS, True),
        (Role.EDITOR, Action.WRITE, True),
        (Role.EDITOR, Action.MANAGE_MEMBERS, False),
        (Role.VIEWER, Action.READ, True),
        (Role.VIEWER, Action.WRITE, False),
    ],
)
def test_role_policy(role, action, allowed):
    if allowed:
        require_access(Principal("alice"), "farm-a", member(role), action)
    else:
        with pytest.raises(AccessDenied):
            require_access(Principal("alice"), "farm-a", member(role), action)


@pytest.mark.parametrize("membership", [None, member(workspace="farm-b"), member(subject="bob")])
def test_cross_workspace_and_identity_are_denied(membership):
    with pytest.raises(AccessDenied):
        require_access(Principal("alice"), "farm-a", membership, Action.READ)


def test_owner_can_manage_members_without_removing_last_owner():
    records = {"alice": member()}
    result = update_membership(Principal("alice"), "farm-a", records, "bob", Role.EDITOR)
    assert result["bob"].role is Role.EDITOR
    assert "bob" not in records
    with pytest.raises(AccessDenied):
        update_membership(Principal("alice"), "farm-a", result, "alice", None)


def test_nonowner_cannot_grant_access():
    records = {"alice": member(Role.EDITOR), "bob": member(subject="bob")}
    with pytest.raises(AccessDenied):
        update_membership(Principal("alice"), "farm-a", records, "alice", Role.OWNER)


def test_scoped_read_does_not_leak_credentials():
    current = PreferenceRevision("farm-a", 3, {"theme": "soil", "token": "private"})
    assert read_preferences(Principal("alice"), member(Role.VIEWER), current).values == {"theme": "soil"}


def test_sync_revision_and_patch_preserve_other_preferences():
    current = PreferenceRevision("farm-a", 3, {"theme": "soil", "locale": "en"})
    updated = prepare_preference_write(
        Principal("alice"), member(Role.EDITOR), current, 3, {"locale": "fa"}, {"locale": {"fa", "en"}}
    )
    assert updated.revision == 4
    assert updated.values == {"theme": "soil", "locale": "fa"}
    assert current.values["locale"] == "en"
    with pytest.raises(RevisionConflict):
        prepare_preference_write(Principal("alice"), member(), updated, 3, {"locale": "en"}, {"locale": {"en"}})


@pytest.mark.parametrize("changes", [{"industrial_command": "start"}, {"ui_scale": True}, {"theme": "invalid"}, {}])
def test_unsafe_or_invalid_sync_patch_rejected(changes):
    with pytest.raises(ValueError):
        prepare_preference_write(
            Principal("alice"),
            member(),
            PreferenceRevision("farm-a", 0, {}),
            0,
            changes,
            {"ui_scale": {100}, "theme": {"soil"}},
        )


def test_viewer_cannot_write_even_valid_patch():
    with pytest.raises(AccessDenied):
        prepare_preference_write(
            Principal("alice"),
            member(Role.VIEWER),
            PreferenceRevision("farm-a", 0, {}),
            0,
            {"locale": "fa"},
            {"locale": {"fa"}},
        )
