def resolve(actions):
    kept=[]; suppressed=[]; seen=set(); blocked=set()
    for a in sorted(actions,key=lambda a:(a['priority'],a['key'])):
        k=a['key']
        if k in seen: continue
        seen.add(k)
        if k in blocked or any(b['key'] in a.get('blocks',[]) for b in kept):
            suppressed.append(a); continue
        kept.append(a); blocked.update(a.get('blocks',[]))
    return {'actions':kept,'suppressed':suppressed}
