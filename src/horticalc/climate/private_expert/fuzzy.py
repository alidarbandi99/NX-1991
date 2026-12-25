from .computation import number

def shoulder(x,a,b,right=True):
    x,a,b=map(number,(x,a,b))
    if b<=a: raise ValueError('invalid bounds')
    v=max(0.,min(1.,(x-a)/(b-a)))
    return v if right else 1-v

def trapezoid(x,a,b,c,d):
    if not a<b<=c<d: raise ValueError('invalid bounds')
    return min(shoulder(x,a,b),shoulder(x,c,d,False))

def triangle(x,a,b,c):
    return trapezoid(x,a,b,b,c)

def conjunction(*values): return min(values)
def disjunction(*values): return max(values)
def negation(value): return 1-value


# CL006: engineering fuzzy severity

def climate_membership(
    value, lower, upper,
    low_width, high_width,
    bounds=None
):
    if value is None:
        return None

    value, lower, upper, low_width, high_width = map(
        number,
        (value, lower, upper, low_width, high_width)
    )

    if lower > upper:
        raise ValueError("Invalid target range")

    if min(low_width, high_width) <= 0:
        raise ValueError("Invalid transition width")

    def evaluate(x):
        low = shoulder(
            x, lower-low_width, lower, False
        )
        high = shoulder(
            x, upper, upper+high_width, True
        )
        return {
            "below": low,
            "within": 1-max(low, high),
            "above": high
        }

    result = {
        "membership": evaluate(value),
        "membership_bounds": None,
        "semantics": "engineering_not_probability",
        "biologically_calibrated": False
    }

    if bounds is not None:
        lo, hi = map(number, bounds)

        if not lo <= value <= hi:
            raise ValueError("Invalid measurement interval")

        points = [lo, hi]

        for x in (
            lower-low_width, lower,
            upper, upper+high_width
        ):
            if lo <= x <= hi:
                points.append(x)

        samples = [evaluate(x) for x in points]

        result["membership_bounds"] = {
            k: (
                min(s[k] for s in samples),
                max(s[k] for s in samples)
            )
            for k in ("below", "within", "above")
        }

    return result
