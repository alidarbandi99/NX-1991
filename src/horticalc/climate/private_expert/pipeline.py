from .knowledge import load
from .inference import infer
from .causal import paths
from .decision import resolve
from .fuzzy import shoulder
from .uncertainty import interval
from .computation import number

def _run_original(facts, measurements=None, errors=None, memberships=()):
    bank=load(); states,trace=infer(facts,bank['rules'])
    measurements=measurements or {}; errors=errors or {}
    values={k:number(v) for k,v in measurements.items() if v is not None}
    bounds={k:interval(v,errors.get(k)) for k,v in values.items()}
    fuzzy={m['key']:shoulder(values[m['metric']],*m['points'],right=m.get('right',True)) for m in memberships if m['metric'] in values}
    actions=[a for a in bank['actions'] if states.get(a['requires']) is True]
    return {'architecture':'private_seven_layer_v845','facts':states,'inference_trace':trace,'causal_paths':paths(states,bank['edges']), 'decision':resolve(actions, facts=states),'measurements':values,'uncertainty_intervals':bounds,'fuzzy_memberships':fuzzy,'fuzzy_semantics':'engineering membership, not probability','missing_uncertainty':[k for k,v in bounds.items() if v is None],'knowledge_version':bank['version'],'limitations':['conditional hypotheses only','scientific coverage incomplete','no calibrated biological fuzzy norms']}


def run(facts, measurements=None, errors=None,
        memberships=()):

    result = _run_original(
        facts, measurements, errors, memberships
    )

    measurements = measurements or {}
    errors = errors or {}

    quality = {}

    for key, value in measurements.items():

        if value is None:
            quality[key] = {
                "status": "not_measured",
                "usable": False
            }
            continue

        bounds = result["uncertainty_intervals"].get(key)

        if bounds is None:
            quality[key] = {
                "status": "measured_nominal",
                "usable": True,
                "value": value,
                "precision_known": False
            }
        else:
            quality[key] = {
                "status": "measured_with_bounds",
                "usable": True,
                "value": value,
                "precision_known": True,
                "bounds": bounds
            }

    result["measurement_quality"] = quality

    result["analysis_policy"] = {
        "nominal_measurements_usable": True,
        "partial_analysis_allowed": True,
        "missing_precision_blocks_analysis": False,
        "unknown_values_invented": False,
        "expert_recommendations_allowed": True,
        "automatic_control": False
    }

    result["decision"]["actuator_commands"] = []
    result["decision"]["automatic_control"] = False

    return result
