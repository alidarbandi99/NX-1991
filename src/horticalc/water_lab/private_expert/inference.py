def infer(facts,rules):
    states=dict(facts); trace=[]; fired=set()
    while True:
        changed=False
        for r in rules:
            if r['key'] in fired or not all(states.get(k) is True for k in r['requires']):
                continue
            fired.add(r['key']); key=r['conclusion']
            conflict=states.get(key) is False
            trace.append({'rule':r['key'],'requires':r['requires'],'conclusion':key,'source':r['source'],'conflict':conflict})
            if not conflict and states.get(key) is not True:
                states[key]=True; changed=True
        if not changed: break
    return states,trace
