
def validate_bank(bank):
    issues = []

    for section in ("rules", "actions", "edges"):
        if not isinstance(bank.get(section), list):
            issues.append("Invalid section: " + section)

    if issues:
        return issues

    rules = bank["rules"]
    actions = bank["actions"]

    rule_ids = set()
    action_ids = set()
    conclusions = set()

    for r in rules:
        key = r.get("key")

        if not key or key in rule_ids:
            issues.append("Invalid or duplicate rule: " + str(key))

        rule_ids.add(key)

        req = r.get("requires")

        if not isinstance(req, (list, tuple)) or not req:
            issues.append("Missing requirements: " + str(key))

        if not r.get("source"):
            issues.append("Missing source: " + str(key))

        if not r.get("conclusion"):
            issues.append("Missing conclusion: " + str(key))
        else:
            conclusions.add(r["conclusion"])

    for a in actions:
        key = a.get("key")

        if not key or key in action_ids:
            issues.append("Invalid or duplicate action: " + str(key))

        action_ids.add(key)

        if a.get("requires") not in conclusions:
            issues.append("Unknown action trigger: " + str(key))

        if not a.get("text_fa"):
            issues.append("Missing recommendation: " + str(key))

        if not a.get("source_refs"):
            issues.append("Missing references: " + str(key))

        if not a.get("rule_refs"):
            issues.append("Missing rule references: " + str(key))

        for ref in a.get("rule_refs", []):
            if ref not in rule_ids:
                issues.append("Unknown rule reference: " + str(ref))

        if a.get("automatic_execution") is not False:
            issues.append("Unsafe execution flag: " + str(key))

        priority = a.get("priority")

        if type(priority) is not int or priority < 1:
            issues.append("Invalid priority: " + str(key))

    return issues
