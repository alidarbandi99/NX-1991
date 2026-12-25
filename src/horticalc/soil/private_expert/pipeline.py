from .knowledge import load
from .inference import infer
from .causal import paths
from .decision import resolve
from .fuzzy import shoulder
from .uncertainty import interval
from .computation import number

def run(facts, measurements=None, errors=None, memberships=()):
    bank=load(); states,trace=infer(facts,bank['rules'])
    measurements=measurements or {}; errors=errors or {}
    values={k:number(v) for k,v in measurements.items() if v is not None}
    bounds={k:interval(v,errors.get(k)) for k,v in values.items()}
    fuzzy={m['key']:shoulder(values[m['metric']],*m['points'],right=m.get('right',True)) for m in memberships if m['metric'] in values}
    actions=[a for a in bank['actions'] if states.get(a['requires']) is True]
    return {'architecture':'private_seven_layer_v845','facts':states,'inference_trace':trace,'causal_paths':paths(states,bank['edges']), 'decision':resolve(actions),'measurements':values,'uncertainty_intervals':bounds,'fuzzy_memberships':fuzzy,'fuzzy_semantics':'engineering membership, not probability','missing_uncertainty':[k for k,v in bounds.items() if v is None],'knowledge_version':bank['version'],'limitations':['conditional hypotheses only','scientific coverage incomplete','no calibrated biological fuzzy norms']}
