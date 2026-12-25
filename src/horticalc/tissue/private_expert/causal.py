def paths(states,edges):
    # Conditional hypotheses only; never infer established causality.
    out=[]
    def walk(node,chain):
        for e in edges:
            if e['from']!=node or e['to'] in chain or not all(states.get(k) is True for k in e.get('requires',[])): continue
            new=chain+[e['to']]
            out.append({'path':new,'source':e['source'],'causality_confirmed':False})
            walk(e['to'],new)
    for k,v in states.items():
        if v is True: walk(k,[k])
    return out
