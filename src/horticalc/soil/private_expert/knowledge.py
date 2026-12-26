import json
from pathlib import Path

def load():
    p=Path(__file__).with_name('knowledge.json')
    bank=json.loads(p.read_text(encoding='utf-8'))
    ids=set()
    for r in bank['rules']:
        if r['key'] in ids or not r['requires'] or not r['source'] or not r['conclusion']:
            raise ValueError('invalid rule')
        ids.add(r['key'])
    from .knowledge_validation import validate_bank
    issues = validate_bank(bank)
    if issues:
        raise ValueError('Invalid private knowledge bank: ' + '; '.join(issues))
    return bank
