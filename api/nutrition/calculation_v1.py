"""Nutrition calculation HTTP adapter with explicit application inputs."""

from fastapi import APIRouter, HTTPException

from api.nutrition.payload_v1 import CalculationResponse, RecipeRequest


def create_calculation_router(
    *, ensure_initialized, calculation_inputs, resolved_identity, materials, molar_masses, calculate_solution
):
    router = APIRouter()

    @router.post("/calculate", response_model=CalculationResponse)
    def calculate(payload: RecipeRequest) -> CalculationResponse:
        ensure_initialized()
        recipe, water_mg_l, osmosis_percent, ro_mg_per_l = calculation_inputs(payload)

        try:
            identity = resolved_identity(recipe, water_mg_l, osmosis_percent, ro_mg_per_l)
            result = calculate_solution(
                recipe,
                materials(),
                molar_masses(),
                water_mg_l=water_mg_l,
                osmosis_percent=osmosis_percent,
                ro_water_mg_l=ro_mg_per_l,
            )
        except KeyError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

        return CalculationResponse(
            **result.to_dict(),
            calculation_identity=identity,
        )

    return router, calculate
